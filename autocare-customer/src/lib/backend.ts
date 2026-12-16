import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, processLock } from "@supabase/supabase-js";
import { AppState, Platform } from "react-native";
export const configured =
  !!process.env.EXPO_PUBLIC_SUPABASE_URL &&
  !!process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const db = createClient(
  process.env.EXPO_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co",
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "configure-me",
  {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      lock: processLock,
    },
  },
);
if (Platform.OS !== "web")
  AppState.addEventListener("change", (state) => {
    if (state === "active") db.auth.startAutoRefresh();
    else db.auth.stopAutoRefresh();
  });
export type Row = Record<string, any>;
export async function rows(
  table: string,
  filters: Record<string, unknown> = {},
  order = "created_at",
  offset = 0,
  limit = 50,
): Promise<Row[]> {
  if (
    "__search" in filters &&
    [
      "products",
      "services",
      "businesses",
      "car_listings",
      "driver_offers",
    ].includes(table)
  ) {
    const { data, error } = await db.rpc("ac_customer_catalog", {
      p_kind: table,
      p_search: String(filters.__search ?? ""),
      p_offset: offset,
      p_limit: limit,
    });
    if (error) throw error;
    return data ?? [];
  }
  if (table === "rental_vehicles" && "__start" in filters) {
    const { data, error } = await db.rpc("ac_customer_rental_catalog", {
      p_search: filters.__search,
      p_start: filters.__start,
      p_end: filters.__end,
      p_offset: offset,
      p_limit: limit,
    });
    if (error) throw error;
    return data ?? [];
  }
  let query = db.from(table).select("*");
  for (const [k, v] of Object.entries(filters)) query = query.eq(k, v);
  if (order) query = query.order(order, { ascending: false });
  const { data, error } = await query.range(offset, offset + limit - 1);
  if (error) throw error;
  return data || [];
}
export async function insert(table: string, value: Row) {
  const { error } = await db.from(table).insert(value);
  if (error) throw error;
}
export async function update(table: string, id: string, value: Row) {
  const { error } = await db.from(table).update(value).eq("id", id);
  if (error) throw error;
}
export async function rpc(name: string, args: Row) {
  const { data, error } = await db.rpc(name, args);
  if (error) throw error;
  return data;
}
export const money = (value: number) =>
  "TSh " +
  (Number(value) / 100).toLocaleString("en-TZ", { maximumFractionDigits: 2 });
export const future = () => new Date(Date.now() + 86400000).toISOString();
export function date(value: string) {
  const d = new Date(value);
  if (!Number.isFinite(d.getTime()))
    throw new Error("Enter a valid ISO date and time");
  return d.toISOString();
}
