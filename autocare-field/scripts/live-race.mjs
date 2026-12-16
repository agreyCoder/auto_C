// Optional actual network race: use two seed workers and fresh unaccepted offer IDs.
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
const env = process.env;
for (const key of [
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "SEED_PASSWORD",
  "OFFER_A",
  "OFFER_B",
])
  if (!env[key]) throw new Error("Missing " + key);
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const a = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, opts),
  b = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, opts);
for (const [client, email] of [
  [a, "field-worker1@autocare.test"],
  [b, "field-worker2@autocare.test"],
]) {
  const { error } = await client.auth.signInWithPassword({
    email,
    password: env.SEED_PASSWORD,
  });
  if (error) throw error;
}
const results = await Promise.all([
  a.rpc("accept_job_offer", { p_offer: env.OFFER_A }),
  b.rpc("accept_job_offer", { p_offer: env.OFFER_B }),
]);
assert.equal(
  results.filter((r) => !r.error).length,
  1,
  "Exactly one worker must win",
);
console.log("Network race passed: one winner, one rejected offer.");
