import React from "react";
import { View, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, Redirect } from "expo-router";
import {
  Page,
  Card,
  Heading,
  Body,
  Badge,
  Button,
  Notice,
  C,
} from "../../components/ui";
import { useSession } from "../../lib/session";
export default function ApprovalScreen() {
  const { session, worker, reload, error, t } = useSession();
  if (!session) return <Redirect href="/auth" />;
  return (
    <Page title={t("approval")} onRefresh={reload}>
      <View style={{ alignItems: "center", paddingVertical: 20, gap: 18 }}>
        <View
          style={{
            width: 130,
            height: 130,
            borderRadius: 65,
            backgroundColor: "#F8EBE9",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons
            name={
              worker?.verification_status === "approved"
                ? "checkmark-done-circle-outline"
                : "document-text-outline"
            }
            size={75}
            color={C.primary}
          />
        </View>
        <Text style={{ fontSize: 28, fontWeight: "800", color: C.primary }}>
          {worker?.verification_status === "approved"
            ? "You’re approved"
            : worker?.verification_status === "rejected"
              ? "Updates required"
              : "Under Review"}
        </Text>
        <Body>{t("approvalBody")}</Body>
      </View>
      <Card>
        {[
          "Documents submitted",
          "Account under review",
          "Verification approved",
          "Ready to receive jobs",
        ].map((step, i) => (
          <View
            key={step}
            style={{
              flexDirection: "row",
              gap: 15,
              alignItems: "center",
              paddingVertical: 10,
            }}
          >
            <View
              style={{
                width: 30,
                height: 30,
                borderRadius: 15,
                backgroundColor:
                  i < 2 || worker?.verification_status === "approved"
                    ? C.primary
                    : "#EDE8E7",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text
                style={{
                  color:
                    i < 2 || worker?.verification_status === "approved"
                      ? "white"
                      : C.muted,
                  fontWeight: "700",
                }}
              >
                {i + 1}
              </Text>
            </View>
            <Text style={{ color: C.ink, fontWeight: "600" }}>{step}</Text>
          </View>
        ))}
      </Card>
      <Card>
        <Badge status={worker?.verification_status || "under_review"} />
        <Heading>{t("approvalBody")}</Heading>
        {worker?.rejection_reason && (
          <Notice message={worker.rejection_reason} />
        )}
        <Body>
          {worker?.city} · {worker?.service_area}
        </Body>
        <Button
          title={
            worker?.verification_status === "approved"
              ? t("home")
              : t("resubmit")
          }
          onPress={() =>
            router.replace(
              worker?.verification_status === "approved"
                ? "/(tabs)/home"
                : "/register",
            )
          }
        />
        <Button
          secondary
          title={t("documents")}
          onPress={() => router.push("/documents")}
        />
      </Card>
      <Notice message={error} />
      <Button title={t("refresh")} secondary onPress={() => reload()} />
    </Page>
  );
}
