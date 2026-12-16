import React from "react";
import { Text, View } from "react-native";
import { Redirect, useLocalSearchParams } from "expo-router";
import { useStateStore } from "../lib/state";
import { useData } from "../lib/useData";
import { d, Empty, Screen, Section, Primary } from "../components/design";
import { Busy, Notice } from "../components/ui";
import { useRpc } from "../lib/customer";
import { sh } from "../screens/CustomerDesign";
export default function Expenses() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, ready } = useStateStore();
  const records = useData(
    "vehicle_service_records",
    { vehicle_id: id },
    "serviced_at",
    !!id && !!session,
  );
  const total = useRpc<number>(
    "ac_customer_expenses",
    { p_vehicle: id },
    !!id && !!session,
  );
  if (!ready) return <Busy />;
  if (!session) return <Redirect href="/" />;
  return (
    <Screen title="Vehicle Expenses">
      <Notice text={records.error || total.error} />
      <View style={d.card}>
        <Text style={d.small}>Recorded service expenses</Text>
        <Text style={{ fontSize: 27, fontWeight: "700" }}>
          {sh(total.data ?? 0)}
        </Text>
      </View>
      <Section title="Service Expenses" />
      {records.loading ? (
        <Busy />
      ) : (
        records.data.map((r) => (
          <View key={r.id} style={d.card}>
            <Text style={d.bold}>{r.title}</Text>
            <Text style={d.small}>
              {new Date(r.serviced_at).toLocaleDateString()} · {r.notes}
            </Text>
            <Text style={d.bold}>{sh(r.cost_minor)}</Text>
          </View>
        ))
      )}
      {records.hasMore && (
        <Primary title="Load more" onPress={() => void records.loadMore()} />
      )}
      <Primary
        title="Refresh"
        onPress={() => void Promise.all([records.reload(), total.reload()])}
      />
      {!records.loading && !records.data.length && (
        <Empty text="No service expenses recorded yet." />
      )}
    </Screen>
  );
}
