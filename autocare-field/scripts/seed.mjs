// Development-only fixtures. Run against a disposable Supabase project AFTER migrations.
import { createClient } from "@supabase/supabase-js";
const url = process.env.SUPABASE_URL,
  key = process.env.SUPABASE_SERVICE_ROLE_KEY,
  password = process.env.SEED_PASSWORD;
if (
  !url ||
  !key ||
  !password ||
  password.length < 12 ||
  process.env.ALLOW_DEVELOPMENT_SEED !== "yes"
)
  throw new Error(
    "Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SEED_PASSWORD (12+ chars), and ALLOW_DEVELOPMENT_SEED=yes. Use a disposable project.",
  );
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const root = createClient(url, key, options);
async function checked(result) {
  if (result.error) throw result.error;
  return result.data;
}
async function account(name, email) {
  const { user } = await checked(
    await root.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: name },
    }),
  );
  const client = createClient(url, key, options);
  await checked(await client.auth.signInWithPassword({ email, password }));
  return { id: user.id, client, email };
}
const admin = await account("Development Admin", "field-admin@autocare.test");
const customer = await account(
  "Development Customer",
  "field-customer@autocare.test",
);
const workers = [];
await checked(await root.from("platform_admins").insert({ user_id: admin.id }));
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nO8AAAAASUVORK5CYII=",
  "base64",
);
for (let i = 1; i <= 2; i++) {
  const worker = await account(
    "Development Mechanic " + i,
    `field-worker${i}@autocare.test`,
  );
  workers.push(worker);
  await checked(
    await worker.client.rpc("register_worker", {
      p_name: "Development Mechanic " + i,
      p_phone: "0712345678",
      p_city: "Dar es Salaam",
      p_area: "Mikocheni",
      p_roles: ["Mechanic"],
    }),
  );
  for (const kind of ["identity", "qualification"]) {
    const path = worker.id + "/DEVELOPMENT-FIXTURE-" + kind + ".png";
    await checked(
      await worker.client.storage
        .from("worker-documents")
        .upload(path, png, { contentType: "image/png" }),
    );
    await checked(
      await worker.client.rpc("add_worker_document", {
        p_kind: kind,
        p_path: path,
      }),
    );
  }
  await checked(
    await admin.client.rpc("review_worker", {
      p_worker: worker.id,
      p_approve: true,
      p_reason: "Development fixtures only",
      p_independent: true,
    }),
  );
  await checked(
    await worker.client.rpc("set_worker_availability", { p_online: true }),
  );
}
const [vehicle] = await checked(
  await customer.client
    .from("customer_vehicles")
    .insert({
      owner_id: customer.id,
      make: "Toyota",
      model: "RAV4",
      year: 2020,
      registration: "DEV 001",
      mileage_km: 65000,
    })
    .select(),
);
const [source] = await checked(
  await customer.client
    .from("emergency_requests")
    .insert({
      customer_id: customer.id,
      vehicle_id: vehicle.id,
      type: "Flat Tyre",
      location_text: "Development fixture · Mikocheni, Dar es Salaam",
      note: "Development job. No real emergency.",
    })
    .select(),
);
const job = await checked(
  await admin.client.rpc("create_field_job", {
    p_source: source.id,
    p_kind: "emergency",
    p_city: "Dar es Salaam",
    p_role: "Mechanic",
    p_fee: 5000000,
    p_share_bps: 8000,
  }),
);
const offers = [];
for (const worker of workers)
  offers.push(
    await checked(
      await admin.client.rpc("offer_field_job", {
        p_job: job,
        p_worker: worker.id,
        p_minutes: 30,
      }),
    ),
  );
console.log(
  JSON.stringify(
    {
      mode: "DEVELOPMENT ONLY — payments remain pending",
      accounts: [admin, customer, ...workers].map(({ id, email }) => ({
        id,
        email,
      })),
      job,
      offers,
    },
    null,
    2,
  ),
);
