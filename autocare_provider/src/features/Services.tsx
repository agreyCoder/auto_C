import { router } from "expo-router";
import {
  Badge,
  Body,
  Busy,
  Button,
  Card,
  Empty,
  Heading,
  Notice,
  Page,
} from "../components/ui";
import { Service } from "../lib/models";
import { money } from "../lib/money";
import { useSession } from "../lib/session";
import { useList } from "../lib/useList";
export default function Services() {
  const s = useSession(),
    list = useList<Service>("services", { business_id: s.business!.id });
  return (
    <Page title="Manage services" onRefresh={list.refresh}>
      <Button title="Add service" onPress={() => router.push("/service")} />
      <Notice message={list.error} />
      {list.loading && <Busy />}
      {!list.data.length && !list.loading && <Empty />}
      {list.data.map((x) => (
        <Card key={x.id}>
          <Heading>{x.name}</Heading>
          <Body>
            {money(Number(x.base_price_minor))} · {x.duration_minutes} minutes
          </Body>
          <Badge status={x.active ? "published" : "disabled"} />
          <Button
            title="Edit service"
            secondary
            onPress={() =>
              router.push({ pathname: "/service", params: { id: x.id } })
            }
          />
        </Card>
      ))}
      {list.more && <Button title="Load more" onPress={list.loadMore} />}
    </Page>
  );
}
