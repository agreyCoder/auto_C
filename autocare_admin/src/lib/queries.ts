import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { db, rpc, action, Row, ListResult, channelName } from "./backend";
export function useAdminQuery<T>(name: string, args: Row = {}, enabled = true) {
  return useQuery({
    queryKey: [name, args],
    queryFn: () => rpc<T>(name, args),
    enabled,
    refetchOnWindowFocus: true,
    staleTime: 15000,
    retry: 1,
  });
}
export function useAction() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ name, args }: { name: string; args: Row }) =>
      action(name, args),
    onSuccess: async () => {
      await cache.invalidateQueries();
    },
  });
}
export function useAdminList(
  kind: string,
  search: string,
  status: string,
  offset: number,
  from = "2000-01-01",
  to = "2100-01-01",
) {
  return useAdminQuery<ListResult>("admin_list", {
    p_kind: kind,
    p_search: search,
    p_status: status,
    p_offset: offset,
    p_from: from,
    p_to: to,
  });
}
export function useRealtime() {
  const cache = useQueryClient();
  useEffect(() => {
    let c = db.channel(channelName("admin-workspace"));
    for (const table of [
      "businesses",
      "field_worker_profiles",
      "bookings",
      "orders",
      "job_assignments",
      "job_offers",
      "products",
      "payments",
      "business_payouts",
      "payouts",
      "support_tickets",
      "support_ticket_messages",
      "support_internal_notes",
      "admin_role_assignments",
      "audit_events",
    ])
      c = c.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        () => {
          void cache.invalidateQueries();
        },
      );
    c.subscribe((status) => {
      if (status === "SUBSCRIBED") void cache.invalidateQueries();
    });
    return () => {
      void db.removeChannel(c);
    };
  }, [cache]);
}
