import React from "react";
import { StyleSheet, Text, View } from "react-native";

type Props = {
  value: string;
  onChange: (value: string) => void;
  label: string;
  compact?: boolean;
};

export default function DateTimePickerField({
  value,
  onChange,
  label,
  compact = false,
}: Props) {
  const selected = new Date(value);
  const dateValue = `${selected.getFullYear()}-${String(
    selected.getMonth() + 1,
  ).padStart(2, "0")}-${String(selected.getDate()).padStart(2, "0")}`;
  const timeValue = `${String(selected.getHours()).padStart(2, "0")}:${String(
    selected.getMinutes(),
  ).padStart(2, "0")}`;

  function updateDate(date: string) {
    if (!date) return;
    const [year, month, day] = date.split("-").map(Number);
    const next = new Date(selected);
    next.setFullYear(year, month - 1, day);
    onChange(next.toISOString());
  }

  function updateTime(time: string) {
    if (!time) return;
    const [hours, minutes] = time.split(":").map(Number);
    const next = new Date(selected);
    next.setHours(hours, minutes, 0, 0);
    onChange(next.toISOString());
  }

  return (
    <View>
      {compact && (
        <Text style={[styles.label, { fontWeight: "600", color: "#121417" }]}>
          {label}
        </Text>
      )}
      <View style={compact ? { flexDirection: "row", gap: 8 } : undefined}>
        {!compact && <Text style={styles.label}>{label} date</Text>}
        {React.createElement("input", {
          type: "date",
          "aria-label": `${label} date`,
          value: dateValue,
          onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
            updateDate(event.target.value),
          style: {
            ...inputStyle,
            ...(compact
              ? {
                  width: "48%",
                  padding: 11,
                  fontSize: 13,
                  backgroundColor: "#FCFCFC",
                }
              : {}),
          },
        })}
        {!compact && <Text style={styles.label}>{label} time</Text>}
        {React.createElement("input", {
          type: "time",
          "aria-label": `${label} time`,
          value: timeValue,
          onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
            updateTime(event.target.value),
          style: {
            ...inputStyle,
            ...(compact
              ? {
                  width: "48%",
                  padding: 11,
                  fontSize: 13,
                  backgroundColor: "#FCFCFC",
                }
              : {}),
          },
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { color: "#73818A", fontSize: 13, marginBottom: 6, marginTop: 8 },
});

const inputStyle: React.CSSProperties = {
  boxSizing: "border-box",
  width: "100%",
  backgroundColor: "#F4F6F8",
  border: "1px solid #E4E8EC",
  borderRadius: 12,
  padding: 13,
  fontSize: 16,
  color: "#172A36",
};
