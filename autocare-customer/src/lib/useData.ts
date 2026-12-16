import { useState, useEffect, useCallback } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { db, rows, Row } from "./backend";
import { useStateStore } from "./state";
export function useData(
  table: string,
  filters: Record<string, unknown> = {},
  order = "created_at",
  enabled = true,
) {
  const { session } = useStateStore();
  const uid = session?.user.id;
  const key = JSON.stringify(filters),
    requestKey = JSON.stringify([uid, table, key, order]);
  const cacheKey = "ac-cache:" + requestKey;
  const [result, setResult] = useState<{
    key: string;
    data: Row[];
    error: string;
    loading: boolean;
    hasMore: boolean;
    cachedAt?: string;
  }>({ key: "", data: [], error: "", loading: true, hasMore: false });
  const fetchPage = useCallback(
    async (offset = 0) => {
      if (!enabled || !uid) return;
      setResult((old) => ({
        ...(old.key === requestKey
          ? old
          : { data: [], error: "", hasMore: false }),
        key: requestKey,
        loading: true,
      }));
      try {
        const data = await rows(table, JSON.parse(key), order, offset);
        setResult((old) => {
          const combined =
            offset && old.key === requestKey
              ? [
                  ...old.data,
                  ...data.filter(
                    (x) =>
                      !old.data.some((y) =>
                        y.id != null
                          ? y.id === x.id
                          : JSON.stringify(y) === JSON.stringify(x),
                      ),
                  ),
                ]
              : data;
          void AsyncStorage.setItem(
            cacheKey,
            JSON.stringify({ data: combined, at: new Date().toISOString() }),
          );
          return {
            key: requestKey,
            data: combined,
            error: "",
            loading: false,
            hasMore: data.length === 50,
          };
        });
      } catch (e) {
        setResult((old) => ({
          ...old,
          key: requestKey,
          error: (e as Error).message,
          loading: false,
        }));
      }
    },
    [table, key, order, enabled, uid, requestKey, cacheKey],
  );
  useEffect(() => {
    if (!enabled || !uid) return;
    let active = true;
    async function load() {
      try {
        const data = await rows(table, JSON.parse(key), order);
        if (active) {
          setResult({
            key: requestKey,
            data,
            error: "",
            loading: false,
            hasMore: data.length === 50,
          });
          void AsyncStorage.setItem(
            cacheKey,
            JSON.stringify({ data, at: new Date().toISOString() }),
          );
        }
      } catch (e) {
        const raw = await AsyncStorage.getItem(cacheKey).catch(() => null);
        let cached: { data: Row[]; at: string } | null = null;
        try {
          cached = raw ? JSON.parse(raw) : null;
        } catch {}
        if (active)
          setResult({
            key: requestKey,
            data: cached?.data ?? [],
            error: (e as Error).message,
            loading: false,
            hasMore: false,
            cachedAt: cached?.at,
          });
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [table, key, order, enabled, uid, requestKey, cacheKey]);
  useEffect(() => {
    if (!enabled || !uid) return;
    const filter = Object.entries(JSON.parse(key)).find(([k]) =>
      [
        "customer_id",
        "owner_id",
        "recipient_id",
        "conversation_id",
        "vehicle_id",
      ].includes(k),
    );
    const channel = db
      .channel("ac-data-" + table + "-" + requestKey)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table,
          ...(filter ? { filter: `${filter[0]}=eq.${filter[1]}` } : {}),
        },
        () => void fetchPage(),
      )
      .subscribe();
    return () => {
      void db.removeChannel(channel);
    };
  }, [table, enabled, uid, key, requestKey, fetchPage]);
  const reload = useCallback(() => fetchPage(), [fetchPage]);
  const current = result.key === requestKey;
  return {
    data: enabled && current ? result.data : [],
    error: enabled && current ? result.error : "",
    cachedAt: current ? result.cachedAt : undefined,
    loading: enabled && !!uid && (!current || result.loading),
    hasMore: current && result.hasMore,
    reload,
    loadMore: () => fetchPage(current ? result.data.length : 0),
  };
}
