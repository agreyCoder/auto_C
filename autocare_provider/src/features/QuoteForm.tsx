import * as Crypto from "expo-crypto";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Body, Button, Card, Field, Notice, Page } from "../components/ui";
import { useAction } from "../lib/actions";
import { dateInput, toTanzaniaInput } from "../lib/dates";
import { Booking, QuoteRequest } from "../lib/models";
import { minor } from "../lib/money";
import { useSession } from "../lib/session";
import { query, rpc } from "../lib/supabase";
export default function QuoteForm() {
  const { request } = useLocalSearchParams<{ request: string }>(),
    s = useSession(),
    a = useAction(),
    { run } = a,
    [id] = useState(Crypto.randomUUID()),
    [booking, setBooking] = useState(""),
    [bookings, setBookings] = useState<Booking[]>([]),
    [note, setNote] = useState(""),
    [valid, setValid] = useState(() =>
      toTanzaniaInput(new Date(Date.now() + 7 * 86400000)),
    ),
    [items, setItems] = useState([
      { description: "Labor", quantity: "1", price: "0" },
    ]);
  const businessID = s.business!.id;
  useEffect(() => {
    query<QuoteRequest>("quotation_requests", { id: request }, 0, 1, "")
      .then(async (r) => {
        if (!r[0]) throw Error("Quote request unavailable");
        const bs = await query<Booking>(
          "bookings",
          { business_id: businessID, customer_id: r[0].customer_id },
          0,
          100,
        );
        setBookings(
          bs.filter((b) =>
            ["requested", "accepted", "rescheduled"].includes(b.status),
          ),
        );
      })
      .catch((e) =>
        run(async () => {
          throw e;
        }),
      );
  }, [businessID, request, run]);
  return (
    <Page title="Prepare quotation">
      <Body>
        Send a clear breakdown of parts, labor and fees. The customer reviews
        and accepts the quotation.
      </Body>
      <Button
        title="Quotation only"
        secondary={booking !== ""}
        onPress={() => setBooking("")}
      />
      {bookings.map((b) => (
        <Button
          key={b.id}
          title={"Link booking · " + new Date(b.requested_at).toLocaleString()}
          secondary={booking !== b.id}
          onPress={() => setBooking(b.id)}
        />
      ))}
      <Field
        label="Valid until · Tanzania time (YYYY-MM-DD HH:mm)"
        value={valid}
        onChange={setValid}
      />
      <Field label="Customer note" value={note} onChange={setNote} />
      {items.map((item, index) => (
        <Card key={index}>
          {Object.entries(item).map(([k, v]) => (
            <Field
              key={k}
              label={k === "price" ? "Unit price (TSh)" : k}
              value={v}
              onChange={(v) =>
                setItems(
                  items.map((x, i) => (i === index ? { ...x, [k]: v } : x)),
                )
              }
            />
          ))}
          <Button
            title="Remove line"
            secondary
            disabled={items.length === 1}
            onPress={() => setItems(items.filter((_, i) => i !== index))}
          />
        </Card>
      ))}
      <Button
        title="Add parts / labor / tax / fee line"
        secondary
        onPress={() =>
          setItems([...items, { description: "", quantity: "1", price: "0" }])
        }
      />
      <Notice message={a.message} />
      <Button
        title="Send quotation to customer"
        disabled={a.busy}
        onPress={() =>
          run(async () => {
            await rpc("provider_send_quote", {
              p_id: id,
              p_request: request,
              p_booking: booking || null,
              p_valid_until: dateInput(valid),
              p_note: note,
              p_items: items.map((i) => ({
                description: i.description,
                quantity: Number(i.quantity),
                unit_price_minor: minor(i.price),
              })),
            });
            router.back();
          })
        }
      />
    </Page>
  );
}
