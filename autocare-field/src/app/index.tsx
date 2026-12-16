import React, { useEffect, useState } from "react";
import { View, Text, ImageBackground, Pressable } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Redirect, router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { Page, Brand, Button, C, Heading, Body } from "../components/ui";
import { useSession } from "../lib/session";
export default function Welcome() {
  const { session, ready, t } = useSession();
  const [seen, setSeen] = useState<boolean | null>(null);
  const [splash, setSplash] = useState(true);
  useEffect(() => {
    void AsyncStorage.getItem("onboarding").then((s) => setSeen(s === "yes"));
    const timer = setTimeout(() => setSplash(false), 1600);
    return () => clearTimeout(timer);
  }, []);
  const next = () => {
    void AsyncStorage.setItem("onboarding", "yes");
    router.replace("/auth");
  };
  if (splash || !ready || seen === null)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: "#EDF1F5" }}>
        <View
          style={{ flex: 1, maxWidth: 480, width: "100%", alignSelf: "center" }}
        >
          <View
            style={{ alignItems: "center", paddingTop: 65, paddingBottom: 25 }}
          >
            <Brand centered />
            <Text style={{ fontSize: 18, marginTop: 12, color: C.ink }}>
              Help is on the way
            </Text>
          </View>
          <ImageBackground
            source={require("../../assets/design/rescue-scene.png")}
            style={{ flex: 1, justifyContent: "flex-end" }}
            resizeMode="cover"
          >
            <View
              style={{ backgroundColor: "rgba(32,20,20,.65)", padding: 25 }}
            >
              <Text
                style={{
                  color: "white",
                  textAlign: "center",
                  lineHeight: 23,
                  fontSize: 15,
                }}
              >
                Tanzania’s trusted network of roadside rescue drivers and
                automotive technicians.
              </Text>
            </View>
          </ImageBackground>
        </View>
      </SafeAreaView>
    );
  if (session) return <Redirect href="/(tabs)/home" />;
  if (seen) return <Redirect href="/auth" />;
  return (
    <Page title="" variant="auth">
      <Pressable
        accessibilityRole="button"
        onPress={next}
        style={{ alignSelf: "flex-end" }}
      >
        <Text style={{ color: C.primary }}>Skip</Text>
      </Pressable>
      <Text
        style={{
          fontSize: 34,
          fontWeight: "800",
          lineHeight: 36,
          color: C.primary,
        }}
      >
        Jobs that{"\n"}move with you
      </Text>
      <Text style={{ fontSize: 18, color: C.muted, lineHeight: 25 }}>
        Get jobs, earn more and keep Tanzania moving.
      </Text>
      <View style={{ gap: 18, paddingTop: 10 }}>
        {(
          [
            {
              icon: "location",
              title: "Navigation",
              body: "Find and reach customers with guided navigation.",
            },
            {
              icon: "briefcase",
              title: "Flexible Jobs",
              body: "Choose jobs that fit your schedule.",
            },
            {
              icon: "trending-up",
              title: "Fast Earnings",
              body: "Track your earnings and verified payouts.",
            },
          ] as const
        ).map((x) => (
          <View
            key={x.title}
            style={{
              flexDirection: "row",
              alignItems: "center",
              backgroundColor: "#FAF5F3",
              borderRadius: 12,
              padding: 20,
              gap: 20,
            }}
          >
            <Ionicons name={x.icon} size={40} color={C.primary} />
            <View style={{ flex: 1, gap: 4 }}>
              <Heading>{x.title}</Heading>
              <Body>{x.body}</Body>
            </View>
          </View>
        ))}
      </View>
      <View style={{ flex: 1, minHeight: 16 }} />
      <View
        style={{
          flexDirection: "row",
          justifyContent: "center",
          gap: 9,
          padding: 12,
        }}
      >
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={{
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: i === 0 ? C.primary : "#DADADA",
            }}
          />
        ))}
      </View>
      <Button title={t("getStarted")} icon="arrow-forward" onPress={next} />
    </Page>
  );
}
