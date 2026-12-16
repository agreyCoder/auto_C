import { useState } from "react";
import { useGrid } from "../lib/grid";
import { useAction, useAdminQuery } from "../lib/queries";
import { Row, text, ref, when } from "../lib/backend";
import { money, compactMoney } from "../lib/money";
import {
  Page,
  Card,
  Table,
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
import { DateRange, useRange } from "./Overview";
export default function Finance() {
  const [kind, setKind] = useState("payments"),
    [selected, setSelected] = useState<Row | null>(null),
    [create, setCreate] = useState(false),
    grid = useGrid(kind),
    range = useRange(),
    q = useAdminQuery<Row>("admin_finance", range.args),
    m = useAction(),
    recipients = useAdminQuery<Row[]>("admin_payout_recipients", {}, create);
  return (
    <Page
      title="Finance & Payouts"
      subtitle="Track revenue, commissions and manage provider payouts."
      actions={<DateRange {...range} />}
    >
      <Alert error={q.error} />
      <details className="card integration-notice">
        <summary>Payment settlement details</summary>
        <p>
          Payout approval reserves an existing payout for review. The dashboard
          never simulates a bank transfer. A signed provider receipt must
          confirm the exact approved amount before a payout becomes paid.
        </p>
      </details>
      <div className="metrics">
        {[
          ["gross", "Verified gross payments"],
          ["fees", "Platform commissions"],
          ["provider_net", "Provider net earnings"],
          ["pending", "Pending payouts · all time"],
        ].map(([key, label]) => (
          <Card className="metric" key={key}>
            <span>{label}</span>
            <strong>{q.data ? compactMoney(q.data[key]) : "—"}</strong>
          </Card>
        ))}
      </div>
      <details>
        <summary>Additional ledger totals</summary>
        <div className="metrics">
          {[
            ["refunds", "Refunds"],
            ["worker_net", "Worker net earnings"],
            ["paid", "Paid payouts · all time"],
          ].map(([key, label]) => (
            <Card className="metric" key={key}>
              <span>{label}</span>
              <strong>{q.data ? compactMoney(q.data[key]) : "—"}</strong>
            </Card>
          ))}
        </div>
      </details>
      <div className="tabs finance-tabs">
        {["payments", "payouts", "exceptions"].map((k) => (
          <button
            className={"tab " + (kind === k ? "active" : "")}
            key={k}
            onClick={() => {
              setKind(k);
              grid.setStatus("");
              grid.setOffset(0);
            }}
          >
            {k === "exceptions" ? "Reconciliation exceptions" : k}
          </button>
        ))}
        <Button secondary onClick={() => setCreate(true)}>
          Create payout review
        </Button>
      </div>
      <Card>
        <Filters
          {...grid.filter}
          statuses={
            kind === "payments"
              ? ["pending", "processing", "verified", "failed", "refunded"]
              : kind === "payouts"
                ? ["pending", "paid", "failed"]
                : ["open", "resolved"]
          }
        />
        <Alert error={grid.q.error} />
        {grid.q.isLoading ? (
          <Loading />
        ) : (
          <Table
            rows={grid.q.data?.rows || []}
            columns={[
              { key: "id", title: "Reference", render: (r) => ref(r.id) },
              {
                key: "kind",
                title: kind === "payouts" ? "Recipient" : "Transaction",
                render: (r) => text(r.recipient || r.kind || r.reference),
              },
              {
                key: "amount_minor",
                title: kind === "exceptions" ? "Reason" : "Amount",
                render: (r) =>
                  kind === "exceptions"
                    ? text(r.reason)
                    : money(r.amount_minor),
              },
              {
                key: "status",
                title: "State",
                render: (r) => <Badge value={r.status} />,
              },
              {
                key: "created_at",
                title: "Recorded",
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
      {selected && (
        <Modal title="Financial record" onClose={() => setSelected(null)}>
          <RecordCard row={selected} />
          {kind === "payouts" &&
            selected.status === "pending" &&
            !selected.approval && (
              <ActionForm
                danger
                fields={[
                  {
                    key: "reason",
                    label: "Payout approval explanation",
                    type: "textarea",
                    required: true,
                  },
                ]}
                label="Approve payout review"
                onSubmit={async (v) => {
                  await m.mutateAsync({
                    name: "payout_approve",
                    args: {
                      id: selected.id,
                      kind: selected.kind,
                      reason: v.reason,
                    },
                  });
                  setSelected(null);
                }}
              />
            )}
          {kind === "payments" && (
            <ActionForm
              fields={[
                {
                  key: "reference",
                  label: "External reference",
                  value:
                    text(selected.gateway_reference) === "—"
                      ? ""
                      : String(selected.gateway_reference),
                  required: true,
                },
                {
                  key: "reason",
                  label: "Reconciliation issue",
                  type: "textarea",
                  required: true,
                },
              ]}
              label="Record reconciliation exception"
              onSubmit={async (v) => {
                await m.mutateAsync({
                  name: "finance_exception",
                  args: {
                    id: selected.id,
                    reference: v.reference,
                    reason: v.reason,
                  },
                });
                setSelected(null);
              }}
            />
          )}
          {kind === "exceptions" && selected.status === "open" && (
            <ActionForm
              danger
              fields={[
                {
                  key: "reason",
                  label: "How the exception was reconciled",
                  type: "textarea",
                  required: true,
                },
              ]}
              label="Resolve exception"
              onSubmit={async (v) => {
                await m.mutateAsync({
                  name: "exception_resolve",
                  args: { id: selected.id, reason: v.reason },
                });
                setSelected(null);
              }}
            />
          )}
        </Modal>
      )}
      {create && (
        <Modal title="Create payout review" onClose={() => setCreate(false)}>
          <p>
            Choose a recipient with verified, unallocated earnings. Creating a
            review does not transfer money.
          </p>
          <Alert error={recipients.error} />
          <ActionForm
            danger
            fields={[
              {
                key: "recipient",
                label: "Recipient with available earnings",
                type: "select",
                value: recipients.data?.[0]
                  ? text(recipients.data[0].kind) +
                    ":" +
                    text(recipients.data[0].id)
                  : "",
                options: (recipients.data || []).map((r) => ({
                  value: text(r.kind) + ":" + text(r.id),
                  label: text(r.name) + " · " + money(r.available_minor),
                })),
                required: true,
              },
              {
                key: "reference",
                label: "Unique reconciliation reference",
                required: true,
              },
              {
                key: "reason",
                label: "Review explanation",
                type: "textarea",
                required: true,
              },
            ]}
            label="Create payout from verified earnings"
            onSubmit={async (v) => {
              await m.mutateAsync({
                name: "payout_create",
                args: {
                  id: v.recipient.split(":")[1],
                  kind: v.recipient.split(":")[0],
                  reference: v.reference,
                  reason: v.reason,
                },
              });
              setCreate(false);
            }}
          />
        </Modal>
      )}
    </Page>
  );
}
