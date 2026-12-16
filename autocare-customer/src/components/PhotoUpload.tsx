import React, { useEffect, useState } from "react";
import { Image, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { randomUUID } from "expo-crypto";
import { db, rpc } from "../lib/backend";
import { d, Primary, Tap } from "./design";
import { signedPhoto } from "../lib/customer";
export type PickedPhoto = { base64: string; mime: string; name: string };
export async function pickPhoto(): Promise<PickedPhoto | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    base64: true,
    quality: 0.8,
    allowsEditing: false,
  });
  if (result.canceled) return null;
  const p = result.assets[0];
  if (!p.base64) throw Error("Could not read photo. Try another image.");
  const mime = p.base64.startsWith("/9j/")
    ? "image/jpeg"
    : p.base64.startsWith("iVBOR")
      ? "image/png"
      : p.base64.startsWith("UklGR")
        ? "image/webp"
        : (p.mimeType ?? "image/jpeg");
  if (!["image/jpeg", "image/png", "image/webp"].includes(mime))
    throw Error("Use JPEG, PNG or WebP.");
  if ((p.base64.length * 3) / 4 > 8388608)
    throw Error("Photo must be smaller than 8 MB.");
  return { base64: p.base64, mime, name: p.fileName ?? "Photo" };
}
export function decodeBase64(base64: string) {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const clean = base64.replace(/=+$/, "");
  const bytes = [];
  let buffer = 0,
    bits = 0;
  for (const c of clean) {
    buffer = (buffer << 6) | chars.indexOf(c);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 255);
    }
  }
  return new Uint8Array(bytes).buffer;
}
export async function uploadPhoto(
  uid: string,
  scope: string,
  target: string,
  photo: PickedPhoto,
  messageId?: string,
) {
  const extension =
    photo.mime === "image/png"
      ? "png"
      : photo.mime === "image/webp"
        ? "webp"
        : "jpg";
  const objectPath =
    scope === "conversation"
      ? `${target}/${uid}/${randomUUID()}.${extension}`
      : `${uid}/${scope}/${target}/${randomUUID()}.${extension}`;
  const bucket =
    scope === "conversation" ? "provider-attachments" : "ac-customer-media";
  const { error } = await db.storage
    .from(bucket)
    .upload(objectPath, decodeBase64(photo.base64), {
      contentType: photo.mime,
      upsert: false,
    });
  if (error) throw error;
  try {
    if (scope === "conversation")
      await rpc("provider_add_attachment", {
        p_message: messageId,
        p_path: objectPath,
      });
    else
      await rpc("ac_customer_register_media", {
        p_scope: scope,
        p_target: target,
        p_path: objectPath,
      });
  } catch (e) {
    await db.storage.from(bucket).remove([objectPath]);
    throw e;
  }
  return objectPath;
}
export function PhotoPicker({
  photo,
  onChange,
  onError,
}: {
  photo: PickedPhoto | null;
  onChange: (photo: PickedPhoto | null) => void;
  onError: (s: string) => void;
}) {
  return (
    <View style={{ gap: 10 }}>
      {photo && (
        <>
          <Image
            source={{ uri: `data:${photo.mime};base64,${photo.base64}` }}
            style={{ height: 130, width: "100%", borderRadius: 12 }}
            resizeMode="contain"
          />
          <Tap label="Remove photo" onPress={() => onChange(null)}>
            <Text style={d.link}>Remove photo</Text>
          </Tap>
        </>
      )}
      <Primary
        title={photo ? "Change photo" : "Attach photo (optional)"}
        onPress={() =>
          void pickPhoto()
            .then(onChange)
            .catch((e) => onError(e.message))
        }
      />
    </View>
  );
}
export function PrivatePhoto({
  path,
  bucket = "ac-customer-media",
}: {
  path: string;
  bucket?: string;
}) {
  const [url, setUrl] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    signedPhoto(bucket, path)
      .then((url) => {
        if (active) setUrl(url);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [path, bucket]);
  return url ? (
    <Image
      source={{ uri: url }}
      style={{ width: "100%", height: 180, borderRadius: 12 }}
      resizeMode="contain"
    />
  ) : (
    <Text style={d.small}>{error || "Loading photo..."}</Text>
  );
}
