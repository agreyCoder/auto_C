import React, { useState, useEffect } from "react";
import { Switch, View, Text, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import {
  Page,
  SectionRow,
  Card,
  Heading,
  Body,
  Badge,
  Button,
  Notice,
  Busy,
  styles,
  C,
} from "../../components/ui";
import { useSession } from "../../lib/session";
import { useList } from "../../lib/useList";
import { Job, Offer } from "../../lib/models";
import { rpc } from "../../lib/supabase";
import { useSummary } from "../../lib/useSummary";
import { money } from "../../lib/money";
export default function HomeScreen() {
  const { session, profile, worker, online, reload, error, t } = useSession();
  const jobs = useList<Job>("job_assignments", { worker_id: session?.user.id });
  const offers = useList<Offer>("job_offers", {
    worker_id: session?.user.id,
    status: "offered",
  });
  const finance = useSummary();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const active = jobs.data.filter(
    (j) => !["closed", "cancelled", "expired", "disputed"].includes(j.status),
  );
  async function toggle(v: boolean) {
    setBusy(true);
    try {
      await rpc("set_worker_availability", { p_online: v });
      await reload();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page
      title={t("home")}
      variant="home"
      headerAction={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("notifications")}
          onPress={() => router.push("/notifications")}
        >
          <Ionicons name="notifications-outline" size={24} color={C.primary} />
        </Pressable>
      }
      onRefresh={() => {
        void reload();
        void offers.refresh();
        void jobs.refresh();
        void finance.refresh();
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingVertical: 8,
          gap: 14,
        }}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 18, fontWeight: "600", color: C.ink }}>
            {new Date().getHours() < 12
              ? "Good morning,"
              : new Date().getHours() < 18
                ? "Good afternoon,"
                : "Good evening,"}
          </Text>
          <Text
            style={{
              fontSize: 34,
              fontWeight: "800",
              color: C.ink,
              marginVertical: 4,
            }}
          >
            {profile?.full_name.split(" ")[0] || "Welcome"}{" "}
            <Ionicons name="hand-right-outline" size={26} color="#D6A148" />
          </Text>
          <Body>Stay safe. Help keep Tanzania moving.</Body>
        </View>
        <View
          style={{
            width: 100,
            height: 120,
            borderRadius: 50,
            backgroundColor: "#F2EBE9",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons name="construct" size={65} color={C.primary} />
        </View>
      </View>
      <Notice
        message={
          message || error || jobs.error || offers.error || finance.error
        }
      />
      {worker?.verification_status !== "approved" ? (
        <Card>
          <Badge status={worker?.verification_status || "under_review"} />
          <Body>{t("approvalBody")}</Body>
          <Button
            title={t("approval")}
            onPress={() => router.push("/approval")}
          />
        </Card>
      ) : (
        <Card>
          <View
            style={[
              styles.row,
              { alignItems: "center", justifyContent: "space-between" },
            ]}
          >
            <View>
              <Body>You are currently</Body>
              <Text style={{ fontSize: 27, fontWeight: "800", color: C.ink }}>
                <Ionicons
                  name="ellipse"
                  size={15}
                  color={online ? "#00A850" : "#B8B3B2"}
                />
                {online ? t("online") : t("offline")}
              </Text>
            </View>
            <Switch
              thumbColor="white"
              accessibilityLabel={t("availability")}
              value={online}
              onValueChange={toggle}
              disabled={busy}
              trackColor={{ true: C.primary, false: "#D5CCCC" }}
            />
          </View>
        </Card>
      )}
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Card>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <Ionicons name="clipboard" size={23} color={C.primary} />
              <Body>{t("todayJobs")}</Body>
            </View>
            <Text style={styles.stat}>{finance.data?.today_jobs ?? "—"}</Text>
          </Card>
        </View>
        <View style={{ flex: 1 }}>
          <Card>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <Ionicons name="wallet" size={23} color={C.primary} />
              <Body>{t("todayEarnings")}</Body>
            </View>
            <Text style={[styles.stat, { fontSize: 20 }]}>
              {finance.data ? money(Number(finance.data.today_earned)) : "—"}
            </Text>
          </Card>
        </View>
      </View>
      {active.map((j) => (
        <Card key={j.id}>
          <Badge status={j.status} />
          <Heading>{j.title}</Heading>
          <Body>{j.location_text}</Body>
          <Button
            title={t("activeJob")}
            onPress={() =>
              router.push({ pathname: "/job/[id]", params: { id: j.id } })
            }
          />
        </Card>
      ))}
      <Heading>{t("offers")}</Heading>
      {offers.loading ? (
        <Busy />
      ) : offers.data.filter((o) => new Date(o.deadline).getTime() > now)
          .length ? (
        offers.data
          .filter((o) => new Date(o.deadline).getTime() > now)
          .map((o) => (
            <Card key={o.id} tint>
              <SectionRow
                icon="notifications"
                title="Incoming Request"
                detail={`${o.title} • ${o.approx_location}`}
                onPress={() =>
                  router.push({ pathname: "/offer/[id]", params: { id: o.id } })
                }
              />
              <Text
                style={{ fontSize: 15, fontWeight: "700", color: C.primary }}
              >
                {money(o.proposed_minor)}
              </Text>
              <Body>
                {o.vehicle_summary} • {t("deadline")}{" "}
                {new Date(o.deadline).toLocaleTimeString()}
              </Body>
            </Card>
          ))
      ) : (
        <Body>{t("noOffers")}</Body>
      )}
      <Button
        title={t("notifications")}
        secondary
        onPress={() => router.push("/notifications")}
      />
    </Page>
  );
}
