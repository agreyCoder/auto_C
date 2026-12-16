import React from "react";
import { useT } from "../lib/i18n";
import { Screen } from "./design";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
export const colors = {
  orange: "#FF6900",
  ink: "#121417",
  muted: "#73818A",
  bg: "#FFFFFF",
};
export function Page({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return <Screen title={title}>{children}</Screen>;
}
export function Card({ children }: { children: React.ReactNode }) {
  return <View style={s.card}>{children}</View>;
}
export function Button({
  title,
  onPress,
  secondary = false,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
}) {
  const t = useT();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      style={[
        s.button,
        secondary && s.secondary,
        disabled && { opacity: 0.45 },
      ]}
    >
      <Text style={[s.buttonText, secondary && { color: colors.orange }]}>
        {t(title)}
      </Text>
    </Pressable>
  );
}
export function Field({
  label,
  value,
  onChange,
  secure = false,
  keyboard = "default",
  passwordVisible = false,
  onPasswordVisibilityChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  secure?: boolean;
  keyboard?: "default" | "email-address" | "numeric";
  passwordVisible?: boolean;
  onPasswordVisibilityChange?: () => void;
}) {
  const t = useT();
  return (
    <View>
      <Text style={s.label}>{t(label)}</Text>
      <View style={s.inputContainer}>
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChange}
          secureTextEntry={secure && !passwordVisible}
          keyboardType={keyboard}
          autoCapitalize={keyboard === "email-address" ? "none" : "sentences"}
          style={[s.input, secure && s.inputWithToggle]}
        />
        {secure && onPasswordVisibilityChange && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              passwordVisible ? "Hide password" : "Show password"
            }
            onPress={onPasswordVisibilityChange}
            style={s.passwordToggle}
          >
            <Text style={s.passwordToggleText}>
              {passwordVisible ? "🙈" : "👁️"}
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}
export function Heading({ children }: { children: React.ReactNode }) {
  return <Text style={s.heading}>{children}</Text>;
}
export function Body({ children }: { children: React.ReactNode }) {
  return <Text style={s.body}>{children}</Text>;
}
export function Busy() {
  return <ActivityIndicator color={colors.orange} style={{ padding: 30 }} />;
}
export function Notice({ text }: { text: string }) {
  return text ? (
    <Text accessibilityRole="alert" style={s.notice}>
      {text}
    </Text>
  ) : null;
}
export const s = StyleSheet.create({
  page: {
    padding: 20,
    paddingBottom: 45,
    gap: 14,
    backgroundColor: colors.bg,
    flexGrow: 1,
  },
  title: {
    fontSize: 21,
    fontWeight: "800",
    color: colors.ink,
    marginVertical: 8,
  },
  heading: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.ink,
    marginBottom: 6,
  },
  body: { fontSize: 15, color: colors.muted, lineHeight: 23 },
  card: {
    backgroundColor: "white",
    padding: 18,
    borderRadius: 13,
    gap: 10,
    boxShadow: "0px 4px 20px rgba(23,42,54,0.06)",
  },
  button: {
    backgroundColor: colors.orange,
    borderRadius: 13,
    padding: 14,
    alignItems: "center",
    marginVertical: 3,
  },
  secondary: { backgroundColor: "#FFF0E7" },
  buttonText: { color: "white", fontWeight: "700", fontSize: 15 },
  label: { fontSize: 13, color: colors.muted, marginBottom: 6, marginTop: 8 },
  inputContainer: {
    position: "relative",
  },
  input: {
    backgroundColor: "#F4F6F8",
    borderWidth: 1,
    borderColor: "#E4E8EC",
    borderRadius: 12,
    padding: 13,
    fontSize: 16,
    color: colors.ink,
  },
  inputWithToggle: {
    paddingRight: 46,
  },
  passwordToggle: {
    position: "absolute",
    right: 12,
    top: 0,
    bottom: 0,
    justifyContent: "center",
    alignItems: "center",
    width: 28,
    height: "100%",
  },
  passwordToggleText: {
    fontSize: 18,
    lineHeight: 18,
    color: colors.muted,
  },
  notice: {
    color: "#8D390E",
    backgroundColor: "#FFF0E7",
    padding: 12,
    borderRadius: 12,
  },
  row: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
});
