import { test,after } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
const db = new PGlite();
const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
await db.exec(
  `create publication supabase_realtime;create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}');create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;create function auth.role() returns text language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.role',true),''),'authenticated')$$;grant usage on schema auth to authenticated,anon,service_role;grant execute on all functions in schema auth to authenticated,anon,service_role;create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text);alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select,insert on storage.objects to authenticated;`,
);
for (const folder of ["baseline", "field", "migrations"])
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
await db.exec("revoke select on public.business_members from authenticated");
await db.exec(
  await readFile(
    new URL("../supabase/migrations/202610040105_business_member_read.sql", import.meta.url),
    "utf8",
  ),
);
after(async()=>{await db.close();});
const admin=id(1),owner=id(2),other=id(3),customer=id(4),staff=id(5),stranger=id(6),pending=id(7),biz=id(10),biz2=id(11),biz3=id(12),service=id(20),vehicle=id(21),product=id(22),product2=id(23),quoteReq=id(24),quote=id(25);
await db.exec(`insert into auth.users(id,email) values('${admin}','admin@example.com'),('${owner}','owner@example.com'),('${other}','other@example.com'),('${customer}','customer@example.com'),('${staff}','staff@example.com'),('${stranger}','stranger@example.com'),('${pending}','pending@example.com');insert into platform_admins values('${admin}');insert into customer_vehicles(id,owner_id,make,model,year,registration) values('${vehicle}','${customer}','Toyota','RAV4',2020,'T 123 TEST');`);
async function as(user,sql,params=[]){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);await db.exec('set role authenticated');return db.query(sql,params);}
async function call(user,name,args){return (await as(user,'select public.'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as result',args)).rows[0].result;}
async function root(sql,params=[]){await db.exec('reset role');return db.query(sql,params);}
async function register(user,b){await call(user,'provider_register',[b,'Test AutoCare','Owner Name','0712345678','owner@example.com','Dar es Salaam','Mikocheni road 1','Garage and parts','Dar es Salaam',['garage','parts','dealer','rental','towing','driver']]);}
async function approve(user,b){for(const kind of ['identity','license','address']){await as(user,'insert into storage.objects(bucket_id,name) values($1,$2)',['provider-verification',b+'/'+kind+'.pdf']);await call(user,'provider_add_document',[b,kind,b+'/'+kind+'.pdf']);}await call(user,'provider_submit',[b]);await call(admin,'provider_review',[b,true,'',['garage','parts','dealer','rental','towing','driver']]);}
await register(owner,biz);await register(other,biz2);await register(pending,biz3);await approve(owner,biz);await approve(other,biz2);
let booking,order,token;
test('authenticated owners can read their memberships with the restored table grant',async()=>{
 assert.equal((await as(owner,'select business_id from business_members where business_id=$1',[biz])).rows.length,1);
});
test('pending business cannot self-approve, publish or expose private verification',async()=>{
 await assert.rejects(call(owner,'provider_review',[biz3,true,'',['garage']]),/administrator/i);
 await assert.rejects(call(pending,'provider_save_service',[service,biz3,'Oil change','',100000,60,null,'',true]),/permission/);
 await assert.rejects(call(pending,'provider_submit',[biz3]),/Missing required/);
 assert.equal((await as(other,'select * from verification_documents where business_id=$1',[biz])).rows.length,0);
 assert.equal((await as(other,"select * from storage.objects where bucket_id='provider-verification' and name like $1",[biz+'/%'])).rows.length,0);
 await assert.rejects(as(other,'insert into storage.objects(bucket_id,name) values($1,$2)',['provider-verification',biz+'/stolen.pdf']),/row-level security/);
 assert.equal(await call(owner,'provider_register',[biz,'Changed','Owner Name','0712345678','','Dar es Salaam','Mikocheni road 1','','',['garage']]),biz);
});
test('service, booking reschedule and customer confirmation preserve payment separation',async()=>{
 await call(owner,'provider_save_service',[service,biz,'Oil change','Full maintenance',1000000,60,null,'Mikocheni',true]);
 await assert.rejects(call(other,'provider_save_service',[service,biz2,'Hijack','',1,30,null,'',true]),/another business/);
 booking=await call(customer,'request_booking',[vehicle,service,new Date(Date.now()+86400000).toISOString(),'Check brakes',id(30)]);
 await assert.rejects(call(other,'provider_booking_detail',[booking]),/denied/);
 const d=await call(owner,'provider_booking_detail',[booking]);assert.equal(d.customer.name,'');assert.equal(d.vehicle.registration,'T 123 TEST');
 await call(owner,'provider_booking_action',[booking,'accepted','',null]);
 await call(owner,'provider_booking_action',[booking,'propose_time','Equipment delivery',new Date(Date.now()+2*86400000).toISOString()]);
 await assert.rejects(call(owner,'provider_booking_action',[booking,'in_progress','',null]),/Customer must decide/);
 const proposal=(await root('select id from booking_reschedule_proposals where booking_id=$1',[booking])).rows[0].id;
 await assert.rejects(call(other,'customer_decide_reschedule',[proposal,true]),/unavailable/);
 await call(customer,'customer_decide_reschedule',[proposal,true]);
 await call(owner,'provider_booking_action',[booking,'in_progress','',null]);
 await call(owner,'provider_booking_action',[booking,'completion_pending','Work complete',null]);
 await assert.rejects(call(owner,'customer_confirm_booking',[booking]),/confirmation/);
 await call(customer,'customer_confirm_booking',[booking]);
 assert.equal((await root('select * from payments where booking_id=$1',[booking])).rows.length,0);
 await assert.rejects(call(owner,'provider_record_payment',['booking',booking,'verified','FORGED']),/administrator/i);
 await call(admin,'provider_record_payment',['booking',booking,'verified','BOOKING-REF-001']);
 await call(admin,'provider_record_payment',['booking',booking,'verified','BOOKING-REF-001']);
 const e=(await root('select * from business_earnings where business_id=$1',[biz])).rows;assert.equal(e.length,1);assert.equal(Number(e[0].net_minor),900000);
});
test('quote totals are server calculated and only the customer can accept linked price',async()=>{
 const b=await call(customer,'request_booking',[vehicle,service,new Date(Date.now()+86400000).toISOString(),'Quote needed',id(31)]);
 await as(customer,'insert into quotation_requests(id,customer_id,business_id,vehicle_id,note) values($1,$2,$3,$4,$5)',[quoteReq,customer,biz,vehicle,'Brake pads']);
 await call(owner,'provider_send_quote',[quote,quoteReq,b,new Date(Date.now()+86400000).toISOString(),'Includes parts',JSON.stringify([{description:'Labor',quantity:1,unit_price_minor:500000},{description:'Pads',quantity:2,unit_price_minor:250000}])]);
 assert.equal(Number((await root('select total_minor from quotations where id=$1',[quote])).rows[0].total_minor),1000000);
 await assert.rejects(call(owner,'decide_quotation',[quote,true]),/unavailable/);
 await call(customer,'decide_quotation',[quote,true]);
 assert.equal(Number((await root('select agreed_minor from bookings where id=$1',[b])).rows[0].agreed_minor),1000000);
 await assert.rejects(call(customer,'decide_quotation',[quote,true]),/unavailable/);
});
test('customer atomic order reuses stock ledger; fulfillment and finance isolate sellers',async()=>{
 await call(owner,'provider_save_product',[product,biz,'Brake pads','Brand','P1','OEM1','',500000,5,'new',2,true,'[]']);
 await call(other,'provider_save_product',[product2,biz2,'Oil filter','Brand','P2','','',100000,4,'new',2,true,'[]']);
 const args=[JSON.stringify([{product_id:product,quantity:2},{product_id:product2,quantity:1}]),'collection','',id(40)];
 order=await call(customer,'place_order',args);assert.equal((await as(customer,'select * from provider_order_fulfillments where order_id=$1',[order])).rows.length,2);assert.equal(await call(customer,'place_order',args),order);
 assert.equal(Number((await root('select stock_quantity from products where id=$1',[product])).rows[0].stock_quantity),3);
 await assert.rejects(call(owner,'provider_inventory_adjust',[id(41),product,-4,'Bad adjustment']),/negative/);
 await call(owner,'provider_inventory_adjust',[id(42),product,2,'Delivery received']);await call(owner,'provider_inventory_adjust',[id(42),product,2,'Delivery received']);
 assert.equal(Number((await root('select stock_quantity from products where id=$1',[product])).rows[0].stock_quantity),5);
 const own=await call(owner,'provider_order_list',[biz,0]);assert.equal(own.length,1);assert.equal(Number(own[0].own_total_minor),1000000);assert.equal('total_minor' in own[0],false);
 assert.equal((await as(owner,'select * from order_items where order_id=$1',[order])).rows.length,1);
 await assert.rejects(call(owner,'provider_order_action',[order,biz2,'accepted','']),/permission/);
 for(const [u,b] of [[owner,biz],[other,biz2]])for(const status of ['accepted','processing','ready'])await call(u,'provider_order_action',[order,b,status,'']);
 await assert.rejects(call(owner,'provider_order_action',[order,biz,'completed','']),/Verified payment/);
 await call(admin,'provider_record_payment',['order',order,'verified','ORDER-REF-001']);await call(admin,'provider_record_payment',['order',order,'verified','ORDER-REF-001']);
 await call(owner,'provider_order_action',[order,biz,'completed','']);
 assert.equal((await root('select * from business_earnings where payment_id in(select id from payments where order_id=$1)',[order])).rows.length,2);
 assert.equal((await as(other,'select * from business_earnings where business_id=$1',[biz])).rows.length,0);
});
test('cancelled unpaid seller restores stock once while other seller keeps reservation',async()=>{
 const o=await call(customer,'place_order',[JSON.stringify([{product_id:product,quantity:1},{product_id:product2,quantity:1}]),'collection','',id(43)]);
 await call(owner,'provider_order_action',[o,biz,'cancelled','Out of region']);await call(owner,'provider_order_action',[o,biz,'cancelled','Out of region']);
 assert.equal(Number((await root('select stock_quantity from products where id=$1',[product])).rows[0].stock_quantity),5);
 assert.equal(Number((await root('select total_minor from orders where id=$1',[o])).rows[0].total_minor),100000);
});
test('staff invitation verifies email, scopes permissions, and revocation removes private access',async()=>{
 token=await call(owner,'provider_staff_invite',[biz,'staff@example.com','staff',['view','bookings','messages']]);
 await assert.rejects(call(stranger,'provider_accept_invite',[token]),/invitation|Invitation|email/);
 await call(staff,'provider_accept_invite',[token]);
 await assert.rejects(call(staff,'provider_save_product',[id(44),biz,'Hacked product','','','','',1,1,'new',1,true,'[]']),/permission/);
 const summary=await call(staff,'provider_summary',[biz]);assert.equal(summary.net,null);
 assert.equal((await as(staff,'select * from business_earnings')).rows.length,0);
 assert.equal((await call(staff,'provider_booking_detail',[booking])).booking.id,booking);
 const c=await call(owner,'provider_contact_thread',[biz,customer,'booking',booking]);
 await as(customer,'insert into messages(conversation_id,sender_id,body) values($1,$2,$3)',[c,customer,'Thank you']);
 assert.equal(Number(await call(staff,'provider_unread',[c,false])),1);await call(staff,'provider_unread',[c,true]);assert.equal(Number(await call(staff,'provider_unread',[c,false])),0);
 await assert.rejects(call(other,'provider_unread',[c,false]),/denied/);
 await call(owner,'provider_manage_staff',[biz,staff,false,true]);
 await assert.rejects(call(staff,'provider_booking_detail',[booking]),/denied/);
 assert.equal((await as(staff,'select * from messages where conversation_id=$1',[c])).rows.length,0);
});
test('payouts allocate only verified earnings once and protect administrative accounting',async()=>{
 await assert.rejects(call(owner,'provider_create_payout',[biz,'external-ref']),/administrator/i);
 const payout=await call(admin,'provider_create_payout',[biz,'BANK-001']);
 await assert.rejects(call(admin,'provider_create_payout',[biz,'BANK-002']),/No unallocated/);
 await call(admin,'provider_settle_payout',[payout,'BANK-SETTLED-001',true]);
 const summary=await call(owner,'provider_summary',[biz]);assert.equal(Number(summary.paid_payouts),1800000);
 assert.equal((await as(owner,'update businesses set commission_bps=0 where id=$1 returning id',[biz])).rows.length,0);assert.equal(Number((await root('select commission_bps from businesses where id=$1',[biz])).rows[0].commission_bps),1000);
});
test('rental overlaps are rejected and own marketplace requests remain private',async()=>{
 const rental=id(50);await call(owner,'provider_save_listing',[rental,biz,'rental','Toyota RAV4','','Dar es Salaam',10000000,true]);
 const start=new Date(Date.now()+86400000).toISOString(),end=new Date(Date.now()+3*86400000).toISOString();
 const r=await call(customer,'request_rental',[rental,start,end]);await call(owner,'provider_market_action',[r,'rental','accepted']);
 await root('insert into rental_reservations(id,customer_id,vehicle_id,starts_at,ends_at) values($1,$2,$3,$4,$5)',[id(51),customer,rental,start,end]);
 await assert.rejects(call(owner,'provider_market_action',[id(51),'rental','accepted']),/already reserved/);
 await assert.rejects(call(other,'provider_market_action',[r,'rental','completed']),/Invalid reservation/);
});

test('allocated refunds are blocked; unallocated refunds cannot be re-verified',async()=>{
 await assert.rejects(call(admin,'provider_record_payment',['booking',booking,'refunded','REFUND-PAID']),/recovery/);
 const b=await call(customer,'request_booking',[vehicle,service,new Date(Date.now()+86400000).toISOString(),'Refund test',id(60)]);
 for(const status of ['accepted','in_progress','completion_pending'])await call(owner,'provider_booking_action',[b,status,'',null]);await call(customer,'customer_confirm_booking',[b]);await call(admin,'provider_record_payment',['booking',b,'verified','REFUND-SOURCE']);await call(admin,'provider_record_payment',['booking',b,'refunded','REFUND-UNALLOCATED']);await call(admin,'provider_record_payment',['booking',b,'refunded','REFUND-UNALLOCATED']);
 await assert.rejects(call(admin,'provider_record_payment',['booking',b,'verified','REFUND-RETRY']),/final/);
 assert.equal(Number((await call(owner,'provider_summary',[biz])).refunds),1000000);
});
