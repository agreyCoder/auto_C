import React, { useState } from "react";
import { Platform, StyleSheet, View, Text } from "react-native";
import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { Button } from "./ui";
import { d, Icon, Tap, theme } from "./design";

type Props = {
  value: string;
  onChange: (value: string) => void;
  label: string;
  compact?: boolean;
};

type PickerMode = "date" | "time";

export default function DateTimePickerField({
  value,
  onChange,
  label,
  compact = false,
}: Props) {
  const [visiblePicker, setVisiblePicker] = useState<PickerMode | null>(null);
  const selected = new Date(value);

  function openPicker(mode: PickerMode) {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: selected,
        mode,
        is24Hour: true,
        onChange: (_event: DateTimePickerEvent, nextDate?: Date) => {
          if (nextDate) onChange(nextDate.toISOString());
        },
      });
      return;
    }
    setVisiblePicker((current) => (current === mode ? null : mode));
  }

  return (
    <View style={styles.container}>
      {compact ? (
        <>
          <Text style={d.label}>{label}</Text>
          <View style={d.row}>
            {(["date", "time"] as const).map((mode) => (
              <Tap
                key={mode}
                label={`${label} ${mode}`}
                onPress={() => openPicker(mode)}
                style={[d.input, d.row, { flex: 1, padding: 10 }]}
              >
                <Icon
                  name={mode === "date" ? "calendar-outline" : "time-outline"}
                  color={theme.muted}
                  size={17}
                />
                <Text style={{ fontSize: 12, color: theme.ink }}>
                  {mode === "date"
                    ? selected.toLocaleDateString()
                    : selected.toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                </Text>
              </Tap>
            ))}
          </View>
        </>
      ) : (
        <>
          {" "}
          <Button
            title={`${label} date · ${selected.toLocaleDateString()}`}
            secondary
            onPress={() => openPicker("date")}
          />
          <Button
            title={`${label} time · ${selected.toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
            })}`}
            secondary
            onPress={() => openPicker("time")}
          />
        </>
      )}
      {Platform.OS === "ios" && visiblePicker && (
        <DateTimePicker
          value={selected}
          mode={visiblePicker}
          display="spinner"
          onValueChange={(_event, nextDate) => onChange(nextDate.toISOString())}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 4 },
});
