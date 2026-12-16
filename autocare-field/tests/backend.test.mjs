import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
const db = new PGlite();
const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
await db.exec(
  `create publication supabase_realtime;create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,raw_user_meta_data jsonb default '{}');create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;create function auth.role() returns text language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.role',true),''),'authenticated')$$;grant usage on schema auth to authenticated,anon,service_role;grant execute on all functions in schema auth to authenticated,anon,service_role;create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text);alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select,insert on storage.objects to authenticated;`,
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
  "grant usage on schema public to authenticated;grant select,insert,update,delete on public.profiles,public.businesses,public.business_members,public.customer_vehicles,public.bookings,public.emergency_requests,public.conversations,public.messages,public.payments,public.orders,public.notifications to authenticated;",
);
const admin = id(1),
  customer = id(2),
  a = id(3),
  b = id(4),
  unapproved = id(5),
  vehicle = id(6),
  emergency = id(7);
await db.exec(
  `insert into auth.users(id) values('${admin}'),('${customer}'),('${a}'),('${b}'),('${unapproved}');insert into platform_admins values('${admin}');insert into customer_vehicles(id,owner_id,make,model,year,registration) values('${vehicle}','${customer}','Toyota','RAV4',2020,'T 123 ABC');insert into emergency_requests(id,customer_id,vehicle_id,type,location_text) values('${emergency}','${customer}','${vehicle}','Flat Tyre','Mikocheni, Dar es Salaam');`,
);
async function as(user, sql, params = []) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
  await db.exec("set role authenticated");
  return db.query(sql, params);
}
async function call(user, name, args) {
  return (
    await as(
      user,
      "select public." +
        name +
        "(" +
        args.map((_, i) => "$" + (i + 1)).join(",") +
        ") as result",
      args,
    )
  ).rows[0].result;
}
async function setup(user) {
  await call(user, "register_worker", [
    "Juma Worker",
    "0712345678",
    "Dar es Salaam",
    "Mikocheni",
    ["Mechanic"],
    "",
    "",
  ]);
  await as(
    user,
    `insert into storage.objects(bucket_id,name) values('worker-documents','${user}/identity.pdf'),('worker-documents','${user}/qualification.pdf')`,
  );
  await call(user, "add_worker_document", ["identity", user + "/identity.pdf"]);
  await call(user, "add_worker_document", [
    "qualification",
    user + "/qualification.pdf",
  ]);
  await call(user, "submit_worker_review", []);
}
await setup(a);
await setup(b);
await setup(unapproved);
await call(admin, "review_worker", [a, true, "", true]);
await call(admin, "review_worker", [b, true, "", true]);
await call(a, "set_worker_availability", [true]);
await call(b, "set_worker_availability", [true]);
let job, offerA, offerB;
test("workers cannot approve themselves or go online before approval", async () => {
  await assert.rejects(
    call(a, "review_worker", [a, true, "", true]),
    /Administrator/,
  );
  await assert.rejects(
    call(unapproved, "set_worker_availability", [true]),
    /Approval/,
  );
  await assert.rejects(
    as(
      a,
      `update field_worker_profiles set verification_status='approved' where worker_id='${a}'`,
    ),
    /permission denied/,
  );
});
test("documents and earnings are isolated by account", async () => {
  assert.equal(
    (await as(b, `select * from worker_documents where worker_id='${a}'`)).rows
      .length,
    0,
  );
  assert.equal(
    (
      await as(
        b,
        `select * from storage.objects where name='${a}/identity.pdf'`,
      )
    ).rows.length,
    0,
  );
  await assert.rejects(
    as(
      b,
      `insert into storage.objects(bucket_id,name) values('worker-documents','${a}/stolen.pdf')`,
    ),
    /row-level security/,
  );
});
test("exclusive acceptance, sanitized offers, and access isolation", async () => {
  job = await call(admin, "create_field_job", [
    emergency,
    "emergency",
    "Dar es Salaam",
    "Mechanic",
    5000000,
    8000,
    null,
  ]);
  offerA = await call(admin, "offer_field_job", [job, a, 5]);
  offerB = await call(admin, "offer_field_job", [job, b, 5]);
  assert.equal(
    (await as(b, `select * from job_assignments where id='${job}'`)).rows
      .length,
    0,
  );
  await assert.rejects(call(b, "job_contact", [job]), /Accepted assignment/);
  await call(a, "set_worker_availability", [false]);
  await assert.rejects(call(a, "accept_job_offer", [offerA]), /offline/);
  await call(a, "set_worker_availability", [true]);
  assert.equal(await call(a, "accept_job_offer", [offerA]), job);
  assert.equal(await call(a, "accept_job_offer", [offerA]), job);
  await assert.rejects(
    call(b, "accept_job_offer", [offerB]),
    /expired|unavailable/,
  );
  assert.equal(
    (await as(b, `select * from job_assignments where id='${job}'`)).rows
      .length,
    0,
  );
  assert.equal(
    (await as(a, `select * from job_assignments where id='${job}'`)).rows
      .length,
    1,
  );
  assert.equal(
    (await as(a, "select * from job_contact($1)", [job])).rows[0].vehicle,
    "Toyota RAV4 · T 123 ABC",
  );
});
test("status enforcement, GPS/manual evidence, and idempotent notes", async () => {
  await assert.rejects(
    call(a, "transition_field_job", [
      job,
      "work_completed",
      "done",
      null,
      null,
    ]),
    /Invalid|Finish checklist/,
  );
  await call(a, "transition_field_job", [job, "en_route", "", null, null]);
  await assert.rejects(
    call(a, "transition_field_job", [job, "arrived", "", null, null]),
    /Manual arrival/,
  );
  await call(a, "transition_field_job", [
    job,
    "arrived",
    "GPS denied, customer verified",
    null,
    null,
  ]);
  assert.equal((await as(a,"select manual_reason,verified_at from job_arrival_evidence where job_id=$1",[job])).rows[0].verified_at,null);
  await assert.rejects(call(a,"verify_field_arrival",[job,"I verify myself"]),/verification required/);
  await call(customer,"verify_field_arrival",[job,"Worker arrival confirmed"]);
  await assert.rejects(call(customer,"verify_field_arrival",[job,"Repeated verification"]),/already verified/);
  assert.equal((await as(b,"select * from job_arrival_evidence where job_id=$1",[job])).rows.length,0);
  await call(a, "transition_field_job", [job, "in_progress", "", null, null]);
  const conversation = (
    await as(a, "select id from conversations where job_id=$1", [job])
  ).rows[0].id;
  const retryMessage=id(800);
  await call(a,"send_field_message",[retryMessage,conversation,"Retry-safe message",null]);
  await call(a,"send_field_message",[retryMessage,conversation,"Retry-safe message",null]);
  await assert.rejects(call(a,"send_field_message",[retryMessage,conversation,"Changed payload",null]),/Conflicting/);
  await assert.rejects(call(b,"send_field_message",[id(801),conversation,"Intrusion",null]),/denied/);
  await call(customer,"mark_job_messages_read",[conversation]);
  await as(
    a,
    "insert into messages(conversation_id,sender_id,body) values($1,$2,$3)",
    [conversation, a, "On my way"],
  );
  assert.equal(
    Number(await call(customer, "job_unread_count", [conversation])),
    1,
  );
  await assert.rejects(
    as(
      b,
      "insert into messages(conversation_id,sender_id,body) values($1,$2,$3)",
      [conversation, b, "Intrusion"],
    ),
    /row-level security/,
  );
  assert.equal(
    (
      await as(b, "select * from messages where conversation_id=$1", [
        conversation,
      ])
    ).rows.length,
    0,
  );
  await call(customer, "mark_job_messages_read", [conversation]);
  assert.equal(
    Number(await call(customer, "job_unread_count", [conversation])),
    0,
  );
  const note = id(80);
  await call(a, "save_job_note", [note, job, "Checked tyre pressure"]);
  await call(a, "save_job_note", [note, job, "Checked tyre pressure"]);
  assert.equal(
    (await as(a, `select * from job_work_notes where id='${note}'`)).rows
      .length,
    1,
  );
  await assert.rejects(
    call(a, "save_job_note", [note, job, "Different note"]),
    /Conflicting/,
  );
  await assert.rejects(
    call(b, "save_job_note", [id(81), job, "Unauthorized"]),
    /Active assignment/,
  );
});
test("charges need customer approval and completion never verifies payment", async () => {
  const charge = id(90);
  await call(a, "propose_job_charge", [
    charge,
    job,
    "Replace damaged valve",
    [{ description: "Valve", quantity: 1, unit_minor: 50000 }],
  ]);
  assert.equal(
    (
      await as(
        a,
        `select approved_extra_minor from job_assignments where id='${job}'`,
      )
    ).rows[0].approved_extra_minor,
    0,
  );
  await assert.rejects(
    call(a, "decide_job_charge", [charge, true]),
    /Customer approval/,
  );
  await assert.rejects(
    call(a, "transition_field_job", [
      job,
      "work_completed",
      "Repaired safely",
      null,
      null,
    ]),
    /Invalid|Finish checklist/,
  );
  await call(customer, "decide_job_charge", [charge, true]);
  assert.equal(
    Number(
      (
        await as(
          a,
          `select approved_extra_minor from job_assignments where id='${job}'`,
        )
      ).rows[0].approved_extra_minor,
    ),
    50000,
  );
  const checks = (
    await as(a, `select id from job_checklist_items where job_id='${job}'`)
  ).rows;
  for (const c of checks) await call(a, "set_job_check", [c.id, true]);
  await call(a, "transition_field_job", [
    job,
    "work_completed",
    "Tyre repaired and tested",
    null,
    null,
  ]);
  assert.equal(
    (
      await as(
        a,
        `select payment_status from job_assignments where id='${job}'`,
      )
    ).rows[0].payment_status,
    "pending",
  );
  await assert.rejects(
    call(a, "record_job_payment", [job, "verified", "fake"]),
    /backend|administrator/,
  );
  await assert.rejects(
    call(admin, "record_job_payment", [job, "verified", "manual-1"]),
    /Customer confirmation/,
  );
  await call(customer, "transition_field_job", [
    job,
    "customer_confirmed",
    "",
    null,
    null,
  ]);
  await call(admin, "record_job_payment", [job, "verified", "manual-1"]);
  await call(admin, "record_job_payment", [job, "verified", "manual-1"]);
  assert.equal(
    Number(
      (
        await as(
          a,
          `select earned_minor from worker_earnings where job_id='${job}'`,
        )
      ).rows[0].earned_minor,
    ),
    4040000,
  );
  assert.equal(
    (await as(b, `select * from worker_earnings where worker_id='${a}'`)).rows
      .length,
    0,
  );
  assert.equal(
    (await as(customer, `select * from payments where field_job_id='${job}'`))
      .rows.length,
    1,
  );
});
test("payout accounting prevents duplicate allocation", async () => {
  const payout = await call(admin, "create_worker_payout", [a, "payout-1"]);
  await assert.rejects(
    call(admin, "create_worker_payout", [a, "payout-2"]),
    /No unpaid/,
  );
  await assert.rejects(
    call(a, "mark_worker_payout", [payout, true, "fake"]),
    /Administrator/,
  );
  await call(admin, "mark_worker_payout", [payout, true, "bank-settled-1"]);
  assert.equal(
    (await as(a, `select status from payouts where id='${payout}'`)).rows[0]
      .status,
    "paid",
  );
});
test("provider permissions and privacy stay within their business", async () => {
  await db.exec("reset role");
  const managerA = id(101),
    managerB = id(102),
    bizA = id(103),
    bizB = id(104),
    svc = id(105),
    booking = id(106);
  await db.exec(
    `insert into auth.users(id) values('${managerA}'),('${managerB}');insert into businesses(id,name,verification_status,is_published) values('${bizA}','Garage A','approved',true),('${bizB}','Garage B','approved',true);insert into business_members values('${bizA}','${managerA}','owner'),('${bizB}','${managerB}','owner');insert into services(id,business_id,name) values('${svc}','${bizA}','Inspection');insert into bookings(id,customer_id,vehicle_id,service_id,business_id,requested_at,request_key) values('${booking}','${customer}','${vehicle}','${svc}','${bizA}',now()+interval '1 day','${id(107)}');`,
  );
  const field = await call(managerA, "create_field_job", [
    booking,
    "booking",
    "Dar es Salaam",
    "Mechanic",
    1000000,
    7000,
    null,
  ]);
  assert.equal(
    (await as(managerB, `select * from job_assignments where id='${field}'`))
      .rows.length,
    0,
  );
  await assert.rejects(
    call(managerB, "offer_field_job", [field, b, 5]),
    /eligible/,
  );
  await assert.rejects(
    call(managerB, "transition_field_job", [
      field,
      "cancelled",
      "other business",
      null,
      null,
    ]),
    /denied/,
  );
  await assert.rejects(
    call(b, "link_worker_business", [b, bizA]),
    /Administrator/,
  );
  await call(customer, "cancel_booking", [booking]);
  assert.equal(
    (
      await as(
        managerA,
        `select status from job_assignments where id='${field}'`,
      )
    ).rows[0].status,
    "cancelled",
  );
});
test("location sharing is bounded to the active job and clears at completion", async () => {
  await db.exec("reset role");
  const src = id(120);
  await db.exec(
    `insert into emergency_requests(id,customer_id,vehicle_id,type,location_text) values('${src}','${customer}','${vehicle}','Breakdown','Kariakoo');`,
  );
  const j = await call(admin, "create_field_job", [
    src,
    "emergency",
    "Dar es Salaam",
    "Mechanic",
    1000000,
    8000,
    null,
  ]);
  const offer = await call(admin, "offer_field_job", [j, b, 5]);
  await call(b, "accept_job_offer", [offer]);
  await call(b, "transition_field_job", [j, "en_route", "", null, null]);
  await call(b, "share_job_location", [j, -6.8, 39.2, 20]);
  assert.equal(
    (await as(customer, `select * from location_updates where job_id='${j}'`))
      .rows.length,
    1,
  );
  assert.equal(
    (await as(a, `select * from location_updates where job_id='${j}'`)).rows
      .length,
    0,
  );
  await call(b, "stop_job_location", [j]);
  assert.equal(
    (await as(customer, `select * from location_updates where job_id='${j}'`))
      .rows.length,
    0,
  );
  await call(b, "transition_field_job", [j, "arrived", "", -6.8, 39.2]);
  await call(b, "transition_field_job", [j, "in_progress", "", null, null]);
  const charge = id(121);
  await call(b, "propose_job_charge", [
    charge,
    j,
    "Extra diagnostic work",
    [{ description: "Inspection", quantity: 1, unit_minor: 10000 }],
  ]);
  await call(customer, "decide_job_charge", [charge, false]);
  assert.equal(
    Number(
      (
        await as(
          b,
          `select approved_extra_minor from job_assignments where id='${j}'`,
        )
      ).rows[0].approved_extra_minor,
    ),
    0,
  );
  await call(customer, "transition_field_job", [
    j,
    "disputed",
    "Not allowed yet",
    null,
    null,
  ]).then(
    () => assert.fail("Dispute should not be allowed before completion"),
    () => {},
  );
  await call(admin, "transition_field_job", [
    j,
    "cancelled",
    "Provider cannot continue",
    null,
    null,
  ]);
  await assert.rejects(
    call(b, "share_job_location", [j, -6.8, 39.2, 20]),
    /Active navigation/,
  );
});
test("summary includes all verified earnings and notifications persist", async () => {
  const summary = await call(a, "field_summary", ["month"]);
  assert.equal(Number(summary.period_earned), 4040000);
  assert.equal(Number(summary.paid_payouts), 4040000);
  assert.equal(Number(summary.unallocated), 0);
  assert.equal(
    Number((await call(b, "field_summary", ["month"])).period_earned),
    0,
  );
  assert.ok(
    (await as(a, `select * from notifications where recipient_id='${a}'`)).rows
      .length > 0,
  );
});
test("only the job customer can review confirmed work; closed messages are read-only", async () => {
  await assert.rejects(
    call(a, "review_field_job", [job, 5, "Self review"]),
    /customer job/,
  );
  await call(customer, "review_field_job", [
    job,
    5,
    "Good roadside assistance",
  ]);
  assert.equal(
    (await as(a, "select rating from field_job_reviews where job_id=$1", [job]))
      .rows[0].rating,
    5,
  );
  assert.equal(
    (await as(b, "select * from field_job_reviews where job_id=$1", [job])).rows
      .length,
    0,
  );
  const c = (
    await as(customer, "select id from conversations where job_id=$1", [job])
  ).rows[0].id;
  await assert.rejects(
    as(
      customer,
      "insert into messages(conversation_id,sender_id,body) values($1,$2,$3)",
      [c, customer, "Closed message"],
    ),
    /row-level security/,
  );
});
test("revoked worker approval removes job contact access", async () => {
  await call(admin, "review_worker", [
    a,
    false,
    "Verification revoked for review",
    false,
  ]);
  assert.equal(
    (await as(a, "select * from job_assignments where id=$1", [job])).rows
      .length,
    0,
  );
  await assert.rejects(call(a, "job_contact", [job]), /Accepted assignment/);
  assert.equal(
    (await as(customer, "select * from job_assignments where id=$1", [job]))
      .rows.length,
    1,
  );
});

test("role catalog configuration and maintenance RPCs are administrator-only",async()=>{
 await assert.rejects(call(customer,"set_field_role",["Electrician",["identity","qualification"],false,true]),/Administrator/);
 await call(admin,"set_field_role",["Electrician",["identity","qualification"],false,true]);
 assert.equal((await as(customer,"select role from field_role_catalog where role='Electrician'")).rows.length,1);
 await assert.rejects(call(customer,"expire_field_offers",[]),/Dispatch/);
 await assert.rejects(as(customer,"update field_role_catalog set enabled=false"),/permission denied/);
});
