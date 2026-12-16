import { StatusMetrics } from "../components/StatusMetrics";
import { useState } from "react";
import { useGrid } from "../lib/grid";
import { useAdminQuery, useAction } from "../lib/queries";
import { Row, text, ref, when } from "../lib/backend";
import { money } from "../lib/money";
import {
  Page,
  Card,
  Table,
  Pagination,
  Badge,
  Modal,
  Alert,
  Loading,
  RecordCard,
} from "../components/ui";
import { Filters } from "../components/Filters";
import { ActionForm } from "../components/ActionForm";
export default function Bookings() {
  const [kind, setKind] = useState("booking"),
    [selected, setSelected] = useState<Row | null>(null),
    grid = useGrid(kind === "booking" ? "bookings" : "orders");
  return (
    <Page
      title="Bookings"
      subtitle="Manage and track all service bookings across the platform."
    >
      <div className="tabs">
        {["booking", "order"].map((k) => (
          <button
            key={k}
            className={"tab " + (kind === k ? "active" : "")}
            onClick={() => {
              setKind(k);
              grid.setOffset(0);
              grid.setStatus("");
            }}
          >
            {k === "booking" ? "Service bookings" : "Parts orders"}
          </button>
        ))}
      </div>
      <StatusMetrics
        kind={kind === "booking" ? "bookings" : "orders"}
        search={grid.search}
        items={[
          { status: "requested", label: "New Bookings" },
          { status: "accepted", label: "Confirmed" },
          { status: "in_progress", label: "In Progress" },
          { status: "completed", label: "Completed" },
        ]}
      />
      <Card>
        <Filters
          {...grid.filter}
          statuses={
            kind === "booking"
              ? [
                  "requested",
                  "accepted",
                  "rescheduled",
                  "in_progress",
                  "completion_pending",
                  "completed",
                  "cancelled",
                ]
              : [
                  "requested",
                  "accepted",
                  "processing",
                  "ready",
                  "completed",
                  "cancelled",
                ]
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
              { key: "customer_name", title: "Customer" },
              {
                key: "business_name",
                title: kind === "booking" ? "Provider" : "Delivery",
                render: (r) =>
                  text(
                    kind === "booking" ? r.business_name : r.delivery_method,
                  ),
              },
              {
                key: "requested_at",
                title: "Date",
                render: (r) => when(r.requested_at || r.created_at),
              },
              {
                key: "amount",
                title: "Amount",
                render: (r) =>
                  money(kind === "booking" ? r.agreed_minor : r.total_minor),
              },
              {
                key: "status",
                title: "Status",
                render: (r) => <Badge value={r.status} />,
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
        <TransactionDetail
          kind={kind}
          id={String(selected.id)}
          onClose={() => setSelected(null)}
        />
      )}
    </Page>
  );
}
function TransactionDetail({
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
    d = q.data,
    record = d?.record as Row | undefined;
  return (
    <Modal
      variant="drawer"
      title={kind === "booking" ? "Booking details" : "Order details"}
      onClose={onClose}
    >
      <Alert error={q.error} />
      {q.isLoading ? (
        <Loading />
      ) : (
        <>
          <RecordCard row={record} />
          <div className="two-columns">
            <Card>
              <h3>Customer</h3>
              <RecordCard row={d?.customer as Row} />
            </Card>
            {kind === "booking" && (
              <Card>
                <h3>Provider & vehicle</h3>
                <RecordCard row={d?.business as Row} />
                <RecordCard row={d?.vehicle as Row} />
              </Card>
            )}
          </div>
          <h3>Status timeline</h3>
          {((d?.timeline || []) as Row[]).map((e, i) => (
            <div className="timeline-row" key={i}>
              <Badge value={e.status} />
              <span>{text(e.reason)}</span>
              <small>{when(e.created_at)}</small>
            </div>
          ))}
          {kind === "order" && (
            <>
              <h3>Seller fulfillment</h3>
              <Table
                rows={(d?.fulfillments || []) as Row[]}
                columns={[
                  {
                    key: "business_id",
                    title: "Business",
                    render: (r) => ref(r.business_id),
                  },
                  {
                    key: "status",
                    title: "State",
                    render: (r) => <Badge value={r.status} />,
                  },
                ]}
              />
              <h3>Order items</h3>
              <Table
                rows={(d?.items || []) as Row[]}
                columns={[
                  {
                    key: "product_id",
                    title: "Product",
                    render: (r) => ref(r.product_id),
                  },
                  { key: "quantity", title: "Quantity" },
                  {
                    key: "unit_price_minor",
                    title: "Unit price",
                    render: (r) => money(r.unit_price_minor),
                  },
                ]}
              />
            </>
          )}
          {kind === "booking" && (
            <>
              <h3>Linked quotations and field assignment</h3>
              <Table
                rows={(d?.quotations || []) as Row[]}
                columns={[
                  { key: "id", title: "Reference", render: (r) => ref(r.id) },
                  {
                    key: "total_minor",
                    title: "Quote total",
                    render: (r) => money(r.total_minor),
                  },
                  {
                    key: "status",
                    title: "Decision",
                    render: (r) => <Badge value={r.status} />,
                  },
                ]}
              />
              <RecordCard row={d?.job as Row} />
            </>
          )}
          {Array.isArray(d?.payments) && (
            <>
              <h3>Payment evidence</h3>
              <Table
                rows={d.payments as Row[]}
                columns={[
                  {
                    key: "status",
                    title: "State",
                    render: (r) => <Badge value={r.status} />,
                  },
                  {
                    key: "amount_minor",
                    title: "Amount",
                    render: (r) => money(r.amount_minor),
                  },
                  { key: "gateway_reference", title: "Gateway reference" },
                ]}
              />
            </>
          )}
          {kind === "booking" &&
            ["requested", "accepted", "rescheduled"].includes(
              text(record?.status),
            ) &&
            !d?.job && (
              <Card>
                <h3>Permitted override</h3>
                <p>
                  Cancel or decline an eligible booking. Agreed prices and
                  payment evidence remain unchanged.
                </p>
                <ActionForm
                  danger
                  fields={[
                    {
                      key: "status",
                      label: "Override",
                      type: "select",
                      value: "cancelled",
                      options: [
                        { value: "cancelled", label: "Cancel booking" },
                        ...(record?.status === "requested"
                          ? [{ value: "declined", label: "Decline request" }]
                          : []),
                      ],
                    },
                    {
                      key: "reason",
                      label: "Required explanation",
                      type: "textarea",
                      required: true,
                    },
                  ]}
                  label="Confirm booking override"
                  onSubmit={async (v) => {
                    await m.mutateAsync({
                      name: "booking_override",
                      args: { id, status: v.status, reason: v.reason },
                    });
                    onClose();
                  }}
                />
              </Card>
            )}
        </>
      )}
    </Modal>
  );
}
