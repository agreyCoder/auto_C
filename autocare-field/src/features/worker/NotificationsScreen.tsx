import React, { useState } from "react";
import {
  Page,
  Card,
  Heading,
  Body,
  Button,
  Notice,
  Busy,
  Empty,
} from "../../components/ui";
import { useSession } from "../../lib/session";
import { useList } from "../../lib/useList";
import { Notification } from "../../lib/models";
import { supabase } from "../../lib/supabase";
export default function NotificationsScreen() {
  const { session, t } = useSession();
  const list = useList<Notification>("notifications", {
    recipient_id: session?.user.id,
  });
  const [error, setError] = useState("");
  return (
    <Page title={t("notifications")} onRefresh={list.refresh}>
      <Notice message={error || list.error} />
      {list.loading ? (
        <Busy />
      ) : !list.data.length ? (
        <Empty />
      ) : (
        list.data.map((n) => (
          <Card key={n.id}>
            <Heading>
              {!n.read_at ? "● " : ""}
              {n.title}
            </Heading>
            <Body>{n.body}</Body>
            <Body>{new Date(n.created_at).toLocaleString()}</Body>
            {!n.read_at && (
              <Button
                secondary
                title={t("markRead")}
                onPress={() => {
                  void supabase
                    .from("notifications")
                    .update({ read_at: new Date().toISOString() })
                    .eq("id", n.id)
                    .then(({ error }) => {
                      if (error) setError(error.message);
                      else void list.refresh();
                    });
                }}
              />
            )}
          </Card>
        ))
      )}
      {list.more && (
        <Button title={t("loadMore")} onPress={() => list.loadMore()} />
      )}
    </Page>
  );
}
