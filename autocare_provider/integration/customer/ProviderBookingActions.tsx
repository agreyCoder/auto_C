import React, { useState } from "react";
import { Button, Card, Body, Notice } from "../components/ui";
import { useData } from "../lib/useData";
import { rpc } from "../lib/backend";
export default function ProviderBookingActions({
  bookingId,
  status,
  onDone,
}: {
  bookingId: string;
  status: string;
  onDone: () => Promise<void>;
}) {
  const proposals = useData("booking_reschedule_proposals", {
      booking_id: bookingId,
    }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function act(name: string, args: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      await rpc(name, args);
      await onDone();
      await proposals.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Notice text={error || proposals.error} />
      {proposals.data
        .filter((p) => p.status === "pending" && ["requested","accepted","rescheduled"].includes(status))
        .map((p) => (
          <Card key={p.id}>
            <Body>
              Provider proposes: {new Date(p.proposed_at).toLocaleString()} ·
              {p.reason}
            </Body>
            <Button
              title="Accept new time"
              disabled={busy}
              onPress={() =>
                act("customer_decide_reschedule", {
                  p_proposal: p.id,
                  p_accept: true,
                })
              }
            />
            <Button
              title="Keep original time"
              secondary
              disabled={busy}
              onPress={() =>
                act("customer_decide_reschedule", {
                  p_proposal: p.id,
                  p_accept: false,
                })
              }
            />
          </Card>
        ))}
      {status === "completion_pending" && (
        <Button
          title="Confirm completed service"
          disabled={busy}
          onPress={() =>
            act("customer_confirm_booking", { p_booking: bookingId })
          }
        />
      )}
    </>
  );
}
