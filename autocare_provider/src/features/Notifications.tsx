import {
  Body,
  Button,
  Card,
  Empty,
  Heading,
  Notice,
  Page,
} from "../components/ui";
import { useAction } from "../lib/actions";
import { useSession } from "../lib/session";
import { supabase } from "../lib/supabase";
import { useList } from "../lib/useList";
export default function Notifications() {
  const s = useSession(),
    a = useAction(),
    { run } = a,
    list = useList<{
      id: string;
      title: string;
      body: string;
      read_at: string | null;
    }>("notifications", { recipient_id: s.session!.user.id });
  return (
    <Page title="Notifications" onRefresh={list.refresh}>
      <Notice message={a.message || list.error} />
      {!list.data.length && !list.loading && <Empty />}
      {list.data.map((n) => (
        <Card key={n.id} tint={!n.read_at}>
          <Heading>{n.title}</Heading>
          <Body>{n.body}</Body>
          {!n.read_at && (
            <Button
              title="Mark read"
              secondary
              disabled={a.busy}
              onPress={() =>
                run(async () => {
                  const { error } = await supabase
                    .from("notifications")
                    .update({ read_at: new Date().toISOString() })
                    .eq("id", n.id);
                  if (error) throw error;
                  await list.refresh();
                }, "")
              }
            />
          )}
        </Card>
      ))}
      {list.more && (
        <Button title="More notifications" onPress={list.loadMore} />
      )}
    </Page>
  );
}
