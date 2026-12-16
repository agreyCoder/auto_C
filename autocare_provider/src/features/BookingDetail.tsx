import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  Badge,
  Body,
  Busy,
  Button,
  Card,
  Field,
  Heading,
  Notice,
  Page,
} from "../components/ui";
import { useAction } from "../lib/actions";
import { dateInput } from "../lib/dates";
import { Booking, Service } from "../lib/models";
import { money } from "../lib/money";
import { useSession } from "../lib/session";
import { rpc } from "../lib/supabase";
import { useList } from "../lib/useList";
type Detail = {
  booking: Booking;
  customer: { name: string; phone: string };
  vehicle: { make: string; model: string; registration: string };
  service: Service;
};
export default function BookingDetail() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    s = useSession(),
    a = useAction();
  const { run } = a;
  const [d, setD] = useState<Detail | null>(null),
    [reason, setReason] = useState(""),
    [time, setTime] = useState(""),
    [staff, setStaff] = useState(""),
    [candidates, setCandidates] = useState<{ id: string; name: string }[]>([]);
  const events = useList<{
    id: string;
    status: string;
    reason: string;
    created_at: string;
  }>("booking_status_events", { booking_id: id });
  const proposals = useList<{
    id: string;
    status: string;
    proposed_at: string;
  }>("booking_reschedule_proposals", { booking_id: id });
  const reload = useCallback(async () => {
    try {
      setD(await rpc("provider_booking_detail", { p_booking: id }));
    } catch (e) {
      run(async () => {
        throw e;
      });
    }
  }, [id, run]);
  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);
  const businessID = s.business!.id,
    canDispatch = s.can("dispatch");
  useEffect(() => {
    if (canDispatch)
      rpc<{ id: string; name: string }[]>("provider_assignment_candidates", {
        p_business: businessID,
      })
        .then(setCandidates)
        .catch((e) =>
          run(async () => {
            throw e;
          }),
        );
  }, [businessID, canDispatch, run]);
  async function act(status: string) {
    await rpc("provider_booking_action", {
      p_booking: id,
      p_status: status,
      p_reason: reason,
      p_new_time: status === "propose_time" ? dateInput(time) : null,
    });
    await reload();
    await events.refresh();
    await proposals.refresh();
  }
  return (
    <Page
      title="Booking details"
      onRefresh={() => {
        void reload();
        void events.refresh();
        void proposals.refresh();
      }}
    >
      <Notice message={a.message || events.error || proposals.error} />
      {!d ? (
        <Busy />
      ) : (
        <>
          <Card>
            <Badge status={d.booking.status} />
            <Heading>{d.service?.name}</Heading>
            <Body>
              {d.customer?.name} · {d.customer?.phone}
            </Body>
            <Body>
              {d.vehicle?.make} {d.vehicle?.model} · {d.vehicle?.registration}
            </Body>
            <Body>{new Date(d.booking.requested_at).toLocaleString()}</Body>
            <Body>{d.booking.note}</Body>
            <Heading>
              {d.booking.agreed_minor == null
                ? "Price pending"
                : money(Number(d.booking.agreed_minor))}
            </Heading>
          </Card>
          <Field label="Action reason" value={reason} onChange={setReason} />
          {(d.booking.status === "requested"
            ? ["accepted", "declined"]
            : ["accepted", "rescheduled"].includes(d.booking.status)
              ? ["in_progress", "cancelled"]
              : d.booking.status === "in_progress"
                ? ["completion_pending"]
                : []
          ).map((status) => (
            <Button
              key={status}
              title={
                status === "completion_pending"
                  ? "Send for customer completion confirmation"
                  : status.replaceAll("_", " ")
              }
              disabled={a.busy}
              onPress={() => run(() => act(status))}
            />
          ))}
          {["requested", "accepted", "rescheduled"].includes(
            d.booking.status,
          ) && (
            <>
              <Field
                label="New date and time · Tanzania (YYYY-MM-DD HH:mm)"
                value={time}
                onChange={setTime}
              />
              <Button
                title="Propose reschedule to customer"
                secondary
                disabled={a.busy}
                onPress={() =>
                  run(
                    () => act("propose_time"),
                    "Waiting for customer decision",
                  )
                }
              />
            </>
          )}
          <Button
            title="Message customer"
            secondary
            disabled={a.busy}
            onPress={() =>
              run(async () => {
                const c = await rpc<string>("provider_contact_thread", {
                  p_business: s.business!.id,
                  p_customer: d.booking.customer_id,
                  p_kind: "booking",
                  p_target: id,
                });
                router.push({ pathname: "/chat", params: { id: c } });
              }, "")
            }
          />
          {s.can("dispatch") && (
            <>
              <Heading>Choose available staff</Heading>
              {candidates.map((c) => (
                <Button
                  key={c.id}
                  title={c.name || "Team member"}
                  secondary={staff !== c.id}
                  onPress={() => setStaff(c.id)}
                />
              ))}
              <Button
                title="Assign business staff"
                secondary
                disabled={a.busy}
                onPress={() =>
                  run(() =>
                    rpc("provider_assign_staff", {
                      p_booking: id,
                      p_user: staff,
                    }),
                  )
                }
              />
            </>
          )}
          <Heading>Reschedule proposals</Heading>
          {proposals.data.map((p) => (
            <Card key={p.id}>
              <Badge status={p.status} />
              <Body>{new Date(p.proposed_at).toLocaleString()}</Body>
            </Card>
          ))}
          <Heading>Timeline</Heading>
          {events.data.map((e) => (
            <Card key={e.id}>
              <Badge status={e.status} />
              <Body>
                {e.reason} · {new Date(e.created_at).toLocaleString()}
              </Body>
            </Card>
          ))}
        </>
      )}
    </Page>
  );
}
