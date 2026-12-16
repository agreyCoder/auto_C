import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useState } from "react";
import { Platform, Text, View } from "react-native";
import { Redirect } from "expo-router";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { useStateStore } from "../lib/state";
import { useData } from "../lib/useData";
import { useAction } from "../lib/customer";
import { db, rpc } from "../lib/backend";
import { d, Screen, Primary, Chips } from "../components/design";
import { Notice, Busy } from "../components/ui";
export default function Settings() {
  const { session, ready, language, setLanguage } = useStateStore();
  const settings = useData(
    "ac_customer_settings",
    {
      user_id: session?.user.id,
    },
    "updated_at",
  );
  const { busy, notice, run } = useAction();
  const [push, setPush] = useState(false);
  if (!ready) return <Busy />;
  if (!session) return <Redirect href="/" />;
  return (
    <Screen title="Settings">
      <Notice text={notice || settings.error} />
      <View style={d.card}>
        <Text style={d.bold}>Language / Lugha</Text>
        <Chips
          items={["English", "Kiswahili"]}
          value={language === "sw" ? "Kiswahili" : "English"}
          onChange={(v) => setLanguage(v === "Kiswahili" ? "sw" : "en")}
        />
        <Text style={d.small}>
          Language changes are saved locally immediately and can be synced to
          your account.
        </Text>
        <Primary
          title="Save"
          disabled={busy}
          onPress={() =>
            run(() =>
              rpc("ac_customer_settings_save", {
                p_language: language,
                p_push: push || settings.data[0]?.push_enabled === true,
              }),
            )
          }
        />
      </View>
      <View style={d.card}>
        <Text style={d.bold}>Push Notifications</Text>
        <Text style={d.small}>
          {push || settings.data[0]?.push_enabled
            ? "Enabled on account"
            : "Disabled"}
          . Push notifications are available in the Android and iOS apps with
          device permissions enabled.
        </Text>
        <Primary
          title="Enable push notifications"
          disabled={busy || Platform.OS === "web"}
          onPress={() =>
            run(async () => {
              if (Platform.OS === "web")
                throw Error(
                  "Use the Android or iOS app for push notifications.",
                );
              if (Platform.OS === "android")
                await Notifications.setNotificationChannelAsync("default", {
                  name: "AutoCare",
                  importance: Notifications.AndroidImportance.HIGH,
                });
              const permission = await Notifications.requestPermissionsAsync();
              if (permission.status !== "granted")
                throw Error("Notification permission was not granted.");
              const projectId =
                Constants.easConfig?.projectId ??
                Constants.expoConfig?.extra?.eas?.projectId;
              if (!projectId)
                throw Error(
                  "Push notifications are unavailable on this build. Try an updated app.",
                );
              const token = await Notifications.getExpoPushTokenAsync({
                projectId,
              });
              const { error } = await db
                .from("ac_customer_push_tokens")
                .upsert({
                  user_id: session.user.id,
                  token: token.data,
                  platform: Platform.OS,
                });
              if (error) throw error;
              await AsyncStorage.setItem(
                "ac-push-token:" + session.user.id,
                token.data,
              );
              await rpc("ac_customer_settings_save", {
                p_language: language,
                p_push: true,
              });
              setPush(true);
              await settings.reload();
            }, "Push enabled. Delivery requires the server push adapter.")
          }
        />
        <Primary
          title="Disable push notifications"
          disabled={busy}
          onPress={() =>
            run(async () => {
              await rpc("ac_customer_settings_save", {
                p_language: language,
                p_push: false,
              });
              const { error } = await db
                .from("ac_customer_push_tokens")
                .delete()
                .eq("user_id", session.user.id);
              if (error) throw error;
              setPush(false);
              await settings.reload();
            })
          }
        />
      </View>
      <Primary
        title="Check maintenance reminders"
        onPress={() =>
          run(
            () => rpc("ac_customer_reminders", {}),
            "Maintenance reminders checked. Open Notifications to view due items.",
          )
        }
      />
    </Screen>
  );
}
