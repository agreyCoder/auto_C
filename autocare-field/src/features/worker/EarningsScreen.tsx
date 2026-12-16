import React, { useState } from "react";
import { View, Text } from "react-native";
import {
  Page,
  Card,
  Heading,
  Body,
  Button,
  Badge,
  Notice,
  Busy,
  styles,
  Segments,
  SectionRow,
  C,
} from "../../components/ui";
import { useSession } from "../../lib/session";
import { useList } from "../../lib/useList";
import { Earning, Payout } from "../../lib/models";
import { useSummary } from "../../lib/useSummary";
import { money } from "../../lib/money";
export default function EarningsScreen() {
  const { session, t } = useSession();
  const earnings = useList<Earning>("worker_earnings", {
    worker_id: session?.user.id,
  });
  const payouts = useList<Payout>("payouts", { worker_id: session?.user.id });
  const [period, setPeriod] = useState<"today" | "week" | "month">("month");
  const summary = useSummary(period);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  if (period === "week") start.setDate(start.getDate() - 6);
  if (period === "month") start.setDate(1);
  const filtered = earnings.data.filter((e) => new Date(e.created_at) >= start);
  return (
    <Page
      title={t("earnings")}
      variant="brand"
      onRefresh={() => {
        void earnings.refresh();
        void payouts.refresh();
        void summary.refresh();
      }}
    >
      <Notice message={earnings.error || payouts.error || summary.error} />
      <Segments
        values={["today", "week", "month"] as const}
        value={period}
        onChange={setPeriod}
        label={(p) => t(p)}
      />
      <View
        style={{
          backgroundColor: "#EDF4FF",
          padding: 16,
          borderRadius: 10,
          gap: 6,
        }}
      >
        <Body>Total Earnings ({t(period)})</Body>
        <Text style={{ fontSize: 30, fontWeight: "800", color: C.ink }}>
          {summary.data ? money(Number(summary.data.period_earned)) : "—"}
        </Text>
      </View>
      <View
        style={{
          flexDirection: "row",
          height: 140,
          gap: 10,
          alignItems: "flex-end",
          paddingTop: 15,
        }}
      >
        {Array.from({ length: 7 }, (_, i) => {
          const day = new Date();
          day.setHours(0, 0, 0, 0);
          day.setDate(day.getDate() - 6 + i);
          const val = earnings.data
            .filter(
              (e) =>
                new Date(e.created_at).toDateString() === day.toDateString(),
            )
            .reduce((n, e) => n + Number(e.earned_minor), 0);
          const max = Math.max(
            1,
            ...Array.from({ length: 7 }, (_, j) => {
              const d = new Date();
              d.setDate(d.getDate() - 6 + j);
              return earnings.data
                .filter(
                  (e) =>
                    new Date(e.created_at).toDateString() === d.toDateString(),
                )
                .reduce((n, e) => n + Number(e.earned_minor), 0);
            }),
          );
          return (
            <View key={i} style={{ flex: 1, alignItems: "center", gap: 5 }}>
              <View
                accessibilityLabel={`${day.toLocaleDateString()}: ${money(val)}`}
                style={{
                  width: "100%",
                  height: Math.max(2, (val / max) * 100),
                  backgroundColor: C.primary,
                  borderTopLeftRadius: 3,
                  borderTopRightRadius: 3,
                }}
              />
              <Text style={{ fontSize: 10, color: C.muted }}>
                {day.toLocaleDateString("en", { weekday: "short" })}
              </Text>
            </View>
          );
        })}
      </View>
      <Body>Last 7 days • loaded earnings</Body>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Card>
            <Body>Completed Jobs</Body>
            <Heading>{summary.data?.period_jobs ?? "—"}</Heading>
          </Card>
        </View>
        <View style={{ flex: 1 }}>
          <Card>
            <Body>{t("pendingPayouts")}</Body>
            <Heading>
              {summary.data ? money(Number(summary.data.pending_payouts)) : "—"}
            </Heading>
          </Card>
        </View>
      </View>
      <Heading>{t("payoutHistory")}</Heading>
      {payouts.data.map((p) => (
        <SectionRow
          key={p.id}
          icon="business-outline"
          title={money(p.amount_minor)}
          detail={`${new Date(p.created_at).toLocaleDateString()} • ${p.reference || ""}`}
          trailing={<Badge status={p.status} />}
        />
      ))}
      {payouts.more && (
        <Button
          title={t("loadMore")}
          secondary
          onPress={() => payouts.loadMore()}
        />
      )}
      <Heading>{t("earnings")}</Heading>
      {earnings.loading ? (
        <Busy />
      ) : (
        filtered.map((e) => (
          <Card key={e.id}>
            <Body>
              {new Date(e.created_at).toLocaleDateString()} ·{" "}
              {e.job_id.slice(0, 8)}
            </Body>
            <Body>
              {t("gross")}: {money(e.gross_minor)}
            </Body>
            <Heading>
              {t("net")}: {money(e.earned_minor)}
            </Heading>
          </Card>
        ))
      )}
      {earnings.more && (
        <Button
          title={t("loadMore")}
          secondary
          onPress={() => earnings.loadMore()}
        />
      )}
      <Body>{t("development")}</Body>
    </Page>
  );
}
