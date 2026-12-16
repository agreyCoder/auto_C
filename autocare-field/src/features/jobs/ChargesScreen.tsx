import { View, Text, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import React, { useRef, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { randomUUID } from "expo-crypto";
import {
  Page,
  Card,
  Heading,
  Body,
  Field,
  Button,
  Notice,
  C,
  IconTile,
  JobSteps,
} from "../../components/ui";
import { useSession } from "../../lib/session";
import { rpc } from "../../lib/supabase";
import { minor, total, money } from "../../lib/money";
type Item = { description: string; quantity: number; unit_minor: number };
export default function ChargesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useSession();
  const [items, setItems] = useState<Item[]>([]);
  const [description, setDescription] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [price, setPrice] = useState("");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const requestId = useRef<string | null>(null);
  function add() {
    try {
      if (
        !description.trim() ||
        !/^\d+$/.test(quantity) ||
        Number(quantity) < 1 ||
        Number(quantity) > 1000
      )
        throw new Error("Enter a description and quantity 1–1000");
      setItems((i) => [
        ...i,
        {
          description: description.trim(),
          quantity: Number(quantity),
          unit_minor: minor(price),
        },
      ]);
      setDescription("");
      setPrice("");
      requestId.current = null;
    } catch (e) {
      setMessage((e as Error).message);
    }
  }
  async function submit() {
    setBusy(true);
    try {
      if (!requestId.current) requestId.current = randomUUID();
      await rpc("propose_job_charge", {
        p_id: requestId.current,
        p_job: id,
        p_reason: reason,
        p_items: items,
      });
      router.back();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page title={t("charges")} variant="brand">
      <JobSteps jobId={id} step={1} />
      <Notice message={message} />
      <Heading>Materials & Labour</Heading>
      <Card>
        <Field
          label={t("description")}
          value={description}
          onChange={setDescription}
        />
        <Field
          label={t("quantity")}
          value={quantity}
          onChange={setQuantity}
          numeric
        />
        <Field
          label={t("unitPrice")}
          value={price}
          onChange={setPrice}
          numeric
        />
        <Button secondary title={t("addItem")} onPress={add} />
      </Card>
      {items.map((item, index) => (
        <Card key={index}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <IconTile name="construct-outline" />
            <View style={{ flex: 1 }}>
              <Heading>{item.description}</Heading>
              <Body>{money(item.unit_minor)} each</Body>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${item.description}`}
              onPress={() => {
                setItems((i) => i.filter((_, n) => n !== index));
                requestId.current = null;
              }}
            >
              <Ionicons name="trash-outline" size={20} color={C.primary} />
            </Pressable>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 15 }}>
            {([-1, 1] as const).map((delta) => (
              <Pressable
                key={delta}
                accessibilityRole="button"
                accessibilityLabel={`${delta === 1 ? "Increase" : "Decrease"} ${item.description} quantity`}
                disabled={
                  item.quantity + delta < 1 || item.quantity + delta > 1000
                }
                onPress={() => {
                  setItems((xs) =>
                    xs.map((x, n) =>
                      n === index ? { ...x, quantity: x.quantity + delta } : x,
                    ),
                  );
                  requestId.current = null;
                }}
                style={{
                  padding: 10,
                  borderRadius: 6,
                  backgroundColor: "#F8ECEB",
                }}
              >
                <Text style={{ color: C.primary, fontWeight: "700" }}>
                  {delta === 1 ? "+" : "−"}
                </Text>
              </Pressable>
            ))}
            <Text>{item.quantity}</Text>
            <View style={{ flex: 1 }} />
            <Heading>{money(item.quantity * item.unit_minor)}</Heading>
          </View>
        </Card>
      ))}
      <Card>
        <Heading>
          {t("total")}: {money(total(items))}
        </Heading>
        <Field
          label={t("reason")}
          value={reason}
          onChange={(text) => {
            setReason(text);
            requestId.current = null;
          }}
          multiline
        />
        <Body>{t("waitingCharges")}</Body>
        <Button
          title={t("submitCharges")}
          disabled={busy || !items.length || reason.trim().length < 5}
          onPress={submit}
        />
      </Card>
    </Page>
  );
}
