import * as Crypto from "expo-crypto";
import * as DocumentPicker from "expo-document-picker";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Linking } from "react-native";
import {
  Body,
  Busy,
  Button,
  Card,
  Field,
  Heading,
  Notice,
  Page,
} from "../components/ui";
import { useAction } from "../lib/actions";
import { Message } from "../lib/models";
import { useSession } from "../lib/session";
import { rpc, signed, supabase, upload } from "../lib/supabase";
import { useList } from "../lib/useList";
export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    s = useSession(),
    a = useAction(),
    { run } = a,
    messages = useList<Message>("messages", { conversation_id: id }),
    attachments = useList<{
      id: string;
      message_id: string;
      object_path: string;
    }>("provider_message_attachments", { conversation_id: id }),
    [body, setBody] = useState("");
  useEffect(() => {
    void rpc("provider_unread", { p_conversation: id, p_mark: true }).catch(
      () => {},
    );
  }, [id, messages.data.length]);
  async function send(attach = false) {
    let file: DocumentPicker.DocumentPickerAsset | undefined;
    if (attach) {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["application/pdf", "image/jpeg", "image/png"],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      file = result.assets[0];
    }
    const messageID = Crypto.randomUUID();
    const { error } = await supabase.from("messages").insert({
      id: messageID,
      conversation_id: id,
      sender_id: s.session!.user.id,
      body: body.trim() || (file ? "Attachment" : ""),
    });
    if (error) throw error;
    setBody("");
    if (file) {
      const path = id + "/" + s.session!.user.id + "/" + Crypto.randomUUID();
      await upload(
        "provider-attachments",
        path,
        file.uri,
        file.mimeType || "application/pdf",
      );
      await rpc("provider_add_attachment", {
        p_message: messageID,
        p_path: path,
      });
      await attachments.refresh();
    }
    await messages.refresh();
  }
  return (
    <Page
      title="Conversation"
      onRefresh={() => {
        void messages.refresh();
        void attachments.refresh();
      }}
    >
      <Notice message={a.message || messages.error || attachments.error} />
      {messages.loading && <Busy />}
      {[...messages.data].reverse().map((m) => (
        <Card key={m.id} tint={m.sender_id === s.session?.user.id}>
          <Body>
            {m.sender_id === s.session?.user.id ? "You" : "Customer"} ·{" "}
            {new Date(m.created_at).toLocaleString()}
          </Body>
          <Heading>{m.body}</Heading>
          {attachments.data
            .filter((x) => x.message_id === m.id)
            .map((x) => (
              <Button
                key={x.id}
                title="Open attachment"
                secondary
                onPress={() =>
                  run(async () => {
                    await Linking.openURL(
                      await signed("provider-attachments", x.object_path),
                    );
                  }, "")
                }
              />
            ))}
        </Card>
      ))}
      {messages.more && (
        <Button title="Older messages" onPress={messages.loadMore} />
      )}
      <Field label="Message" value={body} onChange={setBody} multiline />
      <Button
        title="Send message"
        disabled={a.busy || !body.trim()}
        onPress={() => run(() => send(), "")}
      />
      <Button
        title="Send attachment"
        secondary
        disabled={a.busy}
        onPress={() => run(() => send(true), "")}
      />
    </Page>
  );
}
