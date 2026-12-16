import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useStateStore } from "../lib/state";
import { useData } from "../lib/useData";
import { useAction, durableKey } from "../lib/customer";
import { rpc, update, Row } from "../lib/backend";
import { Screen, Primary, Chips, d } from "../components/design";
import { Field, Notice, Busy } from "../components/ui";
import {
  PhotoPicker,
  PickedPhoto,
  PrivatePhoto,
  uploadPhoto,
} from "../components/PhotoUpload";
export default function VehicleEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, ready, setActiveVehicle } = useStateStore();
  const uid = session?.user.id;
  const vehicles = useData("customer_vehicles", {
    owner_id: uid,
    archived: false,
  });
  const media = useData(
    "ac_customer_media",
    { scope: "vehicle", target_id: id },
    "created_at",
    !!id,
  );
  const [form, setForm] = useState<Row>({
    make: "",
    model: "",
    year: String(new Date().getFullYear()),
    registration: "",
    vin: "",
    mileage_km: "0",
    trim: "",
    fuel_type: "Petrol",
    notes: "",
  });
  const [savedId, setSavedId] = useState<string | null>(null);
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const { busy, notice, setNotice, run } = useAction();
  useEffect(() => {
    let active = true;
    if (id)
      rpc("ac_customer_vehicle_read", { p_id: id })
        .then((v) => {
          if (active)
            setForm({
              ...v,
              year: String(v.year),
              mileage_km: String(v.mileage_km),
            });
        })
        .catch((e) => {
          if (active) setNotice(e.message);
        });
    return () => {
      active = false;
    };
  }, [id, setNotice]);
  if (!ready) return <Busy />;
  if (!session) return <Redirect href="/" />;
  const field = (key: string, label: string, numeric = false) => (
    <Field
      key={key}
      label={label}
      value={String(form[key] ?? "")}
      onChange={(v) => setForm((f) => ({ ...f, [key]: v }))}
      keyboard={numeric ? "numeric" : "default"}
    />
  );
  return (
    <Screen title={id ? "Edit Vehicle" : "Add Vehicle"}>
      <Notice text={notice} />
      {field("make", "Make")}
      {field("model", "Model")}
      {field("year", "Year", true)}
      {field("trim", "Trim (optional)")}
      {field("registration", "Registration")}
      {field("vin", "VIN / Chassis")}
      {field("mileage_km", "Mileage (km)", true)}
      <Text style={d.label}>Fuel Type</Text>
      <Chips
        items={["Petrol", "Diesel", "Hybrid", "Electric", "Other"]}
        value={form.fuel_type}
        onChange={(fuel_type) => setForm((f) => ({ ...f, fuel_type }))}
      />
      {field("notes", "Notes")}
      <PhotoPicker photo={photo} onChange={setPhoto} onError={setNotice} />
      {media.data.map((m) => (
        <PrivatePhoto key={m.id} path={m.object_path} />
      ))}
      <Primary
        title="Save vehicle"
        disabled={busy}
        onPress={() =>
          run(async () => {
            const p_id =
              id ??
              savedId ??
              (await durableKey(session.user.id, "vehicle", form));
            const saved = await rpc("ac_customer_vehicle_save", {
              p_id,
              p_data: {
                ...form,
                year: Number(form.year),
                mileage_km: Number(form.mileage_km),
              },
            });
            setSavedId(saved);
            setActiveVehicle(saved);
            if (photo)
              await uploadPhoto(session.user.id, "vehicle", saved, photo);
            router.replace("/vehicles");
          })
        }
      />
      {id && (
        <Primary
          title="Archive vehicle"
          disabled={busy}
          onPress={() =>
            run(async () => {
              await update("customer_vehicles", id, { archived: true });
              setActiveVehicle("");
              router.replace("/vehicles");
            })
          }
        />
      )}
      <View style={d.card}>
        <Text style={d.small}>
          Your VIN and vehicle photos are private. Providers receive only
          information needed for a transaction with you.
        </Text>
      </View>
      {!id &&
        vehicles.data.map((v) => (
          <Primary
            key={v.id}
            title={`Edit ${v.make} ${v.model} · ${v.registration}`}
            onPress={() =>
              router.push({ pathname: "/vehicle-edit", params: { id: v.id } })
            }
          />
        ))}
    </Screen>
  );
}
