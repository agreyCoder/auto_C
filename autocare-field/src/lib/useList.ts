import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { query, rpc, supabase } from "./supabase";
import { freshChannelName } from "./realtime";
import { useSession } from "./session";
type Snapshot<T> = { scope: string; data: T[]; error: string; loading: boolean; more: boolean };
const PAGE_SIZE = 30;
export function useList<T>(table: string, filters: Record<string, unknown> = {}, order = "created_at") {
  const uid = useSession().session?.user.id;
  const key = JSON.stringify(filters);
  const scope = JSON.stringify([uid,table,key,order]);
  const enabled = Boolean(uid) && Object.values(filters).every(v=>v!==undefined&&v!==null);
  const [snapshot,setSnapshot] = useState<Snapshot<T>>({scope:"",data:[],error:"",loading:true,more:false});
  const [connectedVersion,setConnectedVersion] = useState(0);
  const owner = useRef<{scope:string;alive:boolean}|null>(null);
  const request = useRef(0);
  const windowSize = useRef(PAGE_SIZE);
  const paging = useRef(false);
  const fetchWindow = useCallback(async (count:number) => {
    const f=JSON.parse(key) as Record<string,unknown>;
    const rows:T[]=[];let more=false;
    for(let offset=0;offset<count;offset+=PAGE_SIZE){
      const page = table==="worker_earnings" && f.worker_id===uid && !f.job_id
        ? await rpc<T[]>("field_earnings_page",{p_offset:offset,p_limit:PAGE_SIZE})
        : await query<T>(table,f,offset,PAGE_SIZE,order);
      rows.push(...page);more=page.length===PAGE_SIZE;if(!more)break;
    }
    return {rows,more};
  },[key,table,order,uid]);
  const refresh = useCallback(async () => {
    if(!enabled)return;
    const active=owner.current,serial=++request.current;
    if(!active||active.scope!==scope||!active.alive)return;
    try{
      const {rows,more}=await fetchWindow(windowSize.current);
      if(active.alive&&owner.current===active&&serial===request.current)setSnapshot({scope,data:rows,error:"",loading:false,more});
    }catch(e){
      if(active.alive&&owner.current===active&&serial===request.current)setSnapshot(previous=>({scope,data:previous.scope===scope?previous.data:[],more:previous.scope===scope&&previous.more,loading:false,error:(e as Error).message}));
    }
  },[enabled,scope,fetchWindow]);
  const loadMore=async()=>{
    if(paging.current||!enabled)return;
    paging.current=true;windowSize.current+=PAGE_SIZE;
    try{await refresh()}finally{paging.current=false}
  };
  useEffect(()=>{
    const active={scope,alive:true};owner.current=active;windowSize.current=PAGE_SIZE;paging.current=false;
    if(!enabled)return()=>{active.alive=false};
    void refresh();
    let connected=false;
    const app=AppState.addEventListener("change",state=>{if(state==="active")void refresh()});
    // A fallback refresh also recovers when WebSockets are blocked or lose connectivity.
    const timer=setInterval(()=>{if(!connected&&AppState.currentState==="active")void refresh()},15000);
    let channel=supabase.channel(freshChannelName(table)).on("postgres_changes",{event:"*",schema:"public",table},()=>{void refresh()});
    if(table==="worker_earnings")channel=channel.on("postgres_changes",{event:"*",schema:"public",table:"job_assignments",filter:"worker_id=eq."+uid},()=>{void refresh()});
    channel.subscribe(status=>{if(!active.alive)return;connected=status==="SUBSCRIBED";if(connected){setConnectedVersion(n=>n+1);void refresh()}});
    return()=>{active.alive=false;clearInterval(timer);app.remove();void supabase.removeChannel(channel)};
  },[scope,enabled,refresh,table,uid]);
  const current=snapshot.scope===scope?snapshot:{data:[] as T[],error:"",loading:enabled,more:false};
  return {...current,refresh,loadMore,connectedVersion};
}
