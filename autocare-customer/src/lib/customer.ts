import { useCallback, useEffect, useState, useRef } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { randomUUID } from "expo-crypto";
import { db, Row, rpc } from "./backend";
const keyLocks = new Map<string, Promise<string>>();
export async function durableKey(uid: string, kind: string, payload: unknown) {
  const name = `ac-retry:${uid}:${kind}:${JSON.stringify(payload)}`;
  let pending = keyLocks.get(name);
  if (!pending) {
    pending = (async () => {
      const old = await AsyncStorage.getItem(name);
      if (old) return old;
      const key = randomUUID();
      await AsyncStorage.setItem(name, key);
      return key;
    })();
    keyLocks.set(name, pending);
  }
  try {
    return await pending;
  } finally {
    keyLocks.delete(name);
  }
}

export async function completeKey(uid: string, kind: string, payload: unknown) {
  await AsyncStorage.removeItem(
    `ac-retry:${uid}:${kind}:${JSON.stringify(payload)}`,
  );
}
export async function customerRequest(
  uid: string,
  kind: string,
  payload: Row,
  retainKey = false,
) {
  const result = await rpc("ac_customer_request", {
    p_kind: kind,
    p_key: await durableKey(uid, kind, payload),
    p_data: payload,
  });
  if (!retainKey) await completeKey(uid, kind, payload);
  return result;
}

export async function contact(
  business: string,
  kind?: string,
  target?: string,
) {
  return rpc("ac_customer_contact", {
    p_business: business,
    p_kind: kind ?? null,
    p_target: target ?? null,
  });
}
export function useRpc<T = Row>(name: string, args: Row, enabled = true) {
  const key = JSON.stringify(args);
  const [result, setResult] = useState<{
    key: string;
    data: T | null;
    error: string;
  }>({ key: "", data: null, error: "" });
  const reload = useCallback(async () => {
    if (!enabled) return;
    try {
      const data = await rpc(name, JSON.parse(key));
      setResult({ key, data, error: "" });
    } catch (e) {
      setResult({ key, data: null, error: (e as Error).message });
    }
  }, [name, key, enabled]);
  useEffect(() => {
    let active = true;
    if (enabled)
      rpc(name, JSON.parse(key))
        .then((data) => {
          if (active) setResult({ key, data, error: "" });
        })
        .catch((e) => {
          if (active) setResult({ key, data: null, error: e.message });
        });
    return () => {
      active = false;
    };
  }, [name, key, enabled]);
  return {
    data: result.key === key ? result.data : null,
    error: result.key === key ? result.error : "",
    loading: enabled && result.key !== key,
    reload,
  };
}
export function useAction() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  async function run(
    fn: () => Promise<unknown>,
    message = "Saved successfully",
  ) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice("");
    try {
      await fn();
      setNotice(message);
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { busy, notice, setNotice, run };
}
export async function signedPhoto(bucket: string, path: string) {
  const { data, error } = await db.storage
    .from(bucket)
    .createSignedUrl(path, 900);
  if (error) throw error;
  return data.signedUrl;
}
export function exactMinor(value: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(value.trim()))
    throw Error("Enter a valid non-negative TSh amount.");
  const [whole, fraction = ""] = value.trim().split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(amount) || amount > 100000000000)
    throw Error("Amount is too large.");
  return amount;
}

export async function signOutCustomer() {
  const { data } = await db.auth.getSession();
  const uid = data.session?.user.id;
  if (uid) {
    const token = await AsyncStorage.getItem("ac-push-token:" + uid);
    if (token) {
      await db
        .from("ac_customer_push_tokens")
        .delete()
        .eq("user_id", uid)
        .eq("token", token);
      await AsyncStorage.removeItem("ac-push-token:" + uid);
    }
  }
  const { error } = await db.auth.signOut();
  if (error) throw error;
}
