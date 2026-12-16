import { useState } from "react";
import {
  Badge,
  Body,
  Button,
  Card,
  Field,
  Heading,
  Notice,
  Page,
} from "../components/ui";
import { useAction } from "../lib/actions";
import { Booking } from "../lib/models";
import { minor, money } from "../lib/money";
import { useSession } from "../lib/session";
import { rpc } from "../lib/supabase";
import { useList } from "../lib/useList";
export default function Dispatch() {
  const s = useSession(),
    a = useAction();
  const [source, setSource] = useState(""),
    [role, setRole] = useState("Mechanic"),
    [fee, setFee] = useState("0"),
    [job, setJob] = useState(""),
    [worker, setWorker] = useState(""),
    [workers, setWorkers] = useState<
      { id: string; name: string; city: string }[]
    >([]);
  const bookings = useList<Booking>("bookings", {
      business_id: s.business!.id,
    }),
    jobs = useList<{
      id: string;
      status: string;
      service_role: string;
      base_minor: number;
      title: string;
    }>("job_assignments", { business_id: s.business!.id });
  async function selectJob(id: string) {
    setJob(id);
    setWorker("");
    setWorkers(await rpc("provider_dispatch_workers", { p_job: id }));
  }
  return (
    <Page
      title="Field dispatch"
      onRefresh={() => {
        void jobs.refresh();
        void bookings.refresh();
      }}
    >
      <Body>
        Choose a booking, then offer the work to an available approved
        technician or towing worker.
      </Body>
      <Notice message={a.message || jobs.error || bookings.error} />
      <Heading>Bookings ready for dispatch</Heading>
      {bookings.data
        .filter((b) => ["requested", "accepted"].includes(b.status))
        .map((b) => (
          <Button
            key={b.id}
            title={
              new Date(b.requested_at).toLocaleString() +
              " · " +
              (b.note || "Service booking")
            }
            secondary={source !== b.id}
            onPress={() => {
              setSource(b.id);
              setFee(String(Number(b.agreed_minor || 0) / 100));
            }}
          />
        ))}
      {bookings.more && (
        <Button title="More bookings" onPress={bookings.loadMore} />
      )}
      <Heading>Worker type</Heading>
      {["Mechanic", "Tow Operator", "Driver"].map((r) => (
        <Button
          key={r}
          title={r}
          secondary={role !== r}
          onPress={() => setRole(r)}
        />
      ))}
      <Field label="Agreed job fee (TSh)" value={fee} onChange={setFee} />
      <Button
        title="Create assignment"
        disabled={a.busy || !source || !["owner", "manager"].includes(s.role)}
        onPress={() =>
          a.run(async () => {
            const id = await rpc<string>("create_field_job", {
              p_source: source,
              p_kind: "booking",
              p_city: s.business!.city,
              p_role: role,
              p_fee: minor(fee),
              p_share_bps: 8000,
              p_business: s.business!.id,
            });
            await selectJob(id);
            await jobs.refresh();
          })
        }
      />
      {jobs.data.map((j) => (
        <Card key={j.id}>
          <Heading>{j.title}</Heading>
          <Badge status={j.status} />
          <Body>
            {j.service_role} · {money(Number(j.base_minor))}
          </Body>
          {["requested", "offered"].includes(j.status) && (
            <Button
              title="Choose available worker"
              secondary={job !== j.id}
              onPress={() => a.run(() => selectJob(j.id), "")}
            />
          )}
        </Card>
      ))}
      {jobs.more && <Button title="More assignments" onPress={jobs.loadMore} />}{" "}
      {job && (
        <Card tint>
          <Heading>Available workers</Heading>
          {!workers.length && (
            <Body>
              No eligible workers online. Refresh after a worker becomes
              available.
            </Body>
          )}
          {workers.map((w) => (
            <Button
              key={w.id}
              title={(w.name || "Approved worker") + " · " + w.city}
              secondary={worker !== w.id}
              onPress={() => setWorker(w.id)}
            />
          ))}
          <Button
            title="Refresh available workers"
            secondary
            disabled={a.busy}
            onPress={() => a.run(() => selectJob(job), "")}
          />
          <Button
            title="Offer assignment"
            disabled={
              a.busy || !worker || !["owner", "manager"].includes(s.role)
            }
            onPress={() =>
              a.run(
                () =>
                  rpc("offer_field_job", {
                    p_job: job,
                    p_worker: worker,
                    p_minutes: 5,
                  }),
                "Offer sent. Worker has 5 minutes to respond.",
              )
            }
          />
        </Card>
      )}
    </Page>
  );
}
