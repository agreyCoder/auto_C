import { useCallback, useEffect, useState, useRef } from "react";
import { AppState } from "react-native";
import { useSession } from "./session";
import { freshChannelName } from "./realtime";
import { rpc, supabase } from "./supabase";
export interface Summary {
  today_jobs: number;
  today_earned: number;
  period_earned: number;
  period_jobs: number;
  pending_payouts: number;
  paid_payouts: number;
  unallocated: number;
}
export function useSummary(period = "month") {
  const uid = useSession().session?.user.id;
  const active = useRef<{alive:boolean}|null>(null);
  const request = useRef(0);
  const scope=uid+":"+period;
  const [snapshot, setSnapshot] = useState<{scope:string,data:Summary}|null>(null);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    if(!uid)return;const owner=active.current;const serial=++request.current;
    try {
      const result=await rpc<Summary>("field_summary", { p_period: period });
      if(!owner?.alive||active.current!==owner||serial!==request.current)return;
      setSnapshot({scope,data:result});
      setError("");
    } catch (e) {
      if(!owner?.alive||active.current!==owner||serial!==request.current)return;
      setError((e as Error).message);
    }
  }, [period,uid,scope]);
  useEffect(() => {
    const owner={alive:true};active.current=owner;
    if(!uid)return ()=>{owner.alive=false};
    void Promise.resolve().then(refresh);
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void refresh();
    });
    const channel = supabase
      .channel(freshChannelName("summary"))
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "worker_earnings",
          filter: "worker_id=eq." + uid,
        },
        () => {
          void refresh();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "payouts",
          filter: "worker_id=eq." + uid,
        },
        () => {
          void refresh();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "job_assignments",
          filter: "worker_id=eq." + uid,
        },
        () => {
          void refresh();
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void refresh();
      });
    const timer=setInterval(()=>{if(AppState.currentState==="active")void refresh()},30000);
    return () => {
      owner.alive=false;clearInterval(timer);
      sub.remove();
      void supabase.removeChannel(channel);
    };
  }, [refresh, uid, period]);
  return { data: snapshot?.scope===scope ? snapshot.data : null, error, refresh };
}
