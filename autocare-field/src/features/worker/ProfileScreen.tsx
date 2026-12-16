import { View, Text, Switch } from "react-native";
import React, { useState } from "react";
import { router } from "expo-router";
import * as Linking from "expo-linking";
import {
  Page,
  Card,
  Heading,
  C,
  SectionRow,
  Body,
  Field,
  Badge,
  Button,
  Notice,
} from "../../components/ui";
import { useList } from "../../lib/useList";
import { useSession } from "../../lib/session";
import { supabase, rpc } from "../../lib/supabase";
export default function ProfileScreen() {
  const { session, profile, worker, roles, online, lang, setLang, reload, t } =
    useSession();
  const vehicles = useList<{
    id: string;
    registration: string;
    description: string;
  }>("worker_vehicles", { worker_id: session?.user.id });
  const settings = useList<{ notifications_enabled: boolean }>(
    "worker_settings",
    { worker_id: session?.user.id },
    "",
  );
  const [name, setName] = useState<string | undefined>();
  const [phone, setPhone] = useState<string | undefined>();
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState(false);
  const [guide, setGuide] = useState(false);
  const [vehicleOpen, setVehicleOpen] = useState(false);
  async function save() {
    try {
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: name ?? profile?.full_name,
          phone: phone ?? profile?.phone,
        })
        .eq("id", session!.user.id);
      if (error) throw error;
      await reload();
      setMessage(t("saved"));
    } catch (e) {
      setMessage((e as Error).message);
    }
  }
  return (
    <Page title={t("profile")} variant="brand">
      <View style={{ alignItems: "center", gap: 9, paddingVertical: 12 }}>
        <View
          style={{
            width: 90,
            height: 90,
            borderRadius: 45,
            backgroundColor: "#F4E8E5",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ fontSize: 34, fontWeight: "800", color: C.primary }}>
            {profile?.full_name
              ?.split(" ")
              .map((n) => n[0])
              .slice(0, 2)
              .join("") || "AC"}
          </Text>
        </View>
        <Text style={{ fontSize: 25, fontWeight: "800", color: C.ink }}>
          {profile?.full_name}
        </Text>
        <Badge status={worker?.verification_status || "under_review"} />
        <Body>{roles.map((r) => r.role).join(" • ")}</Body>
        <Body>
          {worker?.city} • {worker?.service_area}
        </Body>
      </View>
      <Notice message={message || settings.error || vehicles.error} />
      <Card>
        <SectionRow
          icon="person-outline"
          title="Personal Information"
          onPress={() => setEditing(!editing)}
        />
        {editing && (
          <>
            <Field
              label={t("name")}
              value={name ?? profile?.full_name ?? ""}
              onChange={setName}
            />
            <Field
              label={t("phone")}
              value={phone ?? profile?.phone ?? ""}
              onChange={setPhone}
            />
            <Button title={t("save")} onPress={save} />
          </>
        )}
        <SectionRow
          icon="car-sport-outline"
          title="Vehicle Information"
          detail={vehicles.data[0]?.registration}
          onPress={() => setVehicleOpen(!vehicleOpen)}
        />
        {vehicleOpen && (
          <>
            {vehicles.data.length ? (
              vehicles.data.map((v) => (
                <View key={v.id}>
                  <Heading>{v.registration}</Heading>
                  <Body>{v.description}</Body>
                </View>
              ))
            ) : (
              <Body>No registered vehicle.</Body>
            )}
            <Button
              secondary
              title={t("register")}
              onPress={() => router.push("/register")}
            />
          </>
        )}
        <SectionRow
          icon="toggle-outline"
          title={t("availability")}
          detail={online ? t("online") : t("offline")}
          trailing={
            <Switch
              thumbColor="white"
              accessibilityLabel={t("availability")}
              value={online}
              disabled={worker?.verification_status !== "approved"}
              trackColor={{ true: C.primary, false: "#DDD" }}
              onValueChange={(v) => {
                void rpc("set_worker_availability", { p_online: v })
                  .then(reload)
                  .catch((e) => setMessage(e.message));
              }}
            />
          }
        />
        <SectionRow
          icon="language-outline"
          title={t("language")}
          detail={lang === "en" ? "English" : "Kiswahili"}
          onPress={() => setLang(lang === "en" ? "sw" : "en")}
        />
        <SectionRow
          icon="notifications-outline"
          title={t("notifications")}
          onPress={() => router.push("/notifications")}
          trailing={
            <Switch
              thumbColor="white"
              accessibilityLabel="Enable notifications"
              value={settings.data[0]?.notifications_enabled !== false}
              trackColor={{ true: C.primary, false: "#DDD" }}
              onValueChange={(v) => {
                void rpc("set_worker_notifications", { p_enabled: v })
                  .then(settings.refresh)
                  .catch((e) => setMessage(e.message));
              }}
            />
          }
        />
      </Card>
      <Card>
        <SectionRow
          icon="shield-checkmark-outline"
          title={t("approval")}
          onPress={() => router.push("/approval")}
        />
        <SectionRow
          icon="lock-closed-outline"
          title={t("changePassword")}
          onPress={() => router.push("/reset")}
        />
        <SectionRow
          icon="help-circle-outline"
          title={t("support")}
          onPress={() => {
            const email = process.env.EXPO_PUBLIC_SUPPORT_EMAIL;
            if (!email || email === "YOUR_SUPPORT_EMAIL") {
              setMessage(
                "Support is currently unavailable. Please try again later.",
              );
              return;
            }
            void Linking.openURL("mailto:" + email).catch((e) =>
              setMessage(e.message),
            );
          }}
        />
        <SectionRow
          icon="book-outline"
          title="App Guide"
          onPress={() => setGuide(!guide)}
        />
        {guide && (
          <Body>
            Complete verification, go online and accept an incoming request.
            Navigate to the customer, check in and record your work. Request
            approval for extra charges before completing the job. Earnings
            appear after payment is verified.
          </Body>
        )}
      </Card>
      <Button
        secondary
        icon="log-out-outline"
        title={t("signOut")}
        onPress={() => {
          void supabase.auth.signOut().then(() => router.replace("/auth"));
        }}
      />
    </Page>
  );
}
