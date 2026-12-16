import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Text, View } from "react-native";
import {
  Badge,
  Body,
  Button,
  Card,
  Heading,
  Hero,
  Notice,
  Page,
  styles,
} from "../components/ui";
import { useAction } from "../lib/actions";
import { Summary } from "../lib/models";
import { money } from "../lib/money";
import { useSession } from "../lib/session";
import { rpc, supabase } from "../lib/supabase";
export default function Dashboard() {
  const s = useSession(),
    a = useAction();
  const { run } = a;
  const [stats, setStats] = useState<Summary | null>(null);
  const { business, can } = s;
  const reload = useCallback(async () => {
    if (business && can("view"))
      try {
        setStats(await rpc("provider_summary", { p_business: business.id }));
      } catch (e) {
        run(async () => {
          throw e;
        });
      }
  }, [business, can, run]);
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  useEffect(() => {
    let c = supabase.channel("provider-dashboard-" + business?.id);
    for (const table of [
      "bookings",
      "products",
      "messages",
      "business_earnings",
      "business_payouts",
    ])
      c = c.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        () => {
          void reload();
        },
      );
    c.subscribe();
    return () => {
      void supabase.removeChannel(c);
    };
  }, [business?.id, reload]);
  const menu: [string, string, string][] = [
    ["Services", "/services", "services"],
    ["Orders", "/orders", "orders"],
    ["Quotations", "/quotes", "quotes"],
    ["Messages", "/messages", "messages"],
    ["Staff", "/staff", "staff"],
    ["Analytics & earnings", "/analytics", "finance"],
    ["Marketplace listings", "/listings", "products"],
    ["Field dispatch", "/dispatch", "dispatch"],
  ];
  return (
    <Page
      title="Dashboard"
      subtitle={s.business?.name}
      onRefresh={() => {
        void s.reload();
        void reload();
      }}
    >
      <Hero
        title="Your business, connected"
        subtitle="Manage the work that keeps drivers moving."
      />
      <Badge status={s.business?.verification_status || "pending"} />
      <Notice message={s.error || a.message} />
      {!s.can("view") ? (
        <Card>
          <Body>
            Your administrator must approve this business before marketplace
            operations are available.
          </Body>
          <Button
            title="Verification & documents"
            onPress={() => router.push("/verification")}
          />
        </Card>
      ) : (
        <>
          <View style={styles.row}>
            {[
              ["Bookings", stats?.bookings],
              ["Completed", stats?.completed_bookings],
              ["Products", stats?.products],
              ["Rating", stats?.rating ?? "—"],
            ].map(([label, value]) => (
              <Card key={label}>
                <Text style={styles.stat}>{value ?? "—"}</Text>
                <Body>{label}</Body>
              </Card>
            ))}
          </View>
          <Card tint>
            <Heading>Net earnings this month</Heading>
            <Text style={styles.stat}>
              {stats?.net == null ? "—" : money(Number(stats.net))}
            </Text>
            <Body>Verified payments after platform fees.</Body>
          </Card>
          {menu
            .filter((m) => s.can(m[2]))
            .map((m) => (
              <Button
                key={m[1]}
                title={m[0]}
                secondary
                onPress={() => router.push(m[1] as never)}
              />
            ))}
        </>
      )}
      <Button
        title="Notifications"
        secondary
        onPress={() => router.push("/notifications")}
      />
    </Page>
  );
}
