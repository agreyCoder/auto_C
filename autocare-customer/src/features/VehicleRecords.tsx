import React, { useState } from "react";
import { Text, View } from "react-native";
import { Redirect, useLocalSearchParams } from "expo-router";
import { useStateStore } from "../lib/state";
import { useData } from "../lib/useData";
import {
  useAction,
  durableKey,
  exactMinor,
  completeKey,
} from "../lib/customer";
import { rpc } from "../lib/backend";
import { d, Screen, Primary, Section, Empty, Tap } from "../components/design";
import { Field, Busy, Notice } from "../components/ui";
import DateTimePickerField from "../components/DateTimePickerField";
import { sh } from "../screens/CustomerDesign";
export default function VehicleRecords({
  maintenance = false,
}: {
  maintenance?: boolean;
}) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, ready, activeVehicleId } = useStateStore();
  const vehicle = id ?? activeVehicleId;
  const list = useData(
    maintenance ? "maintenance_schedules" : "vehicle_service_records",
    { vehicle_id: vehicle },
    maintenance ? "due_at" : "serviced_at",
    !!vehicle,
  );
  const [form, setForm] = useState(() => ({
    title: "",
    notes: "",
    cost: "0",
    parts: "",
    dueMileage: "",
    time: new Date(
      maintenance ? Date.now() + 86400000 : Date.now(),
    ).toISOString(),
  }));
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const { busy, notice, run } = useAction();
  if (!ready) return <Busy />;
  if (!session) return <Redirect href="/" />;
  const field = (key: keyof typeof form, label: string, numeric = false) => (
    <Field
      label={label}
      value={form[key]}
      onChange={(v) => setForm((f) => ({ ...f, [key]: v }))}
      keyboard={numeric ? "numeric" : "default"}
    />
  );
  return (
    <Screen title={maintenance ? "Maintenance" : "Service Records"}>
      <Notice text={notice || list.error} />
      {list.cachedAt && (
        <Text style={d.small}>
          Offline copy · {new Date(list.cachedAt).toLocaleString()}
        </Text>
      )}
      <Primary
        title={
          showForm
            ? "Close form"
            : maintenance
              ? "Add maintenance reminder"
              : "Add service record"
        }
        onPress={() => {
          setEditingId(null);
          setShowForm(!showForm);
        }}
      />
      {showForm && (
        <View style={d.card}>
          {field("title", "Title")}
          {field("notes", "Notes")}
          {maintenance
            ? field("dueMileage", "Due mileage (optional)", true)
            : field("cost", "Cost (TSh)", true)}
          {!maintenance && field("parts", "Recorded parts (comma separated)")}
          <DateTimePickerField
            compact
            label={maintenance ? "Due date" : "Service date"}
            value={form.time}
            onChange={(time) => setForm((f) => ({ ...f, time }))}
          />
          <Primary
            title="Save"
            disabled={busy || !vehicle}
            onPress={() =>
              run(async () => {
                const p_id =
                  editingId ??
                  (await durableKey(
                    session.user.id,
                    maintenance ? "schedule" : "record",
                    { vehicle, ...form },
                  ));
                if (maintenance)
                  await rpc("ac_customer_schedule_save", {
                    p_id,
                    p_vehicle: vehicle,
                    p_title: form.title,
                    p_notes: form.notes,
                    p_due: form.time,
                    p_mileage: form.dueMileage ? Number(form.dueMileage) : null,
                    p_complete: false,
                  });
                else
                  await rpc("ac_customer_record_save", {
                    p_id,
                    p_vehicle: vehicle,
                    p_title: form.title,
                    p_notes: form.notes,
                    p_cost: exactMinor(form.cost),
                    p_serviced: form.time,
                    p_parts: form.parts
                      .split(",")
                      .map((x) => x.trim())
                      .filter(Boolean),
                  });
                if (!editingId)
                  await completeKey(
                    session.user.id,
                    maintenance ? "schedule" : "record",
                    { vehicle, ...form },
                  );
                setEditingId(null);
                setShowForm(false);
                await list.reload();
              }, "Saved successfully")
            }
          />
        </View>
      )}
      <Section title={maintenance ? "Upcoming Reminders" : "Service History"} />
      {list.loading ? (
        <Busy />
      ) : (
        list.data.map((v) => (
          <View key={v.id} style={d.card}>
            <Text style={d.bold}>{v.title}</Text>
            <Text style={d.small}>{v.notes}</Text>
            <Text style={d.small}>
              {new Date(v.due_at ?? v.serviced_at).toLocaleString()}
              {v.due_mileage_km != null ? " · " + v.due_mileage_km + " km" : ""}
            </Text>
            <Tap
              label="Edit record"
              onPress={() => {
                setEditingId(v.id);
                setForm({
                  title: v.title,
                  notes: v.notes ?? "",
                  cost: String((v.cost_minor ?? 0) / 100),
                  parts: (v.recorded_parts ?? []).join(", "),
                  dueMileage:
                    v.due_mileage_km == null ? "" : String(v.due_mileage_km),
                  time: v.due_at ?? v.serviced_at,
                });
                setShowForm(true);
              }}
            >
              <Text style={d.link}>Edit</Text>
            </Tap>
            {maintenance ? (
              <>
                <Text style={d.small}>
                  {v.completed_at ? "Completed" : "Pending"}
                </Text>
                <Tap
                  label={v.completed_at ? "Reopen reminder" : "Mark completed"}
                  onPress={() =>
                    run(async () => {
                      await rpc("ac_customer_schedule_save", {
                        p_id: v.id,
                        p_vehicle: vehicle,
                        p_title: v.title,
                        p_notes: v.notes,
                        p_due: v.due_at,
                        p_mileage: v.due_mileage_km,
                        p_complete: !v.completed_at,
                      });
                      await list.reload();
                    })
                  }
                >
                  <Text style={d.link}>
                    {v.completed_at ? "Reopen reminder" : "Mark completed"}
                  </Text>
                </Tap>
              </>
            ) : (
              <>
                <Text style={d.bold}>{sh(v.cost_minor)}</Text>
                <Text style={d.small}>
                  {(v.recorded_parts ?? []).join(", ")}
                </Text>
              </>
            )}
          </View>
        ))
      )}
      {!list.loading && !list.data.length && (
        <Empty text="No records yet. Add your first record above." />
      )}
      {list.hasMore && (
        <Primary title="Load more" onPress={() => void list.loadMore()} />
      )}
      <Primary title="Refresh" onPress={() => void list.reload()} />
    </Screen>
  );
}
