import { useState } from "react";
import { useGrid } from "../lib/grid";
import { useAction, useAdminQuery } from "../lib/queries";
import { db, Row, text, when, signed, rpc } from "../lib/backend";
import { useAuth } from "../lib/auth";
import { minor } from "../lib/money";
import {
  Page,
  Card,
  Pagination,
  Modal,
  Alert,
  Badge,
  Loading,
  Button,
  RecordCard,
} from "../components/ui";
import { ActionForm } from "../components/ActionForm";
import { Filters } from "../components/Filters";
export default function Support() {
  const grid = useGrid("tickets"),
    m = useAction(),
    [selected, setSelected] = useState<Row | null>(null),
    [create, setCreate] = useState(false),
    [search, setSearch] = useState(""),
    customers = useAdminQuery<Row[]>(
      "admin_support_customers",
      { p_search: search },
      create,
    );
  return (
    <Page
      title="Support & Disputes"
      subtitle="Manage customer support tickets, disputes and resolution cases."
      actions={<Button onClick={() => setCreate(true)}>New ticket</Button>}
    >
      <Filters
        {...grid.filter}
        statuses={["open", "in_progress", "escalated", "resolved"]}
      />
      <Alert error={grid.q.error} />
      <div className="support-workspace">
        <div className="ticket-list">
          {grid.q.isLoading ? (
            <Loading />
          ) : (
            (grid.q.data?.rows || []).map((ticket) => (
              <button
                key={text(ticket.id)}
                className={
                  "ticket-item " +
                  (selected?.id === ticket.id ? "selected" : "")
                }
                onClick={() => setSelected(ticket)}
              >
                <div className="ticket-meta">
                  <strong>#{text(ticket.id).slice(0, 8)}</strong>
                  <Badge value={ticket.priority} />
                  <small>
                    <Badge value={ticket.status} />
                  </small>
                </div>
                <h3>{text(ticket.subject)}</h3>
                <p>
                  {text(ticket.customer_name)} · {when(ticket.created_at)}
                </p>
              </button>
            ))
          )}
          {!grid.q.isLoading && !grid.q.data?.rows.length && (
            <Card>
              <p>No tickets match these filters.</p>
            </Card>
          )}
          <Pagination
            offset={grid.offset}
            total={grid.q.data?.total || 0}
            onChange={grid.setOffset}
          />
        </div>
        {selected ? (
          <TicketDetail
            key={String(selected.id)}
            id={String(selected.id)}
            onClose={() => setSelected(null)}
          />
        ) : (
          <Card>
            <h2>Ticket conversation</h2>
            <p>
              Select a ticket to review its conversation, evidence and internal
              notes.
            </p>
          </Card>
        )}
      </div>
      {create && (
        <Modal title="Create support ticket" onClose={() => setCreate(false)}>
          <label className="field-label">
            Find customer
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer name"
            />
          </label>
          <Alert error={customers.error} />
          {customers.isLoading ? (
            <Loading />
          ) : customers.data?.length ? (
            <ActionForm
              key={search}
              fields={[
                {
                  key: "customer_id",
                  label: "Customer",
                  type: "select",
                  value: String(customers.data[0].id),
                  options: customers.data.map((c) => ({
                    value: String(c.id),
                    label: text(c.name),
                  })),
                },
                { key: "subject", label: "Subject", required: true },
                {
                  key: "priority",
                  label: "Priority",
                  type: "select",
                  value: "normal",
                  options: ["low", "normal", "high", "urgent"].map((v) => ({
                    value: v,
                    label: v,
                  })),
                },
                {
                  key: "body",
                  label: "Issue description",
                  type: "textarea",
                  required: true,
                },
              ]}
              label="Create ticket"
              onSubmit={async (v) => {
                await m.mutateAsync({ name: "ticket_create", args: v });
                setCreate(false);
              }}
            />
          ) : (
            <p>No matching customer found.</p>
          )}
        </Modal>
      )}
    </Page>
  );
}
function TicketDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const a = useAuth(),
    q = useAdminQuery<Row>("admin_detail", { p_kind: "ticket", p_id: id }),
    m = useAction(),
    [tab, setTab] = useState("conversation"),
    [error, setError] = useState<unknown>(null),
    [uploading, setUploading] = useState(false);
  const agents = useAdminQuery<Row[]>("admin_support_agents");
  const record = q.data?.record as Row | undefined;
  return (
    <Modal variant="panel" title="Support Ticket" onClose={onClose}>
      <Alert error={q.error || error || agents.error} />
      {q.isLoading ? (
        <Loading />
      ) : (
        <>
          <div className="ticket-summary">
            <div className="ticket-meta">
              <strong>#{id.slice(0, 8)}</strong>
              <Badge value={record?.status} />
            </div>
            <h2>{text(record?.subject)}</h2>
            <p>
              {text((q.data?.customer as Row)?.full_name)} ·{" "}
              {when(record?.created_at)}
            </p>
          </div>
          <details>
            <summary>Customer, provider & ticket information</summary>
            <RecordCard row={record} />
            <div className="two-columns">
              <Card>
                <h3>Customer</h3>
                <RecordCard row={q.data?.customer as Row} />
              </Card>
              <Card>
                <h3>Provider</h3>
                <RecordCard row={q.data?.business as Row} />
              </Card>
            </div>
          </details>
          <div className="tabs">
            {["conversation", "notes", "evidence", "resolution"].map((t) => (
              <button
                key={t}
                className={"tab " + (tab === t ? "active" : "")}
                onClick={() => setTab(t)}
              >
                {t === "notes" ? "Internal notes" : t}
              </button>
            ))}
          </div>
          {["conversation", "notes"].includes(tab) && (
            <>
              {(
                (q.data?.[tab === "notes" ? "notes" : "messages"] ||
                  []) as Row[]
              ).map((x) => (
                <Card
                  key={text(x.id)}
                  className={tab === "notes" ? "internal-note" : "message"}
                >
                  <strong>
                    {tab === "notes"
                      ? "Internal · staff only"
                      : text(x.sender_name)}
                  </strong>
                  <p>{text(x.body)}</p>
                  <small>{when(x.created_at)}</small>
                </Card>
              ))}
              {record?.status !== "resolved" && (
                <ActionForm
                  key={tab}
                  fields={[
                    {
                      key: "body",
                      label:
                        tab === "notes"
                          ? "Staff-only internal note"
                          : "Reply visible to ticket participants",
                      type: "textarea",
                      required: true,
                    },
                  ]}
                  label={
                    tab === "notes" ? "Save internal note" : "Send ticket reply"
                  }
                  onSubmit={async (v) => {
                    await m.mutateAsync({
                      name: "ticket_message",
                      args: { id, body: v.body, internal: tab === "notes" },
                    });
                  }}
                />
              )}
            </>
          )}
          {tab === "evidence" && (
            <>
              <p>Private JPEG, PNG or PDF evidence, up to 10 MB.</p>
              {((q.data?.attachments || []) as Row[]).map((x) => (
                <Button
                  key={text(x.id)}
                  secondary
                  onClick={async () => {
                    try {
                      window.open(
                        await signed("support-evidence", String(x.object_path)),
                        "_blank",
                        "noopener,noreferrer",
                      );
                    } catch (e) {
                      setError(e);
                    }
                  }}
                >
                  View evidence · {when(x.created_at)}
                </Button>
              ))}
              <label className="field-label">
                Add evidence
                <input
                  type="file"
                  accept="image/jpeg,image/png,application/pdf"
                  disabled={uploading}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setUploading(true);
                    setError(null);
                    try {
                      if (f.size > 10 * 1024 * 1024)
                        throw Error("Evidence must be under 10 MB.");
                      const path =
                        id +
                        "/" +
                        a.session!.user.id +
                        "/" +
                        crypto.randomUUID();
                      const { error } = await db.storage
                        .from("support-evidence")
                        .upload(path, f, {
                          contentType: f.type,
                          upsert: false,
                        });
                      if (error) throw error;
                      await rpc("support_attach", {
                        p_ticket: id,
                        p_path: path,
                      });
                      await q.refetch();
                    } catch (e) {
                      setError(e);
                    } finally {
                      setUploading(false);
                    }
                  }}
                />
              </label>
            </>
          )}
          {tab === "resolution" && (
            <>
              {((q.data?.resolutions || []) as Row[]).map((r) => (
                <RecordCard key={text(r.id)} row={r} />
              ))}
              <ActionForm
                danger
                fields={[
                  {
                    key: "status",
                    label: "Ticket state",
                    type: "select",
                    value: String(record?.status || "open"),
                    options: [
                      "open",
                      "in_progress",
                      "escalated",
                      "resolved",
                    ].map((v) => ({ value: v, label: v })),
                  },
                  {
                    key: "priority",
                    label: "Priority",
                    type: "select",
                    value: String(record?.priority || "normal"),
                    options: ["low", "normal", "high", "urgent"].map((v) => ({
                      value: v,
                      label: v,
                    })),
                  },
                  {
                    key: "assigned_to",
                    label: "Assign support colleague",
                    type: "select",
                    value: String(record?.assigned_to || ""),
                    options: [
                      { value: "", label: "Unassigned" },
                      ...(agents.data || []).map((x) => ({
                        value: String(x.id),
                        label: text(x.name) + " · " + text(x.role),
                      })),
                    ],
                  },
                  ...(a.can("finance")
                    ? [
                        {
                          key: "adjustment",
                          label:
                            "Approved financial adjustment (TSh; authorization record only)",
                          value: "0",
                        },
                      ]
                    : []),
                  {
                    key: "reason",
                    label: "Resolution / change explanation",
                    type: "textarea",
                    required: true,
                  },
                ]}
                label="Confirm ticket update"
                onSubmit={async (v) => {
                  await m.mutateAsync({
                    name: "ticket_update",
                    args: {
                      id,
                      status: v.status,
                      priority: v.priority,
                      assigned_to: v.assigned_to,
                      reason: v.reason,
                      adjustment_minor: v.adjustment ? minor(v.adjustment) : 0,
                    },
                  });
                }}
              />
              <p>
                A recorded adjustment does not move money. Refunds and transfers
                remain separate, verified financial operations.
              </p>
            </>
          )}
        </>
      )}
    </Modal>
  );
}
