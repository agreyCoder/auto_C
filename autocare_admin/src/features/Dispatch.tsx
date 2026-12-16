import { Siren, MapPin, RefreshCw } from "lucide-react";
import { useState } from "react";
import { useGrid } from "../lib/grid";
import { useAction, useAdminQuery } from "../lib/queries";
import { Row, text, ref, when } from "../lib/backend";
import { minor } from "../lib/money";
import { MapPanel } from "../lib/maps";
import {
  Page,
  Card,
  Modal,
  Table,
  Alert,
  Badge,
  Loading,
  RecordCard,
  Pagination,
  Button,
} from "../components/ui";
import { ActionForm } from "../components/ActionForm";
import { Filters } from "../components/Filters";
export default function Dispatch() {
  const grid = useGrid("emergencies"),
    [selected, setSelected] = useState<Row | null>(null),
    [view, setView] = useState("map");
  return (
    <Page
      title="Emergency Dispatch"
      subtitle="Real-time emergency service requests and driver dispatching."
    >
      <div className="tabs">
        {["list", "map"].map((v) => (
          <button
            key={v}
            className={"tab " + (view === v ? "active" : "")}
            onClick={() => setView(v)}
          >
            {v === "list" ? "Request queue" : "Map & queue"}
          </button>
        ))}
      </div>
      {view === "map" && (
        <div className="dispatch-grid">
          <MapPanel rows={grid.q.data?.rows || []} />
          <Card>
            <div className="card-heading">
              <h2>Emergency Queue ({grid.q.data?.total ?? 0})</h2>
              <button
                className="text-button"
                onClick={() => {
                  void grid.q.refetch();
                }}
                aria-label="Refresh emergency queue"
              >
                <RefreshCw size={16} />
              </button>
            </div>
            <Alert error={grid.q.error} />
            {grid.q.isLoading ? (
              <Loading />
            ) : (
              (grid.q.data?.rows || []).map((r) => (
                <div className="queue-card" key={text(r.id)}>
                  <span className="queue-icon">
                    <Siren size={22} />
                  </span>
                  <div>
                    <h3>{text(r.type)}</h3>
                    <p>
                      <MapPin size={12} /> {text(r.location_text)}
                    </p>
                    <p>{text(r.customer_name)}</p>
                    <Badge value={r.status} />
                  </div>
                  <button
                    className="text-button"
                    onClick={() => setSelected(r)}
                  >
                    Manage
                  </button>
                </div>
              ))
            )}
            {!grid.q.isLoading && !grid.q.data?.rows.length && (
              <p>No emergency requests match these filters.</p>
            )}
            <Pagination
              offset={grid.offset}
              total={grid.q.data?.total || 0}
              onChange={grid.setOffset}
            />
          </Card>
        </div>
      )}
      {view === "list" && (
        <Card>
          <Filters
            {...grid.filter}
            statuses={[
              "requested",
              "accepted",
              "en_route",
              "arrived",
              "completed",
              "cancelled",
              "unavailable",
            ]}
          />
          <Alert error={grid.q.error} />
          {grid.q.isLoading ? (
            <Loading />
          ) : (
            <Table
              rows={grid.q.data?.rows || []}
              columns={[
                { key: "type", title: "Emergency" },
                { key: "customer_name", title: "Customer" },
                { key: "location_text", title: "Recorded location" },
                {
                  key: "status",
                  title: "Request",
                  render: (r) => <Badge value={r.status} />,
                },
                {
                  key: "job_status",
                  title: "Assignment",
                  render: (r) => <Badge value={r.job_status} />,
                },
                {
                  key: "created_at",
                  title: "Requested",
                  render: (r) => when(r.created_at),
                },
              ]}
              onSelect={setSelected}
            />
          )}
          <Pagination
            offset={grid.offset}
            total={grid.q.data?.total || 0}
            onChange={grid.setOffset}
          />
        </Card>
      )}
      {selected && (
        <DispatchDetail
          id={String(selected.id)}
          onClose={() => setSelected(null)}
        />
      )}
    </Page>
  );
}
function DispatchDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useAdminQuery<Row>("admin_detail", {
      p_kind: "emergency",
      p_id: id,
    }),
    m = useAction(),
    job = q.data?.job as Row | undefined,
    record = q.data?.record as Row | undefined,
    jobID = job?.id ? String(job.id) : "",
    workers = useAdminQuery<Row[]>("admin_workers", { p_job: jobID }, !!jobID),
    [reassign, setReassign] = useState(false);
  return (
    <Modal title="Emergency operations" onClose={onClose}>
      <Alert error={q.error || workers.error || m.error} />
      {q.isLoading ? (
        <Loading />
      ) : (
        <>
          <RecordCard row={record} />
          <Card>
            <h3>Customer</h3>
            <RecordCard row={q.data?.customer as Row} />
          </Card>
          {!job && record?.status === "requested" && (
            <Card>
              <h3>Create field assignment</h3>
              <ActionForm
                fields={[
                  {
                    key: "city",
                    label: "Service city",
                    value: "Dar es Salaam",
                    required: true,
                  },
                  {
                    key: "role",
                    label: "Qualified worker type",
                    type: "select",
                    value: "Mechanic",
                    options: ["Mechanic", "Tow Operator", "Driver"].map(
                      (v) => ({ value: v, label: v }),
                    ),
                  },
                  {
                    key: "fee",
                    label: "Agreed base fee (TSh)",
                    required: true,
                  },
                  {
                    key: "share",
                    label: "Worker share (%)",
                    value: "80",
                    required: true,
                  },
                ]}
                label="Create assignment"
                onSubmit={async (v) => {
                  const share = Number(v.share) * 100;
                  if (!Number.isInteger(share) || share < 0 || share > 10000)
                    throw Error("Worker share must be 0–100%.");
                  await m.mutateAsync({
                    name: "dispatch_create",
                    args: {
                      id,
                      city: v.city,
                      role: v.role,
                      fee_minor: minor(v.fee),
                      share_bps: share,
                    },
                  });
                }}
              />
            </Card>
          )}
          {job && (
            <Card>
              <h3>Assignment {ref(job.id)}</h3>
              <Badge value={job.status} />
              <RecordCard
                row={job}
                omit={["customer_id", "latitude", "longitude", "vehicle_id"]}
              />
              {["requested", "offered"].includes(text(job.status)) && (
                <>
                  <h3>Qualified workers online</h3>
                  {workers.isLoading ? (
                    <Loading />
                  ) : !workers.data?.length ? (
                    <p>
                      No eligible worker is online. Refresh when a qualified
                      worker becomes available.
                    </p>
                  ) : (
                    <ActionForm
                      key={jobID + String(workers.data?.length)}
                      fields={[
                        {
                          key: "worker_id",
                          label: "Available worker",
                          type: "select",
                          value: String(workers.data[0].id),
                          options: workers.data.map((w) => ({
                            value: String(w.id),
                            label: text(w.name) + " · " + text(w.city),
                          })),
                        },
                        {
                          key: "minutes",
                          label: "Offer response window (minutes)",
                          type: "number",
                          value: "5",
                          required: true,
                        },
                      ]}
                      label="Send exclusive job offer"
                      onSubmit={async (v) => {
                        await m.mutateAsync({
                          name: "dispatch_offer",
                          args: {
                            id: jobID,
                            worker_id: v.worker_id,
                            minutes: Number(v.minutes),
                          },
                        });
                      }}
                    />
                  )}
                  <Button
                    secondary
                    onClick={() => {
                      void workers.refetch();
                    }}
                  >
                    Refresh workers
                  </Button>
                </>
              )}
              {[
                "requested",
                "offered",
                "accepted",
                "en_route",
                "arrived",
              ].includes(text(job.status)) && (
                <Button secondary onClick={() => setReassign(!reassign)}>
                  Reassign before work starts
                </Button>
              )}
              {reassign && (
                <ActionForm
                  danger
                  fields={[
                    {
                      key: "reason",
                      label: "Reason for reassignment",
                      type: "textarea",
                      required: true,
                    },
                  ]}
                  label="Expire current offers & release assignment"
                  onSubmit={async (v) => {
                    await m.mutateAsync({
                      name: "dispatch_reassign",
                      args: { id: jobID, reason: v.reason },
                    });
                    setReassign(false);
                  }}
                />
              )}
            </Card>
          )}
          <h3>Offer history</h3>
          <Table
            rows={(q.data?.offers || []) as Row[]}
            columns={[
              {
                key: "worker_id",
                title: "Worker",
                render: (r) => ref(r.worker_id),
              },
              {
                key: "status",
                title: "Response",
                render: (r) => <Badge value={r.status} />,
              },
              {
                key: "deadline",
                title: "Respond before",
                render: (r) => when(r.deadline),
              },
            ]}
          />
        </>
      )}
    </Modal>
  );
}
