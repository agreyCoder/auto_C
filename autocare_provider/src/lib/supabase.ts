import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, processLock } from "@supabase/supabase-js";
import { AppState, Platform } from "react-native";
import "react-native-url-polyfill/auto";
export const configured = Boolean(
  process.env.EXPO_PUBLIC_SUPABASE_URL &&
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);
export const supabase = createClient(
  process.env.EXPO_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co",
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    "configure-publishable-key",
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
    if (state === "active") supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
export async function query<T>(
  table: string,
  filters: Record<string, unknown> = {},
  offset = 0,
  limit = 30,
  order = "created_at",
): Promise<T[]> {
  let q = supabase.from(table).select("*");
  for (const [k, v] of Object.entries(filters)) q = q.eq(k, v);
  if (order) q = q.order(order, { ascending: false });
  const { data, error } = await q.range(offset, offset + limit - 1);
  if (error) throw error;
  return (data || []) as T[];
}
export async function rpc<T = void>(
  name: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data as T;
}
export async function signed(bucket: string, path: string) {
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, 60);
  if (error) throw error;
  return data.signedUrl;
}
export async function upload(
  bucket: string,
  path: string,
  uri: string,
  mime: string,
) {
  const response = await fetch(uri);
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength > 10 * 1024 * 1024)
    throw new Error("File must be under 10 MB");
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, bytes, { contentType: mime, upsert: false });
  if (error) throw error;
  return path;
}
