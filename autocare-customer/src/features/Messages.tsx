import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useStateStore } from "../lib/state";
import { useData } from "../lib/useData";
import { useRpc, useAction, durableKey, completeKey } from "../lib/customer";
import { InboxThread } from "../domain/models";
import { rpc } from "../lib/backend";
import { d, Screen, Primary, Tap, Empty } from "../components/design";
import { Field, Notice, Busy } from "../components/ui";
import {
  PhotoPicker,
  PickedPhoto,
  PrivatePhoto,
  uploadPhoto,
} from "../components/PhotoUpload";
export function Inbox() {
  const { session, ready } = useStateStore();
  const [offset, setOffset] = useState(0);
  const readMarkers = useData(
    "ac_customer_read_markers",
    { user_id: session?.user.id },
    "read_at",
    !!session,
  );
  const threads = useData(
    "conversations",
    { customer_id: session?.user.id },
    "updated_at",
    !!session,
  );
  const inbox = useRpc<InboxThread[]>(
    "ac_customer_inbox_page",
    { p_offset: offset, p_limit: 50 },
    !!session,
  );
  const changed = JSON.stringify([
    threads.data.map((t) => [t.id, t.updated_at]),
    readMarkers.data,
  ]);
  const reloadInbox = inbox.reload;
  useEffect(() => {
    void reloadInbox();
  }, [changed, reloadInbox]);
  if (!ready) return <Busy />;
  if (!session) return <Redirect href="/" />;
  return (
    <Screen title="Messages">
      <Notice text={inbox.error} />
      {inbox.loading ? (
        <Busy />
      ) : (
        inbox.data?.map((c) => (
          <Tap
            key={c.id}
            label={`Open ${c.name}`}
            onPress={() =>
              router.push({ pathname: "/chat", params: { id: c.id } })
            }
            style={d.card}
          >
            <View style={[d.row, { justifyContent: "space-between" }]}>
              <Text style={d.bold}>{c.name}</Text>
              {Number(c.unread) > 0 && (
                <Text style={d.link}>{c.unread} unread</Text>
              )}
            </View>
            <Text style={d.small}>{c.preview ?? "Start a conversation"}</Text>
            <Text style={d.small}>
              {new Date(c.updated_at).toLocaleString()}
            </Text>
          </Tap>
        ))
      )}
      {!inbox.loading && !inbox.data?.length && (
        <Empty text="Contact a provider from a booking, product or listing to start a conversation." />
      )}
      <View style={d.row}>
        <Primary
          title="Previous"
          disabled={!offset}
          onPress={() => setOffset(Math.max(0, offset - 50))}
        />
        <Primary
          title="Next"
          disabled={(inbox.data?.length ?? 0) < 50}
          onPress={() => setOffset(offset + 50)}
        />
      </View>
      <Primary title="Refresh" onPress={() => void inbox.reload()} />
    </Screen>
  );
}
export function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, ready } = useStateStore();
  const list = useData("messages", { conversation_id: id });
  const attachments = useData("provider_message_attachments", {
    conversation_id: id,
  });
  const contexts = useData("ac_customer_contexts", { conversation_id: id });
  const [body, setBody] = useState(""),
    [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const { busy, notice, setNotice, run } = useAction();
  const latest = list.data[0]?.id;
  useEffect(() => {
    if (id && session)
      void rpc("ac_customer_mark_read", { p_conversation: id }).catch(() => {});
  }, [id, session, latest]);
  if (!ready) return <Busy />;
  if (!session) return <Redirect href="/" />;
  return (
    <Screen title="Messages">
      <Notice text={notice || list.error} />
      {contexts.data.map((c) => (
        <Tap
          key={c.id}
          label={`Open ${c.kind} reference`}
          onPress={() =>
            router.push({
              pathname:
                c.kind === "product"
                  ? "/product"
                  : c.kind === "inquiry"
                    ? "/cars"
                    : "/transaction",
              params: { id: c.target_id, kind: c.kind },
            })
          }
        >
          <Text style={d.link}>
            {c.kind} · {c.target_id.slice(0, 8)}
          </Text>
        </Tap>
      ))}
      {list.hasMore && (
        <Primary
          title="Load older messages"
          onPress={() =>
            void Promise.all([list.loadMore(), attachments.loadMore()])
          }
        />
      )}{" "}
      {[...list.data].reverse().map((m) => (
        <View
          key={m.id}
          style={[
            d.card,
            {
              backgroundColor:
                m.sender_id === session.user.id ? "#FFF1E7" : "#F5F5F5",
            },
          ]}
        >
          <Text style={d.bold}>
            {m.sender_id === session.user.id ? "You" : "Provider"}
          </Text>
          <Text style={{ fontSize: 15, lineHeight: 22 }}>{m.body}</Text>
          {attachments.data
            .filter((a) => a.message_id === m.id)
            .map((a) => (
              <PrivatePhoto
                key={a.id}
                bucket="provider-attachments"
                path={a.object_path}
              />
            ))}
          <Text style={d.small}>{new Date(m.created_at).toLocaleString()}</Text>
        </View>
      ))}
      <Field label="Message" value={body} onChange={setBody} />
      <PhotoPicker photo={photo} onChange={setPhoto} onError={setNotice} />
      <Primary
        title="Send"
        disabled={busy || (!body.trim() && !photo)}
        onPress={() =>
          run(async () => {
            const payload = {
              id,
              body: body.trim() || "Photo inquiry",
              photo: photo
                ? { name: photo.name, length: photo.base64.length }
                : null,
            };
            const messageId = await durableKey(
              session.user.id,
              "message",
              payload,
            );
            await rpc("ac_customer_send_message", {
              p_id: messageId,
              p_conversation: id,
              p_body: payload.body,
            });
            if (photo)
              await uploadPhoto(
                session.user.id,
                "conversation",
                id,
                photo,
                messageId,
              );
            await completeKey(session.user.id, "message", payload);
            setBody("");
            setPhoto(null);
            await list.reload();
            await attachments.reload();
          }, "Message sent")
        }
      />
      <Primary title="Refresh" onPress={() => void list.reload()} />
    </Screen>
  );
}
