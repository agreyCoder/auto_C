import { useEffect, useState } from "react";
import { db, Row } from "./backend";
import { useData } from "./useData";
export function useProductPhotos(enabled: boolean) {
  const images = useData("product_images", {}, "created_at", enabled);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const key = JSON.stringify(
    images.data.map((x) => [x.product_id, x.object_path]),
  );
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    async function load() {
      const result: Record<string, string> = {};
      for (const [id, objectPath] of JSON.parse(key)) {
        if (result[id]) continue;
        const { data, error } = await db.storage
          .from("provider-products")
          .createSignedUrl(objectPath, 3600);
        if (!error && data) result[id] = data.signedUrl;
      }
      if (active) setPhotos(result);
    }
    void load();
    return () => {
      active = false;
    };
  }, [key, enabled]);
  return photos;
}
export function openingHours(
  hours: Row[],
  businessId: string,
): (Row & { isOpen: boolean }) | null {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Dar_es_Salaam",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "";
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(
    part("weekday"),
  );
  const h = hours.find((h) => h.business_id === businessId && h.day === day);
  if (!h) return null;
  const time = part("hour") + ":" + part("minute");
  return { ...h, isOpen: !h.closed && time >= h.opens && time < h.closes };
}
export function distanceKm(
  origin: { latitude: number; longitude: number } | null,
  b: Row,
) {
  if (!origin || !Number.isFinite(b.latitude) || !Number.isFinite(b.longitude))
    return null;
  const rad = (n: number) => (n * Math.PI) / 180;
  const a =
    Math.sin(rad(b.latitude - origin.latitude) / 2) ** 2 +
    Math.cos(rad(origin.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.sin(rad(b.longitude - origin.longitude) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
