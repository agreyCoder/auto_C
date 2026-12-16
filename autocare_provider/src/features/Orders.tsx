import { useCallback, useEffect, useState } from "react";
import {
  Badge,
  Body,
  Button,
  Card,
  Empty,
  Field,
  Heading,
  Notice,
  Page,
} from "../components/ui";
import { useAction } from "../lib/actions";
import { Order } from "../lib/models";
import { money } from "../lib/money";
import { useSession } from "../lib/session";
import { query, rpc, supabase } from "../lib/supabase";
export default function Orders() {
  const s = useSession(),
    a = useAction(),
    { run } = a,
    [orders, setOrders] = useState<Order[]>([]),
    [selected, setSelected] = useState<Order | null>(null),
    [items, setItems] = useState<
      {
        id: string;
        product_id: string;
        quantity: number;
        unit_price_minor: number;
      }[]
    >([]),
    [reason, setReason] = useState(""),
    [more, setMore] = useState(false);
  const reload = useCallback(async () => {
    try {
      const r = await rpc<Order[]>("provider_order_list", {
        p_business: s.business!.id,
        p_offset: 0,
      });
      setOrders(r);
      setMore(r.length === 30);
    } catch (e) {
      run(async () => {
        throw e;
      });
    }
  }, [s.business, run]);
  useEffect(() => {
    void Promise.resolve().then(reload);
    const ch = supabase
      .channel("own-orders-" + s.business!.id)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "provider_order_fulfillments" },
        () => {
          void reload();
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [reload, s.business]);
  async function open(o: Order) {
    setSelected(o);
    setItems(
      await query("order_items", {
        order_id: o.id,
        business_id: s.business!.id,
      }),
    );
  }
  return (
    <Page
      title="Parts orders"
      onRefresh={() => {
        void reload();
      }}
    >
      <Notice message={a.message} />
      {orders.length === 0 && <Empty />}
      {orders.map((o) => (
        <Card key={o.id}>
          <Heading>{o.customer_name || "Customer"}</Heading>
          <Badge status={o.status} />
          <Body>
            {money(Number(o.own_total_minor))} · Payment: {o.payment_status}
          </Body>
          <Button
            title="View fulfillment"
            secondary
            onPress={() => run(() => open(o), "")}
          />
        </Card>
      ))}
      {more && (
        <Button
          title="Load more"
          disabled={a.busy}
          onPress={() =>
            run(async () => {
              const next = await rpc<Order[]>("provider_order_list", {
                p_business: s.business!.id,
                p_offset: orders.length,
              });
              setOrders([...orders, ...next]);
              setMore(next.length === 30);
            }, "")
          }
        />
      )}{" "}
      {selected && (
        <Card tint>
          <Heading>Order {selected.id.slice(0, 8)}</Heading>
          <Badge status={selected.status} />
          <Body>
            {selected.delivery_method} ·{" "}
            {selected.delivery_address || "Collection at business"}
          </Body>
          {items.map((i) => (
            <Body key={i.id}>
              {i.product_id.slice(0, 8)} · {i.quantity} ×{" "}
              {money(Number(i.unit_price_minor))}
            </Body>
          ))}
          <Field
            label="Cancellation reason"
            value={reason}
            onChange={setReason}
          />
          {(selected.status === "requested"
            ? ["accepted", "cancelled"]
            : selected.status === "accepted"
              ? ["processing", "cancelled"]
              : selected.status === "processing"
                ? ["ready", "cancelled"]
                : selected.status === "ready"
                  ? ["completed"]
                  : []
          ).map((status) => (
            <Button
              key={status}
              title={status}
              disabled={a.busy}
              onPress={() =>
                run(async () => {
                  await rpc("provider_order_action", {
                    p_order: selected.id,
                    p_business: s.business!.id,
                    p_status: status,
                    p_reason: reason,
                  });
                  setSelected({ ...selected, status });
                  await reload();
                })
              }
            />
          ))}
        </Card>
      )}
    </Page>
  );
}
