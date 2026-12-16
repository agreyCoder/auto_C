import React, { useState } from "react";
import { router, Redirect } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import * as Linking from "expo-linking";
import { randomUUID } from "expo-crypto";
import {
  Page,
  Card,
  Button,
  Notice,
  Busy,
  SectionRow,
} from "../../components/ui";
import { useSession } from "../../lib/session";
import { useList } from "../../lib/useList";
import { requiredDocuments,defaultFieldRoles,FieldRoleDefinition } from "../../lib/roles";
import { Document } from "../../lib/models";
import { rpc, upload, signed } from "../../lib/supabase";
export default function DocumentsScreen() {
  const { session, roles, reload, t } = useSession();
  const docs = useList<Document>("worker_documents", {
    worker_id: session?.user.id,
  });
  const catalog=useList<FieldRoleDefinition>("field_role_catalog",{},"role");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  if (!session) return <Redirect href="/auth" />;
  const required=requiredDocuments(roles.map(r=>r.role),catalog.data.length?catalog.data:defaultFieldRoles);
  async function pick(kind: string) {
    setBusy(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["application/pdf", "image/jpeg", "image/png"],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const file = result.assets[0];
      const path =
        session!.user.id +
        "/" +
        randomUUID() +
        "/" +
        file.name.replace(/[^a-zA-Z0-9.]/g, "_");
      await upload(
        "worker-documents",
        path,
        file.uri,
        file.mimeType || "application/pdf",
      );
      await rpc("add_worker_document", { p_kind: kind, p_path: path });
      await docs.refresh();
      setMessage(t("saved"));
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page
      title={t("documents")}
      subtitle={t("documentsRequired")}
      onRefresh={docs.refresh}
    >
      <Notice message={message || docs.error || catalog.error} />
      {docs.loading && <Busy />}
      {required.map((kind) => (
        <Card key={kind}>
          <SectionRow
            icon={
              kind === "identity"
                ? "card-outline"
                : kind === "vehicle"
                  ? "car-outline"
                  : "document-text-outline"
            }
            title={t(kind as Parameters<typeof t>[0])}
            detail={`${docs.data.filter((d) => d.kind === kind).length} uploaded`}
          />

          <Button
            title={t("upload")}
            icon="cloud-upload-outline"
            disabled={busy}
            onPress={() => pick(kind)}
          />
          {docs.data
            .filter((d) => d.kind === kind)
            .map((d) => (
              <Button
                key={d.id}
                secondary
                title={new Date(d.created_at).toLocaleDateString()}
                onPress={() => {
                  void signed("worker-documents", d.object_path)
                    .then((url) => Linking.openURL(url))
                    .catch((e) => setMessage(e.message));
                }}
              />
            ))}
        </Card>
      ))}
      <Button
        title={t("submitReview")}
        disabled={busy || required.some(kind=>!docs.data.some(d=>d.kind===kind))}
        onPress={() => {
          setBusy(true);
          void rpc("submit_worker_review")
            .then(reload)
            .then(() => router.replace("/approval"))
            .catch((e) => setMessage(e.message))
            .finally(() => setBusy(false));
        }}
      />
    </Page>
  );
}
