import { createClient } from "@supabase/supabase-js";
export const configured =
  !!import.meta.env.VITE_SUPABASE_URL &&
  !!import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const db = createClient(
  import.meta.env.VITE_SUPABASE_URL || "https://placeholder.supabase.co",
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "configure-publishable-key",
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: "pkce",
    },
  },
);
export type Row = Record<string, unknown>;
export type ListResult = { rows: Row[]; total: number };
export async function rpc<T>(name: string, args: Row = {}): Promise<T> {
  const { data, error } = await db.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}
export async function action(name: string, args: Row) {
  if (!configured)
    throw new Error("Configure the existing shared Supabase project first.");
  const { data, error } = await db.functions.invoke("admin-action", {
    body: { action: name, args },
  });
  if (error) {
    const context = error.context;
    if (context instanceof Response) {
      const body = await context.json().catch(() => null);
      throw new Error(body?.error || error.message);
    }
    if (error.name === "FunctionsFetchError") {
      throw new Error(
        "Could not reach the admin-action Edge Function. Check your network, that the function is deployed, and that this frontend's exact origin is included in ADMIN_ALLOWED_ORIGINS.",
      );
    }
    throw error;
  }
  if (data?.error) throw new Error(data.error);
  return data as Row;
}
export async function signed(bucket: string, path: string) {
  const { data, error } = await db.storage
    .from(bucket)
    .createSignedUrl(path, 90);
  if (error) throw error;
  return data.signedUrl;
}
export const text = (v: unknown) =>
  v == null ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v);
export const when = (v: unknown) =>
  v
    ? new Date(String(v)).toLocaleString("en-TZ", {
        timeZone: "Africa/Dar_es_Salaam",
      })
    : "—";
export const ref = (v: unknown) => text(v).slice(0, 8);

let channelSequence = 0;
export const channelName = (name: string) =>
  `${name}-${Date.now()}-${++channelSequence}`;
