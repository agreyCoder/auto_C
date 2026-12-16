import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useGrid } from "../lib/grid";
import { useAction, useAdminQuery } from "../lib/queries";
import { db, signed, Row, text, ref } from "../lib/backend";
import { money } from "../lib/money";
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
export default function Marketplace() {
  const grid = useGrid("listings"),
    [selected, setSelected] = useState<Row | null>(null);
  return (
    <Page
      title="Marketplace Moderation"
      subtitle="Review and moderate marketplace listings before they go live."
    >
      <Card>
        <Filters
          {...grid.filter}
          statuses={["draft", "pending", "published", "rejected", "removed"]}
        />
        <Alert error={grid.q.error} />
        {grid.q.isLoading ? (
          <Loading />
        ) : (
          <Table
            rows={grid.q.data?.rows || []}
            columns={[
              { key: "name", title: "Listing / service" },
              { key: "kind", title: "Type" },
              { key: "business_name", title: "Seller" },
              {
                key: "price_minor",
                title: "Price",
                render: (r) => money(r.price_minor),
              },
              {
                key: "status",
                title: "State",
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
        <ModerationDetail row={selected} onClose={() => setSelected(null)} />
      )}
    </Page>
  );
}
function ModerationDetail({ row, onClose }: { row: Row; onClose: () => void }) {
  const detail = useAdminQuery<Row>("admin_listing_detail", {
    p_kind: row.kind,
    p_id: row.id,
  });
  const m = useAction(),
    [error, setError] = useState<unknown>(null),
    images = useQuery({
      queryKey: ["moderation-images", row.id],
      queryFn: async () => {
        if (row.kind !== "product") return [];
        const { data, error } = await db
          .from("product_images")
          .select("*")
          .eq("product_id", row.id);
        if (error) throw error;
        return data as Row[];
      },
    });
  return (
    <Modal title={"Review " + text(row.name)} onClose={onClose}>
      <p>
        {text(row.business_name)} · {ref(row.id)}
      </p>
      <Badge value={row.status} />
      <h3>{money(row.price_minor)}</h3>
      <Alert error={error || images.error || detail.error} />
      <RecordCard row={detail.data?.record as Row} />
      <h3>Moderation history</h3>
      <Table
        rows={(detail.data?.history || []) as Row[]}
        columns={[
          { key: "decision", title: "Decision" },
          { key: "reason", title: "Reason" },
        ]}
      />
      {images.data?.map((im) => (
        <Button
          key={text(im.id)}
          secondary
          onClick={async () => {
            try {
              window.open(
                await signed("provider-products", String(im.object_path)),
                "_blank",
                "noopener,noreferrer",
              );
            } catch (e) {
              setError(e);
            }
          }}
        >
          Review private product image
        </Button>
      ))}
      <ActionForm
        danger
        fields={[
          {
            key: "decision",
            label: "Moderation decision",
            type: "select",
            value: "published",
            options: ["published", "pending", "rejected", "removed"].map(
              (v) => ({ value: v, label: v }),
            ),
          },
          {
            key: "reason",
            label: "Review explanation",
            type: "textarea",
            required: true,
          },
        ]}
        label="Confirm moderation"
        onSubmit={async (v) => {
          await m.mutateAsync({
            name: "moderate",
            args: {
              id: row.id,
              kind: row.kind,
              decision: v.decision,
              reason: v.reason,
            },
          });
          onClose();
        }}
      />
    </Modal>
  );
}
