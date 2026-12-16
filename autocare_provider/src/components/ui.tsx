import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSession } from "../lib/session";
export const C = {
  primary: "#0003C7",
  ink: "#241D1E",
  muted: "#817679",
  bg: "#F5F7FF",
  line: "#EEE7E3",
  green: "#18784A",
};
export function Page({
  title,
  subtitle,
  children,
  onRefresh,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  onRefresh?: () => void;
}) {
  return (
    <ScrollView
      style={{ backgroundColor: C.bg }}
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={false}
            onRefresh={onRefresh}
            tintColor={C.primary}
          />
        ) : undefined
      }
    >
      <Text style={styles.title}>{title}</Text>
      {subtitle && <Text style={styles.body}>{subtitle}</Text>}
      {children}
    </ScrollView>
  );
}
export function Card({
  children,
  tint = false,
}: {
  children: React.ReactNode;
  tint?: boolean;
}) {
  return (
    <View style={[styles.card, tint && { backgroundColor: "#EEF0FF" }]}>
      {children}
    </View>
  );
}
export function Hero({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <LinearGradient
      colors={["#4045EF", "#0003C7", "#000282"]}
      style={styles.hero}
    >
      <View style={styles.shine} />
      <Ionicons name="car-sport" size={42} color="white" />
      <Text style={styles.heroTitle}>{title}</Text>
      <Text style={{ color: "#EAECFF", fontSize: 16, lineHeight: 24 }}>
        {subtitle}
      </Text>
    </LinearGradient>
  );
}
export function Heading({ children }: { children: React.ReactNode }) {
  return <Text style={styles.heading}>{children}</Text>;
}
export function Body({ children }: { children: React.ReactNode }) {
  return <Text style={styles.body}>{children}</Text>;
}
export function Button({
  title,
  onPress,
  secondary = false,
  disabled = false,
  icon,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  icon?: React.ComponentProps<typeof Ionicons>["name"];
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondary,
        { opacity: disabled ? 0.4 : pressed ? 0.75 : 1 },
      ]}
    >
      {icon && (
        <Ionicons
          name={icon}
          size={20}
          color={secondary ? C.primary : "white"}
        />
      )}
      <Text style={[styles.buttonText, secondary && { color: C.primary }]}>
        {title}
      </Text>
    </Pressable>
  );
}
export function Field({
  label,
  value,
  onChange,
  secure = false,
  numeric = false,
  multiline = false,
}: {
  label: string;
  value: string;
  onChange: (s: string) => void;
  secure?: boolean;
  numeric?: boolean;
  multiline?: boolean;
}) {
  return (
    <View style={{ gap: 7 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        secureTextEntry={secure}
        keyboardType={numeric ? "decimal-pad" : "default"}
        autoCapitalize="none"
        multiline={multiline}
        style={[
          styles.input,
          multiline && { minHeight: 96, textAlignVertical: "top" },
        ]}
      />
    </View>
  );
}
export function Badge({ status }: { status: string }) {
  const { t } = useSession();
  const positive = [
    "approved",
    "closed",
    "verified",
    "online",
    "customer_confirmed",
  ].includes(status);
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: positive ? "#E2F3E9" : "#EEF0FF" },
      ]}
    >
      <Text
        style={{
          color: positive ? C.green : C.primary,
          fontWeight: "700",
          fontSize: 13,
        }}
      >
        {status === "under_review"
          ? t("underReview")
          : t(status as Parameters<typeof t>[0]) || status.replaceAll("_", " ")}
      </Text>
    </View>
  );
}
export function Notice({ message }: { message: string }) {
  return message ? (
    <View style={styles.notice}>
      <Text
        accessibilityRole="alert"
        style={{ color: C.primary, lineHeight: 22 }}
      >
        {message}
      </Text>
    </View>
  ) : null;
}
export function Busy() {
  return (
    <ActivityIndicator color={C.primary} size="large" style={{ padding: 30 }} />
  );
}
export function Empty() {
  const { t } = useSession();
  return (
    <Card>
      <Ionicons name="file-tray-outline" size={32} color={C.muted} />
      <Body>{t("empty")}</Body>
    </Card>
  );
}
export const styles = StyleSheet.create({
  page: { padding: 22, paddingBottom: 40, gap: 16, flexGrow: 1 },
  title: { fontSize: 28, fontWeight: "800", color: C.ink, letterSpacing: -0.7 },
  heading: { fontSize: 19, fontWeight: "700", color: C.ink },
  body: { fontSize: 15, color: C.muted, lineHeight: 24 },
  card: {
    backgroundColor: "white",
    padding: 20,
    borderRadius: 23,
    gap: 13,
    borderWidth: 1,
    borderColor: C.line,
    boxShadow: "0px 5px 18px rgba(70,25,25,0.04)",
  },
  hero: { padding: 25, borderRadius: 25, gap: 12, overflow: "hidden" },
  shine: {
    position: "absolute",
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: "rgba(255,255,255,.07)",
    right: -70,
    top: -70,
  },
  heroTitle: { fontSize: 27, fontWeight: "800", color: "white" },
  button: {
    backgroundColor: C.primary,
    borderRadius: 15,
    padding: 16,
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
  },
  secondary: {
    backgroundColor: "#EEF0FF",
    borderWidth: 1,
    borderColor: "#DDE1FF",
  },
  buttonText: { fontSize: 16, fontWeight: "700", color: "white" },
  label: { fontSize: 13, fontWeight: "600", color: C.muted },
  input: {
    fontSize: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 14,
    backgroundColor: "#F9FAFF",
    color: C.ink,
    minHeight: 52,
  },
  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 30,
  },
  notice: { padding: 15, borderRadius: 15, backgroundColor: "#EEF0FF" },
  row: { flexDirection: "row", gap: 10, flexWrap: "wrap" },
  stat: { fontSize: 26, fontWeight: "800", color: C.ink },
});
