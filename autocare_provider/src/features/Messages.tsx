import { router } from "expo-router";
import {
  Body,
  Busy,
  Button,
  Card,
  Empty,
  Heading,
  Notice,
  Page,
} from "../components/ui";
import { Thread } from "../lib/models";
import { useSession } from "../lib/session";
import { useList } from "../lib/useList";
export default function Messages() {
  const s = useSession(),
    list = useList<Thread>(
      "conversations",
      { business_id: s.business!.id },
      "updated_at",
    );
  return (
    <Page title="Customer messages" onRefresh={list.refresh}>
      <Notice message={list.error} />
      {list.loading && <Busy />}
      {!list.data.length && !list.loading && <Empty />}
      {list.data.map((c) => (
        <Card key={c.id}>
          <Heading>Customer {c.customer_id.slice(0, 8)}</Heading>
          <Body>{new Date(c.updated_at).toLocaleString()}</Body>
          <Button
            title="Open conversation"
            onPress={() =>
              router.push({ pathname: "/chat", params: { id: c.id } })
            }
          />
        </Card>
      ))}
      {list.more && (
        <Button title="More conversations" onPress={list.loadMore} />
      )}
    </Page>
  );
}
