import React, { useState } from "react";
import { Image, Text, View } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useStateStore } from "../lib/state";
import { useData } from "../lib/useData";
import { useAction, contact, durableKey, completeKey } from "../lib/customer";
import { useProductPhotos } from "../lib/designData";
import { d, art, Screen, Primary, Empty } from "../components/design";
import { Field, Notice, Busy } from "../components/ui";
import {
  PhotoPicker,
  PickedPhoto,
  uploadPhoto,
} from "../components/PhotoUpload";
import { rpc } from "../lib/backend";
import { sh } from "../screens/CustomerDesign";
export default function ProductDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, ready, activeVehicleId, add } = useStateStore();
  const list = useData("products", { id, status: "published" });
  const seller = useData(
    "businesses",
    {
      id: list.data[0]?.business_id,
      is_published: true,
      verification_status: "approved",
    },
    "created_at",
    !!list.data[0]?.business_id,
  );
  const compatibility = useData(
    "product_vehicle_compatibility",
    { product_id: id },
    "",
  );
  const vehicles = useData("customer_vehicles", {
    owner_id: session?.user.id,
    archived: false,
  });
  const photos = useProductPhotos(true);
  const [note, setNote] = useState(""),
    [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const { busy, notice, setNotice, run } = useAction();
  if (!ready) return <Busy />;
  if (!session) return <Redirect href="/" />;
  const p = seller.data.length ? list.data[0] : null;
  const vehicle =
    vehicles.data.find((v) => v.id === activeVehicleId) ?? vehicles.data[0];
  const matched = compatibility.data.some(
    (c) =>
      c.verified &&
      vehicle &&
      c.make.toLowerCase() === vehicle.make.toLowerCase() &&
      c.model.toLowerCase() === vehicle.model.toLowerCase() &&
      (!c.year_from || vehicle.year >= c.year_from) &&
      (!c.year_to || vehicle.year <= c.year_to),
  );
  return (
    <Screen title="Spare Parts">
      <Notice text={notice || list.error} />
      {list.loading || seller.loading ? (
        <Busy />
      ) : p ? (
        <>
          <Image
            source={photos[p.id] ? { uri: photos[p.id] } : art.brake}
            style={{ height: 180, width: "100%", borderRadius: 14 }}
            resizeMode="contain"
          />
          <Text style={{ fontSize: 23, fontWeight: "700" }}>{p.name}</Text>
          <Text style={d.bold}>{sh(p.price_minor)}</Text>
          <Text style={d.small}>{p.description}</Text>
          <View style={d.card}>
            <Text style={d.bold}>{seller.data[0].name} · Verified seller</Text>
            <Text style={d.small}>
              {seller.data[0].city} {seller.data[0].contact_phone}
            </Text>
          </View>
          <View style={d.card}>
            <Text style={d.small}>Brand: {p.brand || "Not supplied"}</Text>
            <Text style={d.small}>
              Part number: {p.part_number || "Not supplied"} · OEM:{" "}
              {p.oem_reference || "Not supplied"}
            </Text>
            <Text style={d.small}>
              Condition: {p.condition ?? "Not supplied"} · Stock:{" "}
              {p.stock_quantity}
            </Text>
            <Text style={d.bold}>
              {matched
                ? "Verified catalogue match for active vehicle"
                : "Compatibility unverified — confirm with seller"}
            </Text>
            {compatibility.data.map((c) => (
              <Text key={`${c.make}-${c.model}`} style={d.small}>
                {c.make} {c.model} {c.year_from ?? ""}–{c.year_to ?? ""} ·{" "}
                {c.verified ? "Verified" : "Unverified"}
              </Text>
            ))}
          </View>
          <Primary
            title="Add to cart"
            disabled={!p.stock_quantity}
            onPress={() => {
              add(p);
              setNotice("Added to cart");
            }}
          />
          <Primary title="View Cart" onPress={() => router.push("/cart")} />
          <Field label="Seller inquiry" value={note} onChange={setNote} />
          <PhotoPicker photo={photo} onChange={setPhoto} onError={setNotice} />
          <Primary
            title="Contact seller"
            disabled={busy}
            onPress={() =>
              run(async () => {
                const c = await contact(p.business_id, "product", p.id);
                if (note.trim() || photo) {
                  const body = `Part inquiry: ${p.name}. ${note}`;
                  const messageId = await durableKey(
                    session.user.id,
                    "seller-inquiry",
                    { id: p.id, body, photo: photo?.name },
                  );
                  await rpc("ac_customer_send_message", {
                    p_id: messageId,
                    p_conversation: c,
                    p_body: body,
                  });
                  if (photo)
                    await uploadPhoto(
                      session.user.id,
                      "conversation",
                      c,
                      photo,
                      messageId,
                    );
                }
                if (note.trim() || photo)
                  await completeKey(session.user.id, "seller-inquiry", {
                    id: p.id,
                    body: `Part inquiry: ${p.name}. ${note}`,
                    photo: photo?.name,
                  });
                router.push({ pathname: "/chat", params: { id: c } });
              }, "")
            }
          />
        </>
      ) : (
        <Empty text="Product unavailable." />
      )}
    </Screen>
  );
}
