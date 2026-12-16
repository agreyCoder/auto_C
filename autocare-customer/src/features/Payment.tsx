import React, { useState } from "react";
import { Text, View } from "react-native";
import { Redirect, useLocalSearchParams } from "expo-router";
import * as Linking from "expo-linking";
import { PaymentIntent } from "../domain/models";
import { db } from "../lib/backend";
import { useStateStore } from "../lib/state";
import { durableKey, completeKey, useAction } from "../lib/customer";
import { useData } from "../lib/useData";
import { d, Screen, Primary } from "../components/design";
import { Notice, Busy } from "../components/ui";
import { sh } from "../screens/CustomerDesign";
export default function Payment() {
  const { id, kind } = useLocalSearchParams<{ id: string; kind: string }>();
  const { session, ready } = useStateStore();
  const intents = useData("ac_customer_payment_intents", {
    target_id: id,
    customer_id: session?.user.id,
  });
  const [result, setResult] = useState<PaymentIntent | null>(null);
  const { busy, notice, run } = useAction();
  if (!ready) return <Busy />;
  if (!session) return <Redirect href="/" />;
  const gateway = process.env.EXPO_PUBLIC_PAYMENT_MODE === "gateway";
  return (
    <Screen title="Payment">
      <View style={d.card}>
        <Text style={d.bold}>
          {gateway
            ? "Configured gateway"
            : "Development checkout — no real charge"}
        </Text>
        <Text style={d.small}>
          Payment confirmation may take a moment. Refresh after checkout to see
          the latest payment status.
        </Text>
      </View>
      <Notice text={notice || intents.error} />
      <Primary
        title={gateway ? "Open secure checkout" : "Preview development payment"}
        disabled={busy}
        onPress={() =>
          run(
            async () => {
              const payload = {
                kind,
                id,
                mode: gateway ? "gateway" : "development",
              };
              if (
                (result ?? intents.data.find((p) => p.mode === payload.mode))
                  ?.status === "failed"
              )
                await completeKey(session.user.id, "payment", payload);
              const key = await durableKey(session.user.id, "payment", {
                kind,
                id,
                mode: gateway ? "gateway" : "development",
              });
              if (gateway) {
                const { data, error } = await db.functions.invoke(
                  "customer-payment",
                  { body: { kind, target_id: id, request_key: key } },
                );
                if (error) throw error;
                setResult(data.intent);
                if (data.intent.checkout_url)
                  await Linking.openURL(data.intent.checkout_url);
              } else {
                const { data, error } = await db.rpc(
                  "ac_customer_payment_start",
                  {
                    p_kind: kind,
                    p_target: id,
                    p_key: key,
                    p_mode: "development",
                  },
                );
                if (error) throw error;
                setResult(data);
              }
              await intents.reload();
            },
            gateway
              ? "Checkout started. Refresh to see verified status."
              : "Development preview created. No charge was made and no payment was marked paid.",
          )
        }
      />
      {result && (
        <View style={d.card}>
          <Text style={d.bold}>{sh(result.amount_minor)}</Text>
          <Text style={d.small}>
            Mode: {result.mode} · {result.status}
          </Text>
        </View>
      )}
      {intents.data.map((p) => (
        <View key={p.id} style={d.card}>
          <Text style={d.bold}>
            {sh(p.amount_minor)} · {p.status}
          </Text>
          <Text style={d.small}>
            {p.mode} · {new Date(p.created_at).toLocaleString()}
          </Text>
        </View>
      ))}
      <Primary title="Refresh" onPress={() => void intents.reload()} />
    </Screen>
  );
}
