import React from "react";
import {useT} from "../lib/i18n";
import { Stack, router, usePathname } from "expo-router";
import { View, Text, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { State, useStateStore } from "../lib/state";
import { Icon, IconName, Tap, theme } from "../components/design";
const tabs: {
  label: string;
  href: "/home" | "/vehicles" | "/activity" | "/messages" | "/profile";
  icon: IconName;
}[] = [
  { label: "Home", href: "/home", icon: "home-outline" },
  { label: "My Vehicles", href: "/vehicles", icon: "car-outline" },
  { label: "Bookings", href: "/activity", icon: "calendar-outline" },
  { label: "Messages", href: "/messages", icon: "chatbubble-outline" },
  { label: "Profile", href: "/profile", icon: "person-outline" },
];
function Navigation() {
  const path = usePathname();
  const t=useT();
  const { session } = useStateStore();
  const inset = useSafeAreaInsets();
  if (
    !session ||
    path === "/" ||
    ["/services", "/emergency", "/cart", "/vehicle-edit"].includes(path)
  )
    return null;
  return (
    <View style={[styles.nav, { paddingBottom: Math.max(inset.bottom, 8) }]}>
      {tabs.map((item) => {
        const selected = path === item.href;
        return (
          <Tap
            key={item.href}
            label={t(item.label)}
            onPress={() => router.push(item.href)}
            style={styles.tab}
          >
            <Icon
              name={item.icon}
              size={23}
              color={selected ? theme.orange : "#858585"}
            />
            <Text
              style={{
                fontSize: 10,
                color: selected ? theme.orange : "#737373",
              }}
            >
              {t(item.label)}
            </Text>
            {selected && <View style={styles.mark} />}
          </Tap>
        );
      })}
    </View>
  );
}
export default function Layout() {
  return (
    <State>
      <View style={styles.app}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: "white" },
          }}
        />
        <Navigation />
      </View>
    </State>
  );
}
const styles = StyleSheet.create({
  app: {
    flex: 1,
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    backgroundColor: "white",
  },
  nav: {
    flexDirection: "row",
    backgroundColor: "white",
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: "#EEE",
  },
  tab: { flex: 1, alignItems: "center", gap: 5, minHeight: 45 },
  mark: {
    height: 2,
    width: 26,
    backgroundColor: theme.orange,
    borderRadius: 2,
    marginTop: 3,
  },
});
