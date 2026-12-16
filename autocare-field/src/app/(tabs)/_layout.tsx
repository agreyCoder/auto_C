import React from "react";
import { Tabs, Redirect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSession } from "../../lib/session";
import { C, Busy } from "../../components/ui";
export default function Layout() {
  const { session, ready, workerLoaded, worker, error, t } = useSession();
  if (!ready) return <Busy />;
  if (!session) return <Redirect href="/auth" />;
  if (!workerLoaded) return <Busy />;
  if (!worker && !error) return <Redirect href="/register" />;
  const tabs = [
    ["home", "home-outline"],
    ["history", "briefcase-outline"],
    ["earnings", "wallet-outline"],
    ["profile", "person-outline"],
  ] as const;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        headerStyle: { backgroundColor: C.bg },
        headerShadowVisible: false,
        headerTintColor: C.primary,
        tabBarActiveTintColor: "white",
        tabBarInactiveTintColor: "#DAB8B8",
        tabBarStyle: {
          height: 72,
          paddingBottom: 12,
          paddingTop: 8,
          backgroundColor: C.primary,
        },
      }}
    >
      {tabs.map(([name, icon]) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title: t(name),
            tabBarIcon: ({ color, size }) => (
              <Ionicons name={icon} color={color} size={size} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
