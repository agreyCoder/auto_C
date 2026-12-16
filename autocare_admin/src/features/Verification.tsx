import { useState } from "react";
import { useGrid } from "../lib/grid";
import { useAdminQuery, useAction } from "../lib/queries";
import { Row, text, when, signed } from "../lib/backend";
import {
  Page,
  Card,
  Table,
  Pagination,
  Badge,
  Modal,
  Alert,
  Loading,
  Button,
  RecordCard,
} from "../components/ui";
import { Filters } from "../components/Filters";
import { ActionForm } from "../components/ActionForm";
export default function Verification() {
  const [kind, setKind] = useState("provider"),
    [selected, setSelected] = useState<Row | null>(null),
    grid = useGrid(kind === "provider" ? "providers" : "workers");
  if (selected)
    return (
      <VerificationDetail
        kind={kind}
        id={String(selected.id)}
        onClose={() => setSelected(null)}
      />
    );
  return (
    <Page
      title="Provider Verification"
      subtitle="Review and verify service providers before they can be listed on AutoCare Tanzania."
    >
      <div className="tabs">
        {["provider", "worker"].map((k) => (
          <button
            key={k}
            className={kind === k ? "tab active" : "tab"}
            onClick={() => {
              setKind(k);
              grid.setOffset(0);
              grid.setStatus("");
            }}
          >
            {k === "provider" ? "Provider businesses" : "Drivers & technicians"}
          </button>
        ))}
      </div>
      <Card>
        <div className="status-tabs tabs">
          {(kind === "provider"
            ? ["pending", "approved", "rejected"]
            : ["under_review", "approved", "rejected"]
          ).map((status) => (
            <button
              key={status}
              className={"tab " + (grid.status === status ? "active" : "")}
              onClick={() => grid.setStatus(status)}
            >
              {status.replaceAll("_", " ")}
            </button>
          ))}
        </div>
        <Filters
          {...grid.filter}
          statuses={
            kind === "provider"
              ? ["pending", "approved", "rejected"]
              : ["under_review", "approved", "rejected"]
          }
        />
        <Alert error={grid.q.error} />
        {grid.q.isLoading ? (
          <Loading />
        ) : (
          <Table
            rows={grid.q.data?.rows || []}
            columns={[
              {
                key: "name",
                title: kind === "provider" ? "Business name" : "Worker name",
              },
              { key: "city", title: "Location" },
              {
                key: "requested_capabilities",
                title: "Services / skills",
                render: (r) => text(r.requested_capabilities || r.roles),
              },
              {
                key: "status",
                title: "Status",
                render: (r) => <Badge value={r.status} />,
              },
              {
                key: "created_at",
                title: "Applied",
                render: (r) => when(r.created_at),
              },
            ]}
            actionLabel="Review"
            onSelect={setSelected}
          />
        )}
        <Pagination
          offset={grid.offset}
          total={grid.q.data?.total || 0}
          onChange={grid.setOffset}
        />
      </Card>
    </Page>
  );
}
function VerificationDetail({
  kind,
  id,
  onClose,
}: {
  kind: string;
  id: string;
  onClose: () => void;
}) {
  const q = useAdminQuery<Row>("admin_detail", { p_kind: kind, p_id: id }),
    m = useAction(),
    [decision, setDecision] = useState("approved"),
    [caps, setCaps] = useState<string[]>([]),
    [error, setError] = useState<unknown>(null);
  const d = q.data,
    record = d?.record as Row | undefined,
    app = d?.application as Row | undefined;
  const requested = app?.requested_capabilities as string[] | undefined;
  const docs = (d?.documents || []) as Row[];
  const state =
    kind === "provider"
      ? text((d?.submission as Row)?.status)
      : text(record?.verification_status);
  return (
    <Modal
      variant="panel"
      title="Provider Verification Detail"
      onClose={onClose}
    >
      <Alert error={q.error || error} />
      {q.isLoading ? (
        <Loading />
      ) : (
        <>
          <Card className="provider-summary">
            <div>
              <h2>{text(record?.name || record?.full_name)}</h2>
              <Badge value={state} />
              <p>{text(record?.description || record?.city)}</p>
            </div>
            <div>
              <p>{text(record?.city)}</p>
              <p>{text(record?.phone)}</p>
              <p>{text(record?.email)}</p>
            </div>
          </Card>
          <details>
            <summary>Business Information</summary>
            <RecordCard row={record} omit={["created_at", "id", "worker_id"]} />
          </details>
          <h3>Uploaded Documents</h3>
          <div className="document-grid">
            {docs.map((doc) => (
              <Card key={text(doc.id)}>
                <strong>{text(doc.kind).replaceAll("_", " ")}</strong>
                <small>{when(doc.created_at)}</small>
                <Button
                  secondary
                  onClick={async () => {
                    setError(null);
                    try {
                      const url = await signed(
                        kind === "provider"
                          ? "provider-verification"
                          : "worker-documents",
                        String(doc.object_path),
                      );
                      window.open(url, "_blank", "noopener,noreferrer");
                    } catch (e) {
                      setError(e);
                    }
                  }}
                >
                  View document
                </Button>
              </Card>
            ))}
          </div>
          {!docs.length && (
            <Alert error="No documents submitted. Approval remains blocked until required documents are uploaded." />
          )}
          <h3>Decision history</h3>
          {((d?.history || []) as Row[]).map((h) => (
            <div className="timeline-row" key={text(h.id)}>
              <Badge value={h.decision} />
              <span>{text(h.reason)}</span>
              <small>{when(h.created_at)}</small>
            </div>
          ))}
          {["pending", "under_review"].includes(state) ? (
            <>
              <h3>Review decision</h3>
              <div className="tabs review-decisions">
                {["approved", "changes_requested", "rejected"].map((v) => (
                  <button
                    key={v}
                    className={"tab " + (v === decision ? "active" : "")}
                    onClick={() => setDecision(v)}
                  >
                    {v === "approved"
                      ? "Approve Provider"
                      : v === "changes_requested"
                        ? "Request Changes"
                        : "Reject Application"}
                  </button>
                ))}
              </div>
              {kind === "provider" && (
                <fieldset>
                  <legend>Approve requested capabilities</legend>
                  {requested?.map((c) => (
                    <label className="check-option" key={c}>
                      <input
                        type="checkbox"
                        checked={caps.includes(c)}
                        onChange={(e) =>
                          setCaps(
                            e.target.checked
                              ? [...caps, c]
                              : caps.filter((x) => x !== c),
                          )
                        }
                      />
                      {c}
                    </label>
                  ))}
                </fieldset>
              )}
              <ActionForm
                key={decision}
                danger
                fields={[
                  {
                    key: "reason",
                    label: "Decision explanation",
                    type: "textarea",
                    required: true,
                  },
                  ...(kind === "worker"
                    ? [
                        {
                          key: "independent",
                          label: "May accept independent jobs",
                          type: "checkbox" as const,
                          value: "false",
                        },
                      ]
                    : []),
                ]}
                label="Confirm review decision"
                onSubmit={async (v) => {
                  await m.mutateAsync({
                    name: "verify",
                    args: {
                      id,
                      kind,
                      decision,
                      reason: v.reason,
                      capabilities: caps,
                      independent: v.independent === "true",
                    },
                  });
                  onClose();
                }}
              />
            </>
          ) : (
            <p>
              This application is {state.replaceAll("_", " ")}. A new submission
              is required for another review.
            </p>
          )}
        </>
      )}
    </Modal>
  );
}
