import { useCallback, useEffect, useId, useState } from "react";
import { AppState } from "react-native";
import { query, supabase } from "./supabase";
export function useList<T>(
  table: string,
  filters: Record<string, unknown> = {},
  order = "created_at",
) {
  const channelId = useId();
  const [data, setData] = useState<T[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [connectedVersion, setConnectedVersion] = useState(0);
  const key = JSON.stringify(filters);
  const refresh = useCallback(async () => {
    try {
      const result = await query<T>(table, JSON.parse(key), 0, 30, order);
      setData(result);
      setMore(result.length === 30);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [table, key, order]);
  const loadMore = async () => {
    setLoading(true);
    try {
      const result = await query<T>(
        table,
        JSON.parse(key),
        data.length,
        30,
        order,
      );
      setData((d) => [...d, ...result]);
      setMore(result.length === 30);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    let alive = true;
    query<T>(table, JSON.parse(key), 0, 30, order)
      .then((r) => {
        if (alive) {
          setData(r);
          setMore(r.length === 30);
          setError("");
        }
      })
      .catch((e) => {
        if (alive) setError(e.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    const app = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    const channel = supabase
      .channel(table + "-" + key + channelId)
      .on("postgres_changes", { event: "*", schema: "public", table }, () => {
        void refresh();
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setConnectedVersion((n) => n + 1);
          void refresh();
        }
      });
    return () => {
      alive = false;
      app.remove();
      void supabase.removeChannel(channel);
    };
  }, [table, key, order, refresh, channelId]);
  return { data, error, loading, more, refresh, loadMore, connectedVersion };
}
