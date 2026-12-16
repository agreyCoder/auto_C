import React, { useState } from "react";
import {
  Text,
  View,
  Pressable,
  TextInput,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSession } from "../lib/session";
export const C = {
  primary: "#7f1d1d",
  ink: "#241D1E",
  muted: "#817679",
  bg: "#F8F6F5",
  line: "#EEE7E3",
  green: "#18784A",
};
export function Brand({ centered = false }: { centered?: boolean }) {
  return (
    <View
      style={{
        flexDirection: centered ? "column" : "row",
        alignItems: "center",
        gap: 8,
      }}
    >
      <View
        style={{
          backgroundColor: C.primary,
          width: centered ? 72 : 36,
          height: centered ? 72 : 36,
          borderRadius: 36,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Ionicons name="construct" size={centered ? 42 : 23} color="white" />
      </View>
      <View>
        <Text
          style={{
            fontSize: centered ? 26 : 20,
            fontWeight: "800",
            color: C.primary,
            textAlign: centered ? "center" : "left",
          }}
        >
          AutoCare {centered ? "Field" : "Tanzania"}
        </Text>
        <Text
          style={{
            fontSize: 10,
            color: C.muted,
            textAlign: centered ? "center" : "left",
          }}
        >
          Roadside Support • Anytime • Anywhere
        </Text>
      </View>
    </View>
  );
}
export function IconTile({
  name,
  size = 25,
}: {
  name: React.ComponentProps<typeof Ionicons>["name"];
  size?: number;
}) {
  return (
    <View
      style={{
        width: 48,
        height: 48,
        borderRadius: 12,
        backgroundColor: "#F8ECEB",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Ionicons name={name} size={size} color={C.primary} />
    </View>
  );
}
export function SectionRow({
  icon,
  title,
  detail,
  onPress,
  trailing,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  title: string;
  detail?: string;
  onPress?: () => void;
  trailing?: React.ReactNode;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: C.line,
      }}
    >
      <Pressable
        disabled={!onPress}
        onPress={onPress}
        accessibilityRole={onPress ? "button" : undefined}
        style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}
      >
        <IconTile name={icon} />
        <View style={{ flex: 1 }}>
          <Text style={styles.heading}>{title}</Text>
          {detail ? <Body>{detail}</Body> : null}
        </View>
        {!trailing && onPress ? (
          <Ionicons name="chevron-forward" size={18} color={C.primary} />
        ) : null}
      </Pressable>
      {trailing}
    </View>
  );
}
export function Segments<T extends string>({
  values,
  value,
  onChange,
  label,
}: {
  values: readonly T[];
  value: T;
  onChange: (v: T) => void;
  label: (v: T) => string;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        padding: 3,
        borderRadius: 9,
        backgroundColor: "#F2F3F5",
        gap: 3,
      }}
    >
      {values.map((v) => (
        <Pressable
          key={v}
          accessibilityRole="button"
          accessibilityState={{ selected: v === value }}
          onPress={() => onChange(v)}
          style={{
            flex: 1,
            paddingVertical: 10,
            borderRadius: 7,
            backgroundColor: v === value ? C.primary : "transparent",
            alignItems: "center",
          }}
        >
          <Text
            style={{
              fontSize: 12,
              fontWeight: "600",
              color: v === value ? "white" : C.ink,
            }}
          >
            {label(v)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
export function JobSteps({ jobId, step }: { jobId: string; step: 0 | 1 | 2 }) {
  return (
    <View style={{ gap: 12 }}>
      <Body>Job #{jobId.slice(0, 8)}</Body>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        {["Details", "Parts & Charges", "Completion"].map((label, i) => (
          <View key={label} style={{ flex: 1, alignItems: "center", gap: 6 }}>
            <View
              style={{
                height: 3,
                width: "100%",
                backgroundColor: i <= step ? C.primary : C.line,
              }}
            />
            <Text
              style={{
                color: i <= step ? C.primary : C.muted,
                fontSize: 11,
                fontWeight: "600",
              }}
            >
              {i + 1} • {label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
export function Page({
  title,
  subtitle,
  children,
  onRefresh,
  variant = "plain",
  headerAction,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  onRefresh?: () => void;
  variant?: "plain" | "brand" | "home" | "auth";
  headerAction?: React.ReactNode;
}) {
  const brand = variant === "brand";
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: brand ? C.primary : "white" }}
    >
      <StatusBar style={brand ? "light" : "dark"} />
      <View
        style={{
          flex: 1,
          width: "100%",
          maxWidth: 480,
          alignSelf: "center",
          backgroundColor: brand ? C.primary : "white",
        }}
      >
        {variant !== "auth" && (
          <View
            style={{
              paddingHorizontal: 20,
              paddingTop: 12,
              paddingBottom: brand ? 22 : 16,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
            }}
          >
            {variant !== "home" && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back"
                onPress={() =>
                  router.canGoBack() ? router.back() : router.replace("/")
                }
                hitSlop={12}
              >
                <Ionicons
                  name="chevron-back"
                  size={23}
                  color={brand ? "white" : C.ink}
                />
              </Pressable>
            )}
            <View style={{ flex: 1 }}>
              {variant === "home" ? (
                <Brand />
              ) : (
                <>
                  <Text
                    style={[
                      styles.title,
                      {
                        color: brand ? "white" : C.ink,
                        textAlign: brand ? "center" : "left",
                      },
                    ]}
                  >
                    {brand ? "AutoCare Tanzania" : title}
                  </Text>
                  {brand && (
                    <Text
                      style={{
                        textAlign: "center",
                        color: "white",
                        fontSize: 18,
                        fontWeight: "700",
                        marginTop: 8,
                      }}
                    >
                      {title}
                    </Text>
                  )}
                </>
              )}
            </View>
            {headerAction}
          </View>
        )}
        <ScrollView
          style={{
            backgroundColor: variant === "home" ? C.bg : "white",
            borderTopLeftRadius: brand ? 16 : 0,
            borderTopRightRadius: brand ? 16 : 0,
          }}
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
          {variant === "auth" && title && (
            <View style={{ paddingVertical: 34, gap: 30 }}>
              <Brand centered />
              <Text style={[styles.title, { color: C.primary }]}>{title}</Text>
            </View>
          )}
          {subtitle && <Body>{subtitle}</Body>}
          {children}
        </ScrollView>
      </View>
    </SafeAreaView>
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
    <View style={[styles.card, tint && { backgroundColor: "#F8EAEA" }]}>
      {children}
    </View>
  );
}
export function Hero({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <LinearGradient
      colors={["#A23636", "#7f1d1d", "#581313"]}
      style={styles.hero}
    >
      <View style={styles.shine} />
      <Ionicons name="car-sport" size={42} color="white" />
      <Text style={styles.heroTitle}>{title}</Text>
      <Text style={{ color: "#FDEDED", fontSize: 14, lineHeight: 21 }}>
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
      {!secondary && (
        <LinearGradient
          colors={["#9B2929", C.primary, "#681616"]}
          style={StyleSheet.absoluteFill}
        />
      )}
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
  const [visible, setVisible] = useState(false);
  return (
    <View style={{ gap: 7 }}>
      <Text style={styles.label}>{label}</Text>
      <View>
        <TextInput
          placeholder={label}
          placeholderTextColor={C.muted}
          accessibilityLabel={label}
          value={value}
          onChangeText={onChange}
          secureTextEntry={secure && !visible}
          keyboardType={numeric ? "decimal-pad" : "default"}
          autoCapitalize="none"
          multiline={multiline}
          style={[
            styles.input,
            secure && { paddingRight: 45 },
            multiline && { minHeight: 96, textAlignVertical: "top" },
          ]}
        />
        {secure && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={visible ? "Hide password" : "Show password"}
            onPress={() => setVisible(!visible)}
            style={{ position: "absolute", right: 14, top: 15 }}
          >
            <Ionicons
              name={visible ? "eye-off-outline" : "eye-outline"}
              size={22}
              color={C.muted}
            />
          </Pressable>
        )}
      </View>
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
        { backgroundColor: positive ? "#E2F3E9" : "#F6E9E6" },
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
  page: { padding: 18, paddingBottom: 32, gap: 16, flexGrow: 1 },
  title: { fontSize: 23, fontWeight: "800", color: C.ink, letterSpacing: -0.7 },
  heading: { fontSize: 16, fontWeight: "700", color: C.ink },
  body: { fontSize: 13, color: C.muted, lineHeight: 20 },
  card: {
    backgroundColor: "white",
    padding: 14,
    borderRadius: 12,
    gap: 10,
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
    overflow: "hidden",
    borderRadius: 12,
    padding: 14,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
  },
  secondary: {
    backgroundColor: "#F8ECE8",
    borderWidth: 1,
    borderColor: "#EFDAD6",
  },
  buttonText: { fontSize: 16, fontWeight: "700", color: "white" },
  label: { fontSize: 13, fontWeight: "600", color: C.muted },
  input: {
    fontSize: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 10,
    backgroundColor: "white",
    color: C.ink,
    minHeight: 52,
  },
  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 30,
  },
  notice: { padding: 15, borderRadius: 15, backgroundColor: "#F8EAEA" },
  row: { flexDirection: "row", gap: 10, flexWrap: "wrap" },
  stat: { fontSize: 26, fontWeight: "800", color: C.ink },
});
