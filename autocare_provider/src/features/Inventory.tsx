import { router } from "expo-router";
import { useState } from "react";
import {
  Badge,
  Body,
  Busy,
  Button,
  Card,
  Empty,
  Field,
  Heading,
  Notice,
  Page,
} from "../components/ui";
import { Product } from "../lib/models";
import { money } from "../lib/money";
import { useSession } from "../lib/session";
import { useList } from "../lib/useList";
export default function Inventory() {
  const s = useSession(),
    list = useList<Product>("products", { business_id: s.business!.id }),
    [search, setSearch] = useState("");
  return (
    <Page title="Parts & inventory" onRefresh={list.refresh}>
      <Button
        title="Add product"
        disabled={!s.can("products")}
        onPress={() => router.push("/product")}
      />
      <Field
        label="Search loaded products"
        value={search}
        onChange={setSearch}
      />
      <Notice message={list.error} />
      {list.loading && <Busy />}
      {!list.data.length && !list.loading && <Empty />}
      {list.data
        .filter((p) =>
          (p.name + " " + p.part_number)
            .toLowerCase()
            .includes(search.toLowerCase()),
        )
        .map((p) => (
          <Card key={p.id}>
            <Heading>{p.name}</Heading>
            <Body>
              {p.brand} · {p.part_number}
            </Body>
            <Heading>{money(Number(p.price_minor))}</Heading>
            <Badge status={p.status} />
            <Body>
              {p.stock_quantity} in stock
              {p.stock_quantity <= p.low_stock_at ? " · Low stock" : ""}
            </Body>
            <Button
              title="Edit product / adjust stock"
              secondary
              onPress={() =>
                router.push({ pathname: "/product", params: { id: p.id } })
              }
            />
          </Card>
        ))}
      {list.more && <Button title="Load more" onPress={list.loadMore} />}
    </Page>
  );
}
