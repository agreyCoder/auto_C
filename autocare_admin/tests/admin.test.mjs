import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
const db = new PGlite();
const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
await db.exec(
  `create publication supabase_realtime;create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}');create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;create function auth.role() returns text language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.role',true),''),'authenticated')$$;create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('aal',coalesce(nullif(current_setting('request.jwt.claim.aal',true),''),'aal1'))$$;grant usage on schema auth to authenticated,anon,service_role;grant execute on all functions in schema auth to authenticated,anon,service_role;create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text);alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select,insert on storage.objects to authenticated;`,
);
for (const folder of ["shared", "migrations"])
  for (const file of (
    await readdir(new URL("../supabase/" + folder + "/", import.meta.url))
  )
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    let sql = await readFile(
      new URL("../supabase/" + folder + "/" + file, import.meta.url),
      "utf8",
    );
    sql = sql.replace("create extension if not exists pgcrypto;", "");
    try {
      await db.exec(sql);
    } catch (e) {
      console.error(file, e.message);
      process.exit(1);
    }
  }
await db.exec(
  "grant usage on schema public to authenticated;grant select on all tables in schema public to authenticated;grant insert on quotation_requests to authenticated;grant select,insert,update,delete on public.profiles,public.businesses,public.business_members,public.customer_vehicles,public.bookings,public.emergency_requests,public.conversations,public.messages,public.payments,public.orders,public.notifications to authenticated;",
);
after(async () => {
  await db.close();
});

const superAdmin = id(1),
  verifier = id(2),
  finance = id(3),
  support = id(4),
  moderator = id(5),
  operations = id(6),
  customer = id(7),
  owner = id(8),
  worker = id(9),
  other = id(10),
  worker2 = id(11),
  business = id(20),
  service = id(21),
  vehicle = id(22),
  product = id(23),
  emergency = id(24);
await db.exec(
  `insert into auth.users(id,email,raw_user_meta_data) values ${[superAdmin, verifier, finance, support, moderator, operations, customer, owner, worker, other, worker2].map((u, i) => `('${u}','user${i + 1}@autocare.test','{"full_name":"Fixture ${i + 1}"}')`).join(",")};insert into platform_admins values('${superAdmin}');`,
);
for (const [u, role, perms] of [
  [verifier, "verification_officer", ["overview", "verification"]],
  [
    finance,
    "finance_administrator",
    ["overview", "finance", "reports", "audit"],
  ],
  [support, "customer_support", ["overview", "support", "bookings"]],
  [moderator, "marketplace_moderator", ["overview", "moderation"]],
  [
    operations,
    "administrator",
    ["overview", "dispatch", "bookings", "users.read", "reports", "audit"],
  ],
])
  await db.query(
    "insert into admin_role_assignments values($1,$2,$3,true,now())",
    [u, role, perms],
  );
async function root(sql, params = []) {
  await db.exec("reset role");
  await db.query(
    "select set_config('request.jwt.claim.role','authenticated',false)",
  );
  return db.query(sql, params);
}
async function as(user, sql, params = []) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
  await db.query(
    "select set_config('request.jwt.claim.role','authenticated',false)",
  );
  await db.exec("set role authenticated");
  return db.query(sql, params);
}
async function call(user, name, args) {
  return (
    await as(
      user,
      "select " +
        name +
        "(" +
        args.map((_, i) => "$" + (i + 1)).join(",") +
        ") as result",
      args,
    )
  ).rows[0].result;
}
async function act(user, action, args) {
  return call(user, "admin_action", [action, JSON.stringify(args)]);
}
async function serviceCall(name, args) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub','',false)");
  await db.query(
    "select set_config('request.jwt.claim.role','service_role',false)",
  );
  await db.exec("set role service_role");
  return (
    await db.query(
      "select " +
        name +
        "(" +
        args.map((_, i) => "$" + (i + 1)).join(",") +
        ") as result",
      args,
    )
  ).rows[0].result;
}
await call(owner, "provider_register", [
  business,
  "Fixture Garage",
  "Owner fixture",
  "0712345678",
  "user8@autocare.test",
  "Dar es Salaam",
  "Mikocheni fixture road",
  "Test only",
  "Dar",
  ["garage", "parts"],
]);
for (const kind of ["identity", "license", "address"]) {
  await as(owner, "insert into storage.objects(bucket_id,name) values($1,$2)", [
    "provider-verification",
    business + "/" + kind + ".pdf",
  ]);
  await call(owner, "provider_add_document", [
    business,
    kind,
    business + "/" + kind + ".pdf",
  ]);
}
await call(owner, "provider_submit", [business]);
await root(
  "insert into customer_vehicles(id,owner_id,make,model,year,registration) values($1,$2,$3,$4,2020,$5)",
  [vehicle, customer, "Toyota", "RAV4", "T FIXTURE"],
);
let booking, job, ticket, payout;
test("service role can bootstrap the initial administrator", async () => {
  const result = await root(
    "select has_table_privilege('service_role','public.platform_admins','INSERT') as allowed",
  );
  assert.equal(result.rows[0].allowed, true);
});
test("mobile accounts cannot see admin data or invoke operations", async () => {
  assert.equal(await call(customer, "admin_session", []), null);
  await assert.rejects(
    call(customer, "admin_list", ["users"]),
    /Permission denied/,
  );
  assert.equal(
    (await as(customer, "select * from admin_role_assignments")).rows.length,
    0,
  );
  await assert.rejects(
    act(customer, "admin_invite", {
      email: "x@test.co",
      role: "super_admin",
      permissions: ["*"],
      reason: "Fake escalation",
    }),
    /Permission denied/,
  );
});
test("verification officer approves submitted provider atomically and cannot operate finance", async () => {
  await assert.rejects(
    act(verifier, "commission", {
      id: business,
      bps: 0,
      reason: "Not allowed",
    }),
    /Permission denied/,
  );
  await assert.rejects(
    call(verifier, "provider_create_payout", [business, "FORGED"]),
    /Administrator/,
  );
  await act(verifier, "verify", {
    kind: "provider",
    id: business,
    decision: "approved",
    reason: "Documents checked",
    capabilities: ["garage", "parts"],
  });
  const b = (await root("select * from businesses where id=$1", [business]))
    .rows[0];
  assert.equal(b.verification_status, "approved");
  await assert.rejects(
    act(verifier, "verify", {
      kind: "provider",
      id: business,
      decision: "approved",
      reason: "Duplicate review",
      capabilities: ["garage"],
    }),
    /no longer pending/,
  );
  assert.equal(
    (
      await root("select * from verification_decisions where target_id=$1", [
        business,
      ])
    ).rows.length,
    1,
  );
  assert.equal(
    (
      await as(
        verifier,
        "select * from storage.objects where bucket_id='provider-verification'",
      )
    ).rows.length,
    3,
  );
  assert.equal(
    (
      await as(
        support,
        "select * from storage.objects where bucket_id='provider-verification'",
      )
    ).rows.length,
    0,
  );
});
test("role-bound reads, search and pagination are enforced at the database", async () => {
  for (const [u, k] of [
    [verifier, "providers"],
    [verifier, "workers"],
    [operations, "users"],
    [operations, "bookings"],
    [operations, "orders"],
    [operations, "emergencies"],
    [moderator, "listings"],
    [finance, "payments"],
    [finance, "payouts"],
    [support, "tickets"],
    [finance, "exceptions"],
    [superAdmin, "audit"],
    [superAdmin, "admins"],
  ]) {
    const r = await call(u, "admin_list", [k, "", "", 0]);
    assert.ok(Array.isArray(r.rows));
    assert.ok(Number(r.total) >= 0);
  }
  await assert.rejects(
    call(support, "admin_list", ["payments"]),
    /Permission denied/,
  );
  const overview = await call(support, "admin_overview", [
    "2026-01-01",
    "2026-12-31",
  ]);
  assert.equal(overview.revenue, null);
});
test("booking override enforces transitions and retains agreed price", async () => {
  await call(owner, "provider_save_service", [
    service,
    business,
    "Oil change",
    "",
    1000000,
    60,
    null,
    "Dar",
    true,
  ]);
  booking = await call(customer, "request_booking", [
    vehicle,
    service,
    new Date(Date.now() + 86400000).toISOString(),
    "Check vehicle",
    id(30),
  ]);
  await call(owner, "provider_booking_action", [booking, "accepted", "", null]);
  const original = (
    await root("select agreed_minor from bookings where id=$1", [booking])
  ).rows[0].agreed_minor;
  await assert.rejects(
    act(operations, "booking_override", {
      id: booking,
      status: "completed",
      reason: "Invalid force complete",
    }),
    /permitted transition/,
  );
  await act(operations, "booking_override", {
    id: booking,
    status: "cancelled",
    reason: "Customer requested cancellation",
  });
  assert.equal(
    (await root("select agreed_minor from bookings where id=$1", [booking]))
      .rows[0].agreed_minor,
    original,
  );
  await assert.rejects(
    act(operations, "booking_override", {
      id: booking,
      status: "cancelled",
      reason: "Duplicate",
    }),
    /unavailable/,
  );
});
async function registerWorker(u) {
  await call(u, "register_worker", [
    "Worker fixture",
    "0712345678",
    "Dar es Salaam",
    "Mikocheni",
    ["Mechanic"],
    "",
    "",
  ]);
  for (const kind of ["identity", "qualification"]) {
    await as(u, "insert into storage.objects(bucket_id,name) values($1,$2)", [
      "worker-documents",
      u + "/" + kind + ".pdf",
    ]);
    await call(u, "add_worker_document", [kind, u + "/" + kind + ".pdf"]);
  }
  await call(u, "submit_worker_review", []);
  await act(verifier, "verify", {
    kind: "worker",
    id: u,
    decision: "approved",
    reason: "Worker documents reviewed",
    independent: true,
  });
  await call(u, "set_worker_availability", [true]);
}
test("emergency dispatch reuses exclusive offers and prevents a second acceptance", async () => {
  await registerWorker(worker);
  await registerWorker(worker2);
  await root(
    "insert into emergency_requests(id,customer_id,vehicle_id,type,location_text) values($1,$2,$3,$4,$5)",
    [emergency, customer, vehicle, "Flat Tyre", "Mikocheni"],
  );
  job = (
    await act(operations, "dispatch_create", {
      id: emergency,
      city: "Dar es Salaam",
      role: "Mechanic",
      fee_minor: 1000000,
      share_bps: 8000,
    })
  ).job_id;
  const candidates = await call(operations, "admin_workers", [job]);
  assert.equal(candidates.length, 2);
  const a = (
      await act(operations, "dispatch_offer", {
        id: job,
        worker_id: worker,
        minutes: 5,
      })
    ).offer_id,
    b = (
      await act(operations, "dispatch_offer", {
        id: job,
        worker_id: worker2,
        minutes: 5,
      })
    ).offer_id;
  assert.equal(await call(worker, "accept_job_offer", [a]), job);
  await assert.rejects(
    call(worker2, "accept_job_offer", [b]),
    /expired|unavailable|taken/,
  );
  await assert.rejects(
    act(operations, "dispatch_reassign", { id: job, reason: "" }),
    /reason/,
  );
  await act(operations, "dispatch_reassign", {
    id: job,
    reason: "Worker requested a replacement",
  });
  assert.equal(
    (await root("select worker_id from job_assignments where id=$1", [job]))
      .rows[0].worker_id,
    null,
  );
});
test("moderation records history and requires approved seller capability", async () => {
  await call(owner, "provider_save_product", [
    product,
    business,
    "Brake pads",
    "Fixture",
    "P1",
    "",
    "Test",
    500000,
    5,
    "new",
    2,
    false,
    "[]",
  ]);
  await act(moderator, "moderate", {
    id: product,
    kind: "product",
    decision: "published",
    reason: "Listing reviewed",
  });
  await act(moderator, "moderate", {
    id: product,
    kind: "product",
    decision: "removed",
    reason: "Misleading condition",
  });
  assert.equal(
    (await root("select status from products where id=$1", [product])).rows[0]
      .status,
    "removed",
  );
  assert.equal(
    (await call(moderator, "admin_listing_detail", ["product", product]))
      .history.length,
    2,
  );
  await assert.rejects(
    act(support, "moderate", {
      id: product,
      kind: "product",
      decision: "published",
      reason: "Not permitted",
    }),
    /Permission denied/,
  );
});
test("support notes stay private and resolution preserves the transaction", async () => {
  ticket = await call(customer, "customer_support_ticket", [
    "Wrong service charge",
    "Please review this booking",
    booking,
    null,
  ]);
  await act(support, "ticket_message", {
    id: ticket,
    body: "Private escalation note",
    internal: true,
  });
  await act(support, "ticket_message", {
    id: ticket,
    body: "We are reviewing this request",
    internal: false,
  });
  assert.equal(
    (
      await as(
        customer,
        "select * from support_internal_notes where ticket_id=$1",
        [ticket],
      )
    ).rows.length,
    0,
  );
  assert.equal(
    (
      await as(
        customer,
        "select * from support_ticket_messages where ticket_id=$1",
        [ticket],
      )
    ).rows.length,
    2,
  );
  await assert.rejects(
    act(support, "payout_create", {
      id: business,
      kind: "business",
      reference: "FORGED",
      reason: "Fake transfer",
    }),
    /Permission denied/,
  );
  await act(support, "ticket_update", {
    id: ticket,
    status: "resolved",
    priority: "normal",
    assigned_to: support,
    reason: "Customer explanation accepted",
    adjustment_minor: 0,
  });
  assert.equal(
    (await root("select status from bookings where id=$1", [booking])).rows[0]
      .status,
    "cancelled",
  );
  assert.equal(
    (
      await root("select * from dispute_resolutions where ticket_id=$1", [
        ticket,
      ])
    ).rows.length,
    1,
  );
});
test("gateway receipts enforce exact money, idempotency and payout approval", async () => {
  const b = await call(customer, "request_booking", [
    vehicle,
    service,
    new Date(Date.now() + 86400000).toISOString(),
    "Finance fixture",
    id(40),
  ]);
  for (const status of ["accepted", "in_progress", "completion_pending"])
    await call(owner, "provider_booking_action", [b, status, "", null]);
  await call(customer, "customer_confirm_booking", [b]);
  await assert.rejects(
    call(finance, "provider_record_payment", [
      "booking",
      b,
      "verified",
      "UNTRUSTED",
    ]),
    /receipt/,
  );
  await assert.rejects(
    serviceCall("admin_ingest_payment", [
      "booking",
      b,
      1,
      "TZS",
      "verified",
      "WRONG-AMOUNT",
    ]),
    /does not match/,
  );
  await serviceCall("admin_ingest_payment", [
    "booking",
    b,
    1000000,
    "TZS",
    "verified",
    "GATEWAY-PAY-001",
  ]);
  await serviceCall("admin_ingest_payment", [
    "booking",
    b,
    1000000,
    "TZS",
    "verified",
    "GATEWAY-PAY-001",
  ]);
  assert.equal(
    (
      await root(
        "select count(*) from business_earnings where business_id=$1",
        [business],
      )
    ).rows[0].count,
    1,
  );
  payout = (
    await act(finance, "payout_create", {
      id: business,
      kind: "business",
      reference: "PAYOUT-001",
      reason: "Reconciled earnings",
    })
  ).payout_id;
  await assert.rejects(
    call(finance, "provider_settle_payout", [payout, "FAKE", true]),
    /receipt|approval/,
  );
  await assert.rejects(
    serviceCall("admin_ingest_settlement", [
      "business",
      payout,
      900000,
      "TZS",
      "SETTLEMENT-001",
    ]),
    /Approved/,
  );
  await act(finance, "payout_approve", {
    id: payout,
    kind: "business",
    reason: "Checked invoice and beneficiary",
  });
  await serviceCall("admin_ingest_settlement", [
    "business",
    payout,
    900000,
    "TZS",
    "SETTLEMENT-001",
  ]);
  await serviceCall("admin_ingest_settlement", [
    "business",
    payout,
    900000,
    "TZS",
    "SETTLEMENT-001",
  ]);
  assert.equal(
    (await root("select status from business_payouts where id=$1", [payout]))
      .rows[0].status,
    "paid",
  );
  const stats = await call(finance, "admin_finance", [
    "2026-01-01",
    "2026-12-31",
  ]);
  assert.equal(Number(stats.gross), 1000000);
  assert.equal(Number(stats.fees), 100000);
});
test("suspension blocks old mobile functions and preserves historical rows", async () => {
  await act(superAdmin, "suspend", {
    id: other,
    suspended: true,
    reason: "Fraud review",
  });
  await assert.rejects(
    call(other, "request_booking", [
      vehicle,
      service,
      new Date(Date.now() + 86400000).toISOString(),
      "Bad request",
      id(50),
    ]),
    /suspended/,
  );
  assert.equal(
    (await root("select * from profiles where id=$1", [other])).rows.length,
    1,
  );
  await act(superAdmin, "suspend", {
    id: other,
    suspended: false,
    reason: "Review completed",
  });
});
test("MFA enforcement applies to database operations and the admin session still exposes setup state", async () => {
  await assert.rejects(
    act(superAdmin, "setting", {
      key: "security",
      value: { enforce_mfa: true },
      reason: "Enforce MFA",
    }),
    /Verify your MFA/,
  );
  await db.query("select set_config('request.jwt.claim.aal','aal2',false)");
  await act(superAdmin, "setting", {
    key: "security",
    value: { enforce_mfa: true },
    reason: "Factor verified, enforce MFA",
  });
  await db.query("select set_config('request.jwt.claim.aal','aal1',false)");
  assert.equal((await call(verifier, "admin_session", [])).mfa_required, true);
  await assert.rejects(
    call(verifier, "admin_list", ["providers"]),
    /Permission denied/,
  );
  await db.query("select set_config('request.jwt.claim.aal','aal2',false)");
  await act(superAdmin, "setting", {
    key: "security",
    value: { enforce_mfa: false },
    reason: "Disable for fixture remainder",
  });
  await db.query("select set_config('request.jwt.claim.aal','aal1',false)");
});
test("administrator invitations are email bound; audits are generated and immutable", async () => {
  const result = await act(superAdmin, "admin_invite", {
    email: "user10@autocare.test",
    role: "verification_officer",
    permissions: ["overview", "verification"],
    reason: "New verification colleague",
  });
  await assert.rejects(
    call(customer, "admin_accept_invite", [result.token]),
    /email/,
  );
  await call(other, "admin_accept_invite", [result.token]);
  assert.equal(
    (await call(other, "admin_session", [])).role,
    "verification_officer",
  );
  await assert.rejects(
    act(superAdmin, "admin_role", {
      id: other,
      role: "verification_officer",
      permissions: ["finance"],
      active: true,
      reason: "Excessive grant",
    }),
    /excessive/,
  );
  const rows = (await call(superAdmin, "admin_list", ["audit"])).rows;
  assert.ok(rows.some((r) => r.action === "admin_verify"));
  await assert.rejects(
    as(customer, "update audit_events set action=$1", ["tampered"]),
    /permission/,
  );
});
