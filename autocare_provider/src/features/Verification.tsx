import * as Crypto from "expo-crypto";
import * as DocumentPicker from "expo-document-picker";
import { Linking } from "react-native";
import {
  Badge,
  Body,
  Button,
  Card,
  Heading,
  Notice,
  Page,
} from "../components/ui";
import { useAction } from "../lib/actions";
import { useSession } from "../lib/session";
import { rpc, signed, upload } from "../lib/supabase";
import { useList } from "../lib/useList";
export default function Verification() {
  const s = useSession(),
    a = useAction(),
    { run } = a,
    b = s.business!;
  const docs = useList<{ id: string; kind: string; object_path: string }>(
    "verification_documents",
    { business_id: b.id },
  );
  const review = useList<{ status: string; reason: string }>(
    "verification_submissions",
    { business_id: b.id },
  );
  return (
    <Page
      title="Business verification"
      onRefresh={() => {
        void docs.refresh();
        void review.refresh();
        void s.reload();
      }}
    >
      <Badge status={review.data[0]?.status || "draft"} />
      <Notice message={a.message || docs.error || review.error} />
      <Body>
        {review.data[0]?.reason ||
          "Upload identity, business license and address proof. Documents remain private."}
      </Body>
      {["identity", "license", "address"].map((kind) => (
        <Card key={kind}>
          <Heading>{kind}</Heading>
          {docs.data
            .filter((d) => d.kind === kind)
            .map((d) => (
              <Button
                key={d.id}
                title="View uploaded document"
                secondary
                onPress={() =>
                  run(async () => {
                    await Linking.openURL(
                      await signed("provider-verification", d.object_path),
                    );
                  }, "")
                }
              />
            ))}
          <Button
            title={"Upload " + kind}
            disabled={a.busy || s.role !== "owner"}
            onPress={() =>
              run(async () => {
                const result = await DocumentPicker.getDocumentAsync({
                  type: ["application/pdf", "image/jpeg", "image/png"],
                  copyToCacheDirectory: true,
                });
                if (result.canceled) return;
                const file = result.assets[0];
                const path =
                  b.id +
                  "/" +
                  Crypto.randomUUID() +
                  "." +
                  (file.mimeType === "application/pdf" ? "pdf" : "jpg");
                await upload(
                  "provider-verification",
                  path,
                  file.uri,
                  file.mimeType || "application/pdf",
                );
                await rpc("provider_add_document", {
                  p_business: b.id,
                  p_kind: kind,
                  p_path: path,
                });
                await docs.refresh();
              })
            }
          />
        </Card>
      ))}
      <Button
        title="Submit for review"
        disabled={
          a.busy || s.role !== "owner" || b.verification_status === "approved"
        }
        onPress={() =>
          run(async () => {
            await rpc("provider_submit", { p_business: b.id });
            await s.reload();
            await review.refresh();
          }, "Submitted for administrator review")
        }
      />
    </Page>
  );
}
