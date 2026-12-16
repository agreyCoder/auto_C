import React from "react";
import {useT} from "../lib/i18n";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
export const theme = {
  orange: "#FF6900",
  ink: "#121417",
  muted: "#73777D",
  surface: "#F6F6F6",
  line: "#EEEEEE",
};
export const art = {
  logo: require("../../assets/design/logo.png"),
  splash: require("../../assets/design/splash.png"),
  onboarding: require("../../assets/design/onboarding-car.png"),
  banner: require("../../assets/design/home-banner.png"),
  vehicle: require("../../assets/design/vehicle.png"),
  garage: require("../../assets/design/garage.png"),
  garageThumb: require("../../assets/design/garage-thumb.png"),
  brake: require("../../assets/design/brake-pads.png"),
  oil: require("../../assets/design/oil-filter.png"),
};
export type IconName = React.ComponentProps<typeof Ionicons>["name"];
export function Icon({
  name,
  size = 22,
  color = theme.orange,
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  return <Ionicons name={name} size={size} color={color} />;
}
export function Tap({
  children,
  onPress,
  label,
  style,
}: {
  children: React.ReactNode;
  onPress: () => void;
  label: string;
  style?: React.ComponentProps<typeof Pressable>["style"];
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={style}
    >
      {children}
    </Pressable>
  );
}
export function Screen({
  title,
  children,
  onBack,
  scroll = true,
  safeArea = true,
}: {
  title?: string;
  children: React.ReactNode;
  onBack?: () => void;
  scroll?: boolean;
  safeArea?: boolean;
}) {
  const inset = useSafeAreaInsets();
  const t=useT();
  return (
    <View style={[d.screen, { paddingTop: safeArea ? inset.top : 0 }]}>
      {title && (
        <View style={d.header}>
          <Tap
            label="Back"
            onPress={
              onBack ??
              (() =>
                router.canGoBack() ? router.back() : router.replace("/home"))
            }
          >
            <Icon name="chevron-back" color={theme.ink} />
          </Tap>
          <Text style={d.title}>{t(title??"")}</Text>
        </View>
      )}
      {scroll ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={d.content}
        >
          {children}
        </ScrollView>
      ) : (
        children
      )}
    </View>
  );
}
export function Primary({
  title,
  onPress,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const t=useT();
  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={[d.primary, disabled && { opacity: 0.45 }]}
    >
      <Text style={d.primaryText}>{t(title)}</Text>
    </Pressable>
  );
}
export function Search({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (s: string) => void;
  placeholder: string;
}) {
  return (
    <View style={d.search}>
      <Icon name="search-outline" color={theme.muted} size={19} />
      <TextInput
        accessibilityLabel={placeholder}
        placeholder={placeholder}
        placeholderTextColor={theme.muted}
        value={value}
        onChangeText={onChange}
        style={d.searchInput}
      />
      {!!value && (
        <Tap label="Clear search" onPress={() => onChange("")}>
          <Icon name="close" color={theme.muted} size={18} />
        </Tap>
      )}
    </View>
  );
}
export function Chips({
  items,
  value,
  onChange,
}: {
  items: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  const t=useT();
  return (
    <ScrollView
      horizontal
      style={{ flexGrow: 0, flexShrink: 0, height: 39 }}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={d.chips}
    >
      {items.map((x) => (
        <Tap
          key={t(x)}
          label={t(x)}
          onPress={() => onChange(x)}
          style={[d.chip, x === value && d.chipActive]}
        >
          <Text style={[d.chipText, x === value && { color: "white" }]}>
            {t(x)}
          </Text>
        </Tap>
      ))}
    </ScrollView>
  );
}
export function Section({
  title,
  action,
  onPress,
}: {
  title: string;
  action?: string;
  onPress?: () => void;
}) {
  const t=useT();
  return (
    <View style={d.section}>
      <Text style={d.sectionTitle}>{t(title)}</Text>
      {action && onPress && (
        <Tap label={action} onPress={onPress}>
          <Text style={d.link}>{t(action)}</Text>
        </Tap>
      )}
    </View>
  );
}
export function VehicleCard({
  vehicle,
  onPress,
}: {
  vehicle?: Record<string, any>;
  onPress: () => void;
}) {
  return (
    <Tap label="Select vehicle" onPress={onPress} style={d.vehicle}>
      <Image
        source={art.vehicle}
        style={{ width: 79, height: 49 }}
        resizeMode="contain"
      />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={d.bold}>
          {vehicle ? `${vehicle.make} ${vehicle.model}` : "Add your vehicle"}
        </Text>
        <Text style={d.small}>
          {vehicle
            ? `${vehicle.year} · ${vehicle.registration}`
            : "Choose a vehicle for your journey"}
        </Text>
      </View>
      <Icon name="chevron-forward" color={theme.muted} size={18} />
    </Tap>
  );
}
export function Empty({ text }: { text: string }) {
  return (
    <View style={{ padding: 26, alignItems: "center", gap: 12 }}>
      <Icon name="file-tray-outline" color={theme.muted} size={30} />
      <Text style={[d.small, { textAlign: "center" }]}>{text}</Text>
    </View>
  );
}
export const d = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FFF" },
  header: {
    height: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: 20,
  },
  title: { fontSize: 21, fontWeight: "700", color: theme.ink },
  content: {
    padding: 20,
    paddingTop: 4,
    paddingBottom: 28,
    gap: 17,
    flexGrow: 1,
  },
  primary: {
    backgroundColor: theme.orange,
    borderRadius: 10,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 15,
  },
  primaryText: { color: "#FFF", fontSize: 14, fontWeight: "600" },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#FCFCFC",
    borderWidth: 1,
    borderColor: "#E4E4E4",
    borderRadius: 13,
    minHeight: 47,
    paddingHorizontal: 13,
  },
  searchInput: { flex: 1, fontSize: 13, color: theme.ink, paddingVertical: 10 },
  chips: { gap: 8, alignItems: "center" },
  chip: {
    backgroundColor: theme.surface,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  chipActive: { backgroundColor: theme.orange },
  chipText: { fontSize: 12, color: theme.muted },
  section: {
    gap: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: { flexShrink:1, fontSize: 17, fontWeight: "700", color: theme.ink },
  link: { fontSize: 13, color: theme.orange },
  vehicle: {
    backgroundColor: "#F8F8F8",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.line,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  bold: { fontSize: 14, fontWeight: "700", color: theme.ink },
  small: { fontSize: 12, color: theme.muted, lineHeight: 18 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  card: {
    padding: 14,
    borderRadius: 13,
    backgroundColor: theme.surface,
    gap: 8,
  },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderColor: theme.line,
  },
  input: {
    borderWidth: 1,
    borderColor: "#E5E5E5",
    borderRadius: 12,
    padding: 13,
    fontSize: 14,
    color: theme.ink,
    backgroundColor: "#FCFCFC",
  },
  label: { fontSize: 13, fontWeight: "600", color: theme.ink, marginBottom: 8 },
  tile: {
    backgroundColor: theme.surface,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    minHeight: 88,
  },
  divider: { height: 1, backgroundColor: theme.line },
  subtle: { backgroundColor: "#FFF2E8", borderRadius: 8, padding: 10 },
  thumb: { width: 66, height: 54, borderRadius: 8 },
});
