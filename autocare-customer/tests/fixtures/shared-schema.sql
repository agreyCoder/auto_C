-- ISOLATED TEST FIXTURE ONLY. NEVER APPLY TO AN EXISTING PROJECT.
-- AutoCare Tanzania: 01_install_all_fresh_database.sql
-- Supabase PostgreSQL only. Run once through a trusted SQL session.
BEGIN;
DO $$ BEGIN IF to_regclass('public.profiles') IS NOT NULL OR to_regclass('public.businesses') IS NOT NULL THEN RAISE EXCEPTION 'Existing AutoCare tables detected. Use only missing migrations; do not run the fresh installer.'; END IF; END $$;

-- ===== 202609250001_core.sql =====
-- Standalone schema for a NEW Supabase project. Review before applying to an existing AutoCare database.
create extension if not exists pgcrypto;
create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 full_name text not null default '', phone text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create or replace function public.create_profile() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into public.profiles(id,full_name) values(new.id,coalesce(new.raw_user_meta_data->>'full_name','')) on conflict(id) do nothing;return new;end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.create_profile();
insert into public.profiles(id,full_name) select id,coalesce(raw_user_meta_data->>'full_name','') from auth.users on conflict(id) do nothing;

create table public.businesses (
 id uuid primary key default gen_random_uuid(),name text not null,city text not null default 'Dar es Salaam',
 description text,latitude double precision,longitude double precision,
 verification_status text not null default 'pending' check(verification_status in('pending','approved','rejected')),
 is_published boolean not null default false,created_at timestamptz not null default now()
);
create table public.business_members (
 business_id uuid not null references public.businesses(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 member_role text not null check(member_role in('owner','manager','staff')),
 primary key(business_id,user_id)
);
create table public.business_capabilities (
 business_id uuid not null references public.businesses(id) on delete cascade,
 capability text not null check(capability in('garage','parts','dealer','rental','towing','driver','wash')),
 primary key(business_id,capability)
);
create table public.customer_vehicles (
 id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users(id) on delete cascade,
 make text not null,model text not null,year int not null check(year between 1900 and 2100),
 registration text not null,vin text,mileage_km int not null default 0 check(mileage_km>=0),
 archived boolean not null default false,created_at timestamptz not null default now(),
 unique(owner_id,registration)
);
create table public.services (
 id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id),
 name text not null,description text,base_price_minor bigint not null default 0 check(base_price_minor>=0),
 active boolean not null default true,created_at timestamptz not null default now()
);
create table public.products (
 id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id),
 name text not null,brand text,part_number text,oem_reference text,description text,
 price_minor bigint not null check(price_minor>=0),stock_quantity int not null default 0 check(stock_quantity>=0),
 status text not null default 'draft' check(status in('draft','pending','published','removed')),
 created_at timestamptz not null default now()
);
create table public.product_vehicle_compatibility (
 product_id uuid not null references public.products(id) on delete cascade,
 make text not null,model text not null,year_from int,year_to int,
 verified boolean not null default false,primary key(product_id,make,model)
);
create table public.bookings (
 id uuid primary key default gen_random_uuid(),customer_id uuid not null references auth.users(id),
 vehicle_id uuid not null references public.customer_vehicles(id),service_id uuid not null references public.services(id),
 business_id uuid not null references public.businesses(id),requested_at timestamptz not null,
 note text not null default '',status text not null default 'requested' check(status in('requested','accepted','rescheduled','in_progress','completed','declined','cancelled')),
 request_key uuid not null,created_at timestamptz not null default now(),unique(customer_id,request_key)
);
create table public.booking_status_events (
 id bigint generated always as identity primary key,booking_id uuid not null references public.bookings(id) on delete cascade,
 actor_id uuid references auth.users(id),status text not null,reason text,created_at timestamptz not null default now()
);
create table public.quotation_requests (
 id uuid primary key default gen_random_uuid(),customer_id uuid not null references auth.users(id),
 business_id uuid not null references public.businesses(id),vehicle_id uuid not null references public.customer_vehicles(id),
 note text not null default '',created_at timestamptz not null default now()
);
create table public.quotations (
 id uuid primary key default gen_random_uuid(),request_id uuid not null references public.quotation_requests(id),
 customer_id uuid not null references auth.users(id),business_id uuid not null references public.businesses(id),
 total_minor bigint not null check(total_minor>=0),status text not null default 'draft' check(status in('draft','sent','accepted','declined','expired')),
 valid_until timestamptz not null,created_at timestamptz not null default now()
);
create table public.quotation_items (
 id uuid primary key default gen_random_uuid(),quotation_id uuid not null references public.quotations(id) on delete cascade,
 description text not null,quantity int not null check(quantity>0),unit_price_minor bigint not null check(unit_price_minor>=0)
);
create table public.orders (
 id uuid primary key default gen_random_uuid(),customer_id uuid not null references auth.users(id),
 request_key uuid not null,subtotal_minor bigint not null,delivery_minor bigint not null default 0,
 total_minor bigint not null,payment_status text not null default 'pending' check(payment_status in('pending','processing','verified','failed','refunded')),
 status text not null default 'requested' check(status in('requested','accepted','processing','ready','completed','cancelled')),
 delivery_method text not null check(delivery_method in('collection','delivery')),delivery_address text,
 created_at timestamptz not null default now(),unique(customer_id,request_key)
);
create table public.order_items (
 id uuid primary key default gen_random_uuid(),order_id uuid not null references public.orders(id) on delete cascade,
 product_id uuid not null references public.products(id),business_id uuid not null references public.businesses(id),
 quantity int not null check(quantity>0),unit_price_minor bigint not null check(unit_price_minor>=0)
);
create table public.order_status_events (
 id bigint generated always as identity primary key,order_id uuid not null references public.orders(id) on delete cascade,
 actor_id uuid references auth.users(id),status text not null,created_at timestamptz not null default now()
);
create table public.emergency_requests (
 id uuid primary key default gen_random_uuid(),customer_id uuid not null references auth.users(id),
 vehicle_id uuid not null references public.customer_vehicles(id),type text not null check(type in('Flat Tyre','Dead Battery','Fuel Delivery','Breakdown','Accident','Lockout','Towing')),
 location_text text not null,note text not null default '',latitude double precision,longitude double precision,
 status text not null default 'requested' check(status in('requested','accepted','en_route','arrived','completed','cancelled','unavailable')),
 assigned_worker_id uuid references auth.users(id),created_at timestamptz not null default now()
);
create table public.conversations (
 id uuid primary key default gen_random_uuid(),customer_id uuid not null references auth.users(id),business_id uuid not null references public.businesses(id),
 updated_at timestamptz not null default now(),unique(customer_id,business_id)
);
create table public.messages (
 id uuid primary key default gen_random_uuid(),conversation_id uuid not null references public.conversations(id) on delete cascade,
 sender_id uuid not null references auth.users(id),body text not null check(length(trim(body)) between 1 and 4000),created_at timestamptz not null default now()
);
create table public.notifications (
 id uuid primary key default gen_random_uuid(),recipient_id uuid not null references auth.users(id),
 title text not null,body text not null,read_at timestamptz,created_at timestamptz not null default now()
);
create table public.vehicle_service_records (
 id uuid primary key default gen_random_uuid(),vehicle_id uuid not null references public.customer_vehicles(id) on delete cascade,
 title text not null,notes text,cost_minor bigint not null default 0,serviced_at timestamptz not null,created_at timestamptz not null default now()
);
create table public.maintenance_schedules (
 id uuid primary key default gen_random_uuid(),vehicle_id uuid not null references public.customer_vehicles(id) on delete cascade,
 title text not null,notes text,due_at timestamptz not null,completed_at timestamptz
);
create table public.favorites (
 customer_id uuid not null references auth.users(id),kind text not null check(kind in('product','business','car','rental')),
 target_id uuid not null,primary key(customer_id,kind,target_id)
);
create table public.reviews (
 id uuid primary key default gen_random_uuid(),booking_id uuid not null unique references public.bookings(id),
 customer_id uuid not null references auth.users(id),business_id uuid not null references public.businesses(id),
 rating int not null check(rating between 1 and 5),body text not null default '',created_at timestamptz not null default now()
);
create table public.payments (
 id uuid primary key default gen_random_uuid(),order_id uuid references public.orders(id),booking_id uuid references public.bookings(id),
 amount_minor bigint not null check(amount_minor>=0),status text not null default 'pending',gateway_reference text unique,
 created_at timestamptz not null default now(),check((order_id is null)<>(booking_id is null))
);
create table public.car_listings (
 id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id),
 title text not null,description text,city text,price_minor bigint not null check(price_minor>=0),
 status text not null default 'draft',created_at timestamptz not null default now()
);
create table public.rental_vehicles (
 id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id),
 title text not null,description text,city text,price_minor bigint not null check(price_minor>=0),
 status text not null default 'draft',created_at timestamptz not null default now()
);
create table public.driver_offers (
 id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id),
 title text not null,description text,city text,price_minor bigint,status text not null default 'draft',
 created_at timestamptz not null default now()
);
create table public.marketplace_inquiries (
 id uuid primary key default gen_random_uuid(),customer_id uuid not null references auth.users(id),listing_id uuid not null,
 kind text not null check(kind in('car','rental','driver')),note text not null default '',created_at timestamptz not null default now()
);
create table public.rental_reservations (
 id uuid primary key default gen_random_uuid(),customer_id uuid not null references auth.users(id),vehicle_id uuid not null references public.rental_vehicles(id),
 starts_at timestamptz not null,ends_at timestamptz not null,status text not null default 'requested',created_at timestamptz not null default now(),check(ends_at>starts_at)
);
create table public.driver_requests (
 id uuid primary key default gen_random_uuid(),customer_id uuid not null references auth.users(id),offer_id uuid not null references public.driver_offers(id),
 pickup text not null,destination text not null,requested_at timestamptz not null,status text not null default 'requested',created_at timestamptz not null default now()
);
create index on public.customer_vehicles(owner_id) where archived=false;
create index on public.businesses(city) where verification_status='approved' and is_published;
create index on public.services(business_id) where active;
create index on public.products(business_id) where status='published';
create index on public.bookings(customer_id,created_at desc);
create index on public.orders(customer_id,created_at desc);
create index on public.messages(conversation_id,created_at desc);
create index on public.notifications(recipient_id,created_at desc);


-- ===== 202609250002_policies.sql =====
-- Browser/mobile access is restricted to approved public data and owned transactions.
create or replace function public.is_business_member(p_business uuid) returns boolean
language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.business_members where business_id=p_business and user_id=(select auth.uid()))
$$;
revoke all on function public.is_business_member(uuid) from public;
grant execute on function public.is_business_member(uuid) to authenticated;

-- All application tables explicitly enable RLS; no permissive default.
do $$ declare t text; begin
 foreach t in array array['profiles','businesses','business_members','business_capabilities','customer_vehicles','services','products','product_vehicle_compatibility','bookings','booking_status_events','quotation_requests','quotations','quotation_items','orders','order_items','order_status_events','emergency_requests','conversations','messages','notifications','vehicle_service_records','maintenance_schedules','favorites','reviews','payments','car_listings','rental_vehicles','driver_offers','marketplace_inquiries','rental_reservations','driver_requests'] loop
 execute format('alter table public.%I enable row level security',t);
 end loop;
end $$;
create policy profiles_read on public.profiles for select to authenticated using(id=(select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy businesses_public on public.businesses for select to authenticated using((verification_status='approved' and is_published) or public.is_business_member(id));
create policy members_read on public.business_members for select to authenticated using(user_id=(select auth.uid()) or public.is_business_member(business_id));
create policy capabilities_read on public.business_capabilities for select to authenticated using(exists(select 1 from public.businesses b where b.id=business_id and b.verification_status='approved' and b.is_published) or public.is_business_member(business_id));
create policy vehicles_select on public.customer_vehicles for select to authenticated using(owner_id=(select auth.uid()));
create policy vehicles_insert on public.customer_vehicles for insert to authenticated with check(owner_id=(select auth.uid()));
create policy vehicles_update on public.customer_vehicles for update to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy services_read on public.services for select to authenticated using((active and exists(select 1 from public.businesses b where b.id=business_id and b.verification_status='approved' and b.is_published)) or public.is_business_member(business_id));
create policy products_read on public.products for select to authenticated using((status='published' and exists(select 1 from public.businesses b where b.id=business_id and b.verification_status='approved' and b.is_published)) or public.is_business_member(business_id));
create policy compatibility_read on public.product_vehicle_compatibility for select to authenticated using(exists(select 1 from public.products p where p.id=product_id and p.status='published'));
create policy bookings_read on public.bookings for select to authenticated using(customer_id=(select auth.uid()) or public.is_business_member(business_id));
create policy booking_events_read on public.booking_status_events for select to authenticated using(exists(select 1 from public.bookings b where b.id=booking_id and (b.customer_id=(select auth.uid()) or public.is_business_member(b.business_id))));
create policy quote_requests_read on public.quotation_requests for select to authenticated using(customer_id=(select auth.uid()) or public.is_business_member(business_id));
create policy quote_requests_insert on public.quotation_requests for insert to authenticated with check(customer_id=(select auth.uid()) and exists(select 1 from public.customer_vehicles v where v.id=vehicle_id and v.owner_id=(select auth.uid())) and exists(select 1 from public.businesses b where b.id=business_id and b.verification_status='approved' and b.is_published));
create policy quotes_read on public.quotations for select to authenticated using(customer_id=(select auth.uid()) or public.is_business_member(business_id));
create policy quote_items_read on public.quotation_items for select to authenticated using(exists(select 1 from public.quotations q where q.id=quotation_id and (q.customer_id=(select auth.uid()) or public.is_business_member(q.business_id))));
create policy orders_read on public.orders for select to authenticated using(customer_id=(select auth.uid()));
create policy order_items_read on public.order_items for select to authenticated using(exists(select 1 from public.orders o where o.id=order_id and o.customer_id=(select auth.uid())) or public.is_business_member(business_id));
create policy order_events_read on public.order_status_events for select to authenticated using(exists(select 1 from public.orders o where o.id=order_id and o.customer_id=(select auth.uid())));
create policy emergency_read on public.emergency_requests for select to authenticated using(customer_id=(select auth.uid()) or assigned_worker_id=(select auth.uid()));
create policy emergency_insert on public.emergency_requests for insert to authenticated with check(customer_id=(select auth.uid()) and status='requested' and assigned_worker_id is null and exists(select 1 from public.customer_vehicles v where v.id=vehicle_id and v.owner_id=(select auth.uid())));
create policy conversations_read on public.conversations for select to authenticated using(customer_id=(select auth.uid()) or public.is_business_member(business_id));
create policy messages_read on public.messages for select to authenticated using(exists(select 1 from public.conversations c where c.id=conversation_id and (c.customer_id=(select auth.uid()) or public.is_business_member(c.business_id))));
create policy messages_insert on public.messages for insert to authenticated with check(sender_id=(select auth.uid()) and exists(select 1 from public.conversations c where c.id=conversation_id and (c.customer_id=(select auth.uid()) or public.is_business_member(c.business_id))));
create policy notifications_read on public.notifications for select to authenticated using(recipient_id=(select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated using(recipient_id=(select auth.uid())) with check(recipient_id=(select auth.uid()));
create policy records_read on public.vehicle_service_records for select to authenticated using(exists(select 1 from public.customer_vehicles v where v.id=vehicle_id and v.owner_id=(select auth.uid())));
create policy schedules_read on public.maintenance_schedules for select to authenticated using(exists(select 1 from public.customer_vehicles v where v.id=vehicle_id and v.owner_id=(select auth.uid())));
create policy favorites_select on public.favorites for select to authenticated using(customer_id=(select auth.uid()));
create policy favorites_insert on public.favorites for insert to authenticated with check(customer_id=(select auth.uid()));
create policy favorites_delete on public.favorites for delete to authenticated using(customer_id=(select auth.uid()));
create policy reviews_read on public.reviews for select to authenticated using(true);
create policy payments_read on public.payments for select to authenticated using(exists(select 1 from public.orders o where o.id=order_id and o.customer_id=(select auth.uid())) or exists(select 1 from public.bookings b where b.id=booking_id and b.customer_id=(select auth.uid())));
create policy cars_read on public.car_listings for select to authenticated using(status='published' and exists(select 1 from public.businesses b where b.id=business_id and b.verification_status='approved' and b.is_published));
create policy rentals_read on public.rental_vehicles for select to authenticated using(status='published' and exists(select 1 from public.businesses b where b.id=business_id and b.verification_status='approved' and b.is_published));
create policy drivers_read on public.driver_offers for select to authenticated using(status='published' and exists(select 1 from public.businesses b where b.id=business_id and b.verification_status='approved' and b.is_published));
create policy inquiries_read on public.marketplace_inquiries for select to authenticated using(customer_id=(select auth.uid()));
create policy inquiries_insert on public.marketplace_inquiries for insert to authenticated with check(customer_id=(select auth.uid()) and kind='car' and exists(select 1 from public.car_listings l join public.businesses b on b.id=l.business_id where l.id=listing_id and l.status='published' and b.verification_status='approved' and b.is_published));
create policy reservations_read on public.rental_reservations for select to authenticated using(customer_id=(select auth.uid()));
create policy driver_requests_read on public.driver_requests for select to authenticated using(customer_id=(select auth.uid()));
create policy driver_requests_insert on public.driver_requests for insert to authenticated with check(customer_id=(select auth.uid()) and status='requested' and exists(select 1 from public.driver_offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='published' and b.verification_status='approved' and b.is_published));
-- No client INSERT/UPDATE policies for prices, orders, payments, reviews, booking statuses, or verification flags.
-- Service role / audited backend may maintain provider/admin data. Never place a secret key in the app.

-- Restrict mutable notification fields even though customers may acknowledge a notification.
revoke update on public.notifications from anon,authenticated;
grant update(read_at) on public.notifications to authenticated;


-- ===== 202609250003_operations.sql =====
-- All user-facing RPCs validate auth.uid, ownership, current state, and server prices.
create or replace function public.request_booking(p_vehicle uuid,p_service uuid,p_time timestamptz,p_note text,p_request_key uuid)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid();v_business uuid;v_id uuid;
begin
 if v_user is null then raise exception 'Authentication required';end if;
 perform pg_advisory_xact_lock(hashtextextended(v_user::text||p_request_key::text,0));
 select id into v_id from public.bookings where customer_id=v_user and request_key=p_request_key;
 if found then return v_id;end if;
 if p_time<=now() or p_time>now()+interval '90 days' then raise exception 'Choose a future time within 90 days';end if;
 if not exists(select 1 from public.customer_vehicles where id=p_vehicle and owner_id=v_user and not archived) then raise exception 'Vehicle not found';end if;
 select s.business_id into v_business from public.services s join public.businesses b on b.id=s.business_id where s.id=p_service and s.active and b.verification_status='approved' and b.is_published;
 if v_business is null then raise exception 'Service unavailable';end if;
 insert into public.bookings(customer_id,vehicle_id,service_id,business_id,requested_at,note,request_key)
 values(v_user,p_vehicle,p_service,v_business,p_time,left(coalesce(p_note,''),2000),p_request_key)
 on conflict(customer_id,request_key) do nothing returning id into v_id;
 if v_id is null then select id into v_id from public.bookings where customer_id=v_user and request_key=p_request_key;return v_id;end if;
 insert into public.booking_status_events(booking_id,actor_id,status) values(v_id,v_user,'requested');
 return v_id;
end $$;
create or replace function public.cancel_booking(p_booking uuid) returns void
language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid();v_status text;
begin
 select status into v_status from public.bookings where id=p_booking and customer_id=v_user for update;
 if v_status is null then raise exception 'Booking not found';end if;
 if v_status not in('requested','accepted','rescheduled') then raise exception 'This booking can no longer be cancelled';end if;
 update public.bookings set status='cancelled' where id=p_booking;
 insert into public.booking_status_events(booking_id,actor_id,status) values(p_booking,v_user,'cancelled');
end $$;
create or replace function public.cancel_emergency(p_request uuid) returns void
language plpgsql security definer set search_path=public as $$
declare v_status text;
begin
 select status into v_status from public.emergency_requests where id=p_request and customer_id=auth.uid() for update;
 if v_status is null then raise exception 'Request not found';end if;
 if v_status not in('requested','accepted') then raise exception 'This request cannot be cancelled';end if;
 update public.emergency_requests set status='cancelled' where id=p_request;
end $$;
create or replace function public.place_order(p_items jsonb,p_delivery text,p_address text,p_request_key uuid)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid();v_id uuid;v_subtotal bigint:=0;v_delivery bigint:=0;v_item jsonb;v_product public.products%rowtype;v_qty int;v_seen uuid[]:=array[]::uuid[];
begin
 if v_user is null then raise exception 'Authentication required';end if;
 perform pg_advisory_xact_lock(hashtextextended(v_user::text||p_request_key::text,0));
 select id into v_id from public.orders where customer_id=v_user and request_key=p_request_key;
 if found then return v_id;end if;
 if p_delivery not in('collection','delivery') then raise exception 'Invalid delivery method';end if;
 if p_delivery='delivery' and length(trim(coalesce(p_address,'')))<5 then raise exception 'Delivery address required';end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 or jsonb_array_length(p_items)>30 then raise exception 'Invalid cart';end if;
 -- Lock products in a stable order to avoid deadlocks and reserve stock atomically.
 for v_item in select value from jsonb_array_elements(p_items) order by value->>'product_id' loop
   v_qty:=(v_item->>'quantity')::int;
   if v_qty<1 or v_qty>99 then raise exception 'Invalid quantity';end if;
   if (v_item->>'product_id')::uuid=any(v_seen) then raise exception 'Duplicate product';end if;
   v_seen:=array_append(v_seen,(v_item->>'product_id')::uuid);
   select p.* into v_product from public.products p join public.businesses b on b.id=p.business_id where p.id=(v_item->>'product_id')::uuid and p.status='published' and b.verification_status='approved' and b.is_published for update of p;
   if not found or v_product.stock_quantity<v_qty then raise exception 'Product unavailable or insufficient stock';end if;
   v_subtotal:=v_subtotal+v_product.price_minor*v_qty;
 end loop;
 -- Delivery fee is zero until a configured delivery quote is accepted; order stays requested.
 insert into public.orders(customer_id,request_key,subtotal_minor,delivery_minor,total_minor,delivery_method,delivery_address)
 values(v_user,p_request_key,v_subtotal,v_delivery,v_subtotal,p_delivery,nullif(left(trim(coalesce(p_address,'')),500),''))
 on conflict(customer_id,request_key) do nothing returning id into v_id;
 if v_id is null then select id into v_id from public.orders where customer_id=v_user and request_key=p_request_key;return v_id;end if;
 for v_item in select value from jsonb_array_elements(p_items) order by value->>'product_id' loop
   v_qty:=(v_item->>'quantity')::int;
   select * into v_product from public.products where id=(v_item->>'product_id')::uuid for update;
   insert into public.order_items(order_id,product_id,business_id,quantity,unit_price_minor)
   values(v_id,v_product.id,v_product.business_id,v_qty,v_product.price_minor);
   update public.products set stock_quantity=stock_quantity-v_qty where id=v_product.id;
 end loop;
 insert into public.order_status_events(order_id,actor_id,status) values(v_id,v_user,'requested');
 return v_id;
end $$;
create or replace function public.get_or_create_conversation(p_business uuid) returns uuid
language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required';end if;
 if not exists(select 1 from public.businesses where id=p_business and verification_status='approved' and is_published) then raise exception 'Provider unavailable';end if;
 insert into public.conversations(customer_id,business_id) values(auth.uid(),p_business)
 on conflict(customer_id,business_id) do update set updated_at=now() returning id into v_id;
 return v_id;
end $$;
create or replace function public.decide_quotation(p_quotation uuid,p_accept boolean) returns void
language plpgsql security definer set search_path=public as $$
declare v_quote public.quotations%rowtype;v_total bigint;
begin
 select * into v_quote from public.quotations where id=p_quotation and customer_id=auth.uid() for update;
 if not found or v_quote.status<>'sent' then raise exception 'Quotation unavailable';end if;
 if v_quote.valid_until<=now() then update public.quotations set status='expired' where id=p_quotation;raise exception 'Quotation has expired';end if;
 select coalesce(sum(quantity*unit_price_minor),0) into v_total from public.quotation_items where quotation_id=p_quotation;
 if v_total<>v_quote.total_minor then raise exception 'Quotation total mismatch';end if;
 update public.quotations set status=case when p_accept then 'accepted' else 'declined' end where id=p_quotation;
end $$;
create or replace function public.submit_review(p_booking uuid,p_rating int,p_body text) returns uuid
language plpgsql security definer set search_path=public as $$
declare v_business uuid;v_id uuid;
begin
 if p_rating not between 1 and 5 then raise exception 'Invalid rating';end if;
 select business_id into v_business from public.bookings where id=p_booking and customer_id=auth.uid() and status='completed';
 if v_business is null then raise exception 'Only completed bookings can be reviewed';end if;
 insert into public.reviews(booking_id,customer_id,business_id,rating,body)
 values(p_booking,auth.uid(),v_business,p_rating,left(coalesce(p_body,''),1500)) returning id into v_id;
 return v_id;
end $$;
create or replace function public.request_rental(p_vehicle uuid,p_start timestamptz,p_end timestamptz) returns uuid
language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required';end if;
 if p_start<=now() or p_end<=p_start or p_end>p_start+interval '90 days' then raise exception 'Invalid rental dates';end if;
 if not exists(select 1 from public.rental_vehicles r join public.businesses b on b.id=r.business_id where r.id=p_vehicle and r.status='published' and b.verification_status='approved' and b.is_published) then raise exception 'Vehicle unavailable';end if;
 insert into public.rental_reservations(customer_id,vehicle_id,starts_at,ends_at)
 values(auth.uid(),p_vehicle,p_start,p_end) returning id into v_id;
 return v_id;
end $$;
revoke all on function public.request_booking(uuid,uuid,timestamptz,text,uuid),public.cancel_booking(uuid),public.cancel_emergency(uuid),public.place_order(jsonb,text,text,uuid),public.get_or_create_conversation(uuid),public.decide_quotation(uuid,boolean),public.submit_review(uuid,int,text),public.request_rental(uuid,timestamptz,timestamptz) from public;
grant execute on function public.request_booking(uuid,uuid,timestamptz,text,uuid),public.cancel_booking(uuid),public.cancel_emergency(uuid),public.place_order(jsonb,text,text,uuid),public.get_or_create_conversation(uuid),public.decide_quotation(uuid,boolean),public.submit_review(uuid,int,text),public.request_rental(uuid,timestamptz,timestamptz) to authenticated;
-- Realtime is enabled only on participant-scoped messages. Clients still require RLS.
alter publication supabase_realtime add table public.messages;


-- ===== 202610040001_field.sql =====
-- Additive extension of the supplied AutoCare shared schema. Apply shared migrations first on a new project only.
create table public.platform_admins(user_id uuid primary key references auth.users(id));
create table public.field_worker_profiles(
 worker_id uuid primary key references public.profiles(id),city text not null,service_area text not null,
 verification_status text not null default 'under_review' check(verification_status in('under_review','approved','rejected')),
 rejection_reason text,independent boolean not null default false,created_at timestamptz not null default now());
create table public.field_worker_roles(worker_id uuid references public.field_worker_profiles(worker_id),role text check(role in('Driver','Mechanic','Tow Operator')),approved boolean not null default false,primary key(worker_id,role));
create table public.worker_documents(id uuid primary key default gen_random_uuid(),worker_id uuid not null references public.field_worker_profiles(worker_id),kind text not null check(kind in('identity','license','qualification','vehicle')),object_path text not null unique,created_at timestamptz not null default now());
create table public.worker_vehicles(id uuid primary key default gen_random_uuid(),worker_id uuid not null references public.field_worker_profiles(worker_id),registration text not null,description text not null,created_at timestamptz not null default now());
create table public.worker_business_memberships(worker_id uuid references public.field_worker_profiles(worker_id),business_id uuid references public.businesses(id),approved boolean not null default false,primary key(worker_id,business_id));
create table public.worker_availability(worker_id uuid primary key references public.field_worker_profiles(worker_id),online boolean not null default false,updated_at timestamptz not null default now());
create table public.worker_service_areas(worker_id uuid references public.field_worker_profiles(worker_id),city text not null,primary key(worker_id,city));
create table public.job_assignments(
 id uuid primary key default gen_random_uuid(),customer_id uuid not null references public.profiles(id),business_id uuid references public.businesses(id),
 emergency_request_id uuid unique references public.emergency_requests(id),booking_id uuid unique references public.bookings(id),worker_id uuid references public.field_worker_profiles(worker_id),
 title text not null,issue text not null,city text not null,location_text text not null,latitude double precision,longitude double precision,
 vehicle_id uuid references public.customer_vehicles(id),service_role text not null check(service_role in('Driver','Mechanic','Tow Operator')),
 status text not null default 'requested' check(status in('requested','offered','accepted','en_route','arrived','in_progress','awaiting_approval','work_completed','customer_confirmed','closed','cancelled','expired','disputed')),
 base_minor bigint not null check(base_minor>=0),approved_extra_minor bigint not null default 0 check(approved_extra_minor>=0),worker_share_bps int not null check(worker_share_bps between 0 and 10000),
 payment_status text not null default 'pending' check(payment_status in('pending','processing','verified','failed','refunded')),
 started_at timestamptz,completed_at timestamptz,created_at timestamptz not null default now(),check(num_nonnulls(emergency_request_id,booking_id)=1));
create unique index worker_one_active_job on public.job_assignments(worker_id) where status in('accepted','en_route','arrived','in_progress','awaiting_approval','work_completed','customer_confirmed');
create table public.job_offers(id uuid primary key default gen_random_uuid(),job_id uuid not null references public.job_assignments(id),worker_id uuid not null references public.field_worker_profiles(worker_id),title text not null,approx_location text not null,vehicle_summary text not null,proposed_minor bigint not null,deadline timestamptz not null,status text not null default 'offered' check(status in('offered','accepted','declined','expired')),created_at timestamptz not null default now());
create unique index one_open_offer on public.job_offers(job_id,worker_id) where status='offered';
create table public.job_status_events(id bigint generated always as identity primary key,job_id uuid not null references public.job_assignments(id),actor_id uuid references public.profiles(id),status text not null,reason text,created_at timestamptz not null default now());
create table public.job_checklist_items(id uuid primary key default gen_random_uuid(),job_id uuid not null references public.job_assignments(id),label text not null,done boolean not null default false,unique(job_id,label));
create table public.job_work_notes(id uuid primary key,job_id uuid not null references public.job_assignments(id),worker_id uuid not null references public.field_worker_profiles(worker_id),body text not null check(length(trim(body)) between 1 and 4000),created_at timestamptz not null default now());
create table public.job_photos(id uuid primary key default gen_random_uuid(),job_id uuid not null references public.job_assignments(id),worker_id uuid not null references public.field_worker_profiles(worker_id),kind text not null check(kind in('before','after')),object_path text not null unique,created_at timestamptz not null default now());
create table public.extra_charge_requests(id uuid primary key,job_id uuid not null references public.job_assignments(id),worker_id uuid not null references public.field_worker_profiles(worker_id),reason text not null,status text not null default 'pending' check(status in('pending','approved','rejected')),decided_at timestamptz,created_at timestamptz not null default now());
create unique index one_pending_charge on public.extra_charge_requests(job_id) where status='pending';
create table public.extra_charge_items(id uuid primary key default gen_random_uuid(),request_id uuid not null references public.extra_charge_requests(id),description text not null,quantity int not null check(quantity between 1 and 1000),unit_minor bigint not null check(unit_minor between 0 and 100000000));
create table public.location_updates(job_id uuid primary key references public.job_assignments(id),worker_id uuid not null references public.field_worker_profiles(worker_id),latitude double precision not null check(latitude between -90 and 90),longitude double precision not null check(longitude between -180 and 180),accuracy_m double precision,updated_at timestamptz not null default now());
create table public.worker_earnings(id uuid primary key default gen_random_uuid(),job_id uuid not null unique references public.job_assignments(id),worker_id uuid not null references public.field_worker_profiles(worker_id),gross_minor bigint not null,earned_minor bigint not null check(earned_minor>=0),created_at timestamptz not null default now());
create table public.payouts(id uuid primary key default gen_random_uuid(),worker_id uuid not null references public.field_worker_profiles(worker_id),amount_minor bigint not null check(amount_minor>0),status text not null default 'pending' check(status in('pending','paid','failed')),reference text unique,created_at timestamptz not null default now());
create table public.payout_items(payout_id uuid references public.payouts(id),earning_id uuid unique references public.worker_earnings(id),primary key(payout_id,earning_id));
create table public.audit_events(id bigint generated always as identity primary key,actor_id uuid,action text not null,entity_id uuid,detail jsonb,created_at timestamptz not null default now());
-- Job messaging deliberately extends the shared conversations contract.
alter table public.conversations alter column business_id drop not null;
alter table public.conversations add column job_id uuid unique references public.job_assignments(id);
alter table public.conversations add constraint conversation_target check(business_id is not null or job_id is not null);
create table public.job_message_reads(conversation_id uuid references public.conversations(id),user_id uuid references public.profiles(id),read_at timestamptz not null default now(),primary key(conversation_id,user_id));
create table public.message_attachments(id uuid primary key default gen_random_uuid(),message_id uuid not null references public.messages(id),job_id uuid not null references public.job_assignments(id),object_path text not null unique,created_at timestamptz not null default now());
create index on public.job_offers(worker_id,created_at desc);
create index on public.job_assignments(worker_id,created_at desc);
create index on public.job_status_events(job_id,created_at);
create index on public.worker_earnings(worker_id,created_at);
create or replace function public.field_admin() returns boolean language sql stable security definer set search_path=public as $$select exists(select 1 from public.platform_admins where user_id=auth.uid())$$;
create or replace function public.field_manager(b uuid) returns boolean language sql stable security definer set search_path=public as $$select public.field_admin() or exists(select 1 from public.business_members where business_id=b and user_id=auth.uid() and member_role in('owner','manager'))$$;
create or replace function public.job_participant(j uuid) returns boolean language sql stable security definer set search_path=public as $$select exists(select 1 from public.job_assignments where id=j and (customer_id=auth.uid() or worker_id=auth.uid() or public.field_manager(business_id)))$$;
create or replace function public.job_worker(j uuid) returns boolean language sql stable security definer set search_path=public as $$select exists(select 1 from public.job_assignments jn join public.field_worker_profiles w on w.worker_id=jn.worker_id where jn.id=j and jn.worker_id=auth.uid() and w.verification_status='approved' and jn.status in('accepted','en_route','arrived','in_progress','awaiting_approval'))$$;
create or replace function public.worker_eligible(w uuid,j uuid) returns boolean language sql stable security definer set search_path=public as $$
select exists(select 1 from public.field_worker_profiles p join public.worker_availability a on a.worker_id=p.worker_id join public.job_assignments n on n.id=j where p.worker_id=w and p.verification_status='approved' and a.online and exists(select 1 from public.field_worker_roles r where r.worker_id=w and r.role=n.service_role and r.approved) and exists(select 1 from public.worker_service_areas s where s.worker_id=w and lower(s.city)=lower(n.city)) and (p.independent or exists(select 1 from public.worker_business_memberships m join public.businesses b on b.id=m.business_id join public.business_members bm on bm.business_id=b.id and bm.user_id=w where m.worker_id=w and m.business_id=n.business_id and m.approved and b.verification_status='approved' and b.is_published)))$$;
-- No table writes for protected status/price/permission columns. Client mutations go through functions.
do $$declare t text;begin foreach t in array array['platform_admins','field_worker_profiles','field_worker_roles','worker_documents','worker_vehicles','worker_business_memberships','worker_availability','worker_service_areas','job_assignments','job_offers','job_status_events','job_checklist_items','job_work_notes','job_photos','extra_charge_requests','extra_charge_items','location_updates','worker_earnings','payouts','payout_items','audit_events','job_message_reads','message_attachments'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon, authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 end loop;end$$;
create policy admin_read on public.platform_admins for select to authenticated using(user_id=auth.uid());
create policy worker_read on public.field_worker_profiles for select to authenticated using(worker_id=auth.uid() or public.field_admin());
create policy roles_read on public.field_worker_roles for select to authenticated using(worker_id=auth.uid() or public.field_admin());
create policy documents_read on public.worker_documents for select to authenticated using(worker_id=auth.uid() or public.field_admin());
create policy worker_vehicles_read on public.worker_vehicles for select to authenticated using(worker_id=auth.uid() or public.field_admin());
create policy memberships_read on public.worker_business_memberships for select to authenticated using(worker_id=auth.uid() or public.field_manager(business_id));
create policy availability_read on public.worker_availability for select to authenticated using(worker_id=auth.uid() or public.field_admin());
create policy areas_read on public.worker_service_areas for select to authenticated using(worker_id=auth.uid() or public.field_admin());
create policy assignments_read on public.job_assignments for select to authenticated using(public.job_participant(id));
create policy offers_read on public.job_offers for select to authenticated using(worker_id=auth.uid() or public.field_admin());
create policy events_read on public.job_status_events for select to authenticated using(public.job_participant(job_id));
create policy checklist_read on public.job_checklist_items for select to authenticated using(public.job_participant(job_id));
create policy notes_read on public.job_work_notes for select to authenticated using(public.job_participant(job_id));
create policy photos_read on public.job_photos for select to authenticated using(public.job_participant(job_id));
create policy charge_read on public.extra_charge_requests for select to authenticated using(public.job_participant(job_id));
create policy charge_items_read on public.extra_charge_items for select to authenticated using(exists(select 1 from public.extra_charge_requests r where r.id=request_id and public.job_participant(r.job_id)));
create policy location_read on public.location_updates for select to authenticated using(updated_at>now()-interval '10 minutes' and public.job_participant(job_id) and exists(select 1 from public.job_assignments j where j.id=job_id and j.status in('en_route','arrived','in_progress','awaiting_approval')));
create policy earnings_read on public.worker_earnings for select to authenticated using(worker_id=auth.uid() or public.field_admin());
create policy payouts_read on public.payouts for select to authenticated using(worker_id=auth.uid() or public.field_admin());
create policy payout_items_read on public.payout_items for select to authenticated using(exists(select 1 from public.payouts p where p.id=payout_id and (p.worker_id=auth.uid() or public.field_admin())));
create policy audit_read on public.audit_events for select to authenticated using(public.field_admin());
create policy read_receipts on public.job_message_reads for select to authenticated using(user_id=auth.uid());
create policy attachments_read on public.message_attachments for select to authenticated using(public.job_participant(job_id));
create policy field_conversation_read on public.conversations for select to authenticated using(job_id is not null and public.job_participant(job_id));
create policy field_message_read on public.messages for select to authenticated using(exists(select 1 from public.conversations c where c.id=conversation_id and c.job_id is not null and public.job_participant(c.job_id)));
create policy field_message_insert on public.messages for insert to authenticated with check(sender_id=auth.uid() and exists(select 1 from public.conversations c join public.job_assignments j on j.id=c.job_id where c.id=conversation_id and public.job_participant(j.id) and j.status not in('closed','cancelled','expired')));


-- ===== 202610040002_workflows.sql =====
create or replace function public.register_worker(p_name text,p_phone text,p_city text,p_area text,p_roles text[],p_vehicle text default '',p_registration text default '') returns void language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid();r text;begin
 if u is null or length(trim(p_name))<2 or length(trim(p_phone))<7 or length(trim(p_city))<2 or length(trim(p_area))<2 or cardinality(p_roles)<1 or not p_roles<@array['Driver','Mechanic','Tow Operator']::text[] then raise exception 'Complete the registration fields';end if;
 if exists(select 1 from field_worker_profiles where worker_id=u and verification_status='approved') then raise exception 'Approved role changes require administrator review';end if;
 update profiles set full_name=trim(p_name),phone=trim(p_phone) where id=u;
 insert into field_worker_profiles(worker_id,city,service_area) values(u,trim(p_city),trim(p_area)) on conflict(worker_id) do update set city=excluded.city,service_area=excluded.service_area,verification_status='under_review',rejection_reason=null;
 delete from field_worker_roles where worker_id=u;
 foreach r in array p_roles loop insert into field_worker_roles(worker_id,role) values(u,r) on conflict do nothing;end loop;
 insert into worker_availability(worker_id) values(u) on conflict do nothing;
 delete from worker_service_areas where worker_id=u;insert into worker_service_areas values(u,trim(p_city));
 delete from worker_vehicles where worker_id=u;
 if p_roles && array['Driver','Tow Operator']::text[] then
 if length(trim(p_vehicle))<2 or length(trim(p_registration))<2 then raise exception 'Vehicle description and registration required';end if;
 insert into worker_vehicles(worker_id,registration,description) values(u,trim(p_registration),trim(p_vehicle));end if;
end$$;
create or replace function public.add_worker_document(p_kind text,p_path text) returns void language plpgsql security definer set search_path=public as $$begin
 if split_part(p_path,'/',1)<>auth.uid()::text or p_kind not in('identity','license','qualification','vehicle') or not exists(select 1 from storage.objects where bucket_id='worker-documents' and name=p_path) or not exists(select 1 from field_worker_profiles where worker_id=auth.uid() and verification_status<>'approved') then raise exception 'Document not permitted';end if;
 insert into worker_documents(worker_id,kind,object_path) values(auth.uid(),p_kind,p_path) on conflict(object_path) do nothing;
end$$;
create or replace function public.submit_worker_review() returns void language plpgsql security definer set search_path=public as $$declare u uuid:=auth.uid();begin
 if not exists(select 1 from worker_documents where worker_id=u and kind='identity') then raise exception 'Identity document required';end if;
 if exists(select 1 from field_worker_roles where worker_id=u and role in('Driver','Tow Operator')) and (not exists(select 1 from worker_documents where worker_id=u and kind='license') or not exists(select 1 from worker_documents where worker_id=u and kind='vehicle')) then raise exception 'License and vehicle documents required';end if;
 if exists(select 1 from field_worker_roles where worker_id=u and role='Mechanic') and not exists(select 1 from worker_documents where worker_id=u and kind='qualification') then raise exception 'Qualification required';end if;
 update field_worker_profiles set verification_status='under_review',rejection_reason=null where worker_id=u and verification_status<>'approved';
end$$;
create or replace function public.review_worker(p_worker uuid,p_approve boolean,p_reason text,p_independent boolean) returns void language plpgsql security definer set search_path=public as $$begin
 if not field_admin() then raise exception 'Administrator required';end if;
 if p_approve and (not exists(select 1 from worker_documents where worker_id=p_worker and kind='identity') or (exists(select 1 from field_worker_roles where worker_id=p_worker and role='Mechanic') and not exists(select 1 from worker_documents where worker_id=p_worker and kind='qualification')) or (exists(select 1 from field_worker_roles where worker_id=p_worker and role in('Driver','Tow Operator')) and (not exists(select 1 from worker_documents where worker_id=p_worker and kind='license') or not exists(select 1 from worker_documents where worker_id=p_worker and kind='vehicle')))) then raise exception 'Required documents missing';end if;
 if not p_approve and length(trim(coalesce(p_reason,'')))<3 then raise exception 'Rejection reason required';end if;
 update field_worker_profiles set verification_status=case when p_approve then 'approved' else 'rejected' end,rejection_reason=case when p_approve then null else p_reason end,independent=p_independent where worker_id=p_worker;
 update field_worker_roles set approved=p_approve where worker_id=p_worker;
 if not p_approve then update worker_availability set online=false where worker_id=p_worker;end if;
 insert into audit_events(actor_id,action,entity_id,detail) values(auth.uid(),'review_worker',p_worker,jsonb_build_object('approved',p_approve,'reason',p_reason));
end$$;
create or replace function public.link_worker_business(p_worker uuid,p_business uuid) returns void language plpgsql security definer set search_path=public as $$begin
 if not field_admin() or not exists(select 1 from business_members bm join businesses b on b.id=bm.business_id where bm.user_id=p_worker and bm.business_id=p_business and b.verification_status='approved' and b.is_published) then raise exception 'Administrator and existing approved membership required';end if;
 insert into worker_business_memberships values(p_worker,p_business,true) on conflict(worker_id,business_id) do update set approved=true;
 insert into audit_events(actor_id,action,entity_id,detail) values(auth.uid(),'link_business',p_worker,jsonb_build_object('business',p_business));
end$$;
create or replace function public.set_worker_availability(p_online boolean) returns void language plpgsql security definer set search_path=public as $$begin
 perform 1 from field_worker_profiles where worker_id=auth.uid() for update;
 if p_online and not exists(select 1 from field_worker_profiles where worker_id=auth.uid() and verification_status='approved') then raise exception 'Approval required to go online';end if;
 update worker_availability set online=p_online,updated_at=now() where worker_id=auth.uid();
end$$;
create or replace function public.create_field_job(p_source uuid,p_kind text,p_city text,p_role text,p_fee bigint,p_share_bps int,p_business uuid default null) returns uuid language plpgsql security definer set search_path=public as $$
declare n uuid;e emergency_requests;b bookings;v uuid;c uuid;t text;issue_text text;loc text;lat double precision;lng double precision;biz uuid;begin
 if p_kind='emergency' then select * into e from emergency_requests where id=p_source for update; if e.id is null or e.status<>'requested' then raise exception 'Emergency unavailable';end if;c:=e.customer_id;v:=e.vehicle_id;t:=e.type;issue_text:=e.note;loc:=e.location_text;lat:=e.latitude;lng:=e.longitude;biz:=p_business;
 elsif p_kind='booking' then select * into b from bookings where id=p_source for update;if b.id is null or b.status not in('requested','accepted') then raise exception 'Booking unavailable';end if;c:=b.customer_id;v:=b.vehicle_id;select name into t from services where id=b.service_id;issue_text:=b.note;loc:=p_city;biz:=b.business_id;
 else raise exception 'Invalid source';end if;
 if not field_admin() and (p_kind='emergency' or not field_manager(biz)) then raise exception 'Dispatch permission required';end if;
 if biz is not null and not exists(select 1 from businesses where id=biz and verification_status='approved' and is_published) then raise exception 'Business unavailable';end if;
 insert into job_assignments(customer_id,business_id,emergency_request_id,booking_id,title,issue,city,location_text,latitude,longitude,vehicle_id,service_role,base_minor,worker_share_bps) values(c,biz,case when p_kind='emergency' then p_source end,case when p_kind='booking' then p_source end,t,issue_text,p_city,loc,lat,lng,v,p_role,p_fee,p_share_bps) returning id into n;
 insert into job_status_events(job_id,actor_id,status) values(n,auth.uid(),'requested');
 insert into audit_events(actor_id,action,entity_id) values(auth.uid(),'create_field_job',n);return n;
end$$;
create or replace function public.offer_field_job(p_job uuid,p_worker uuid,p_minutes int default 5) returns uuid language plpgsql security definer set search_path=public as $$declare j job_assignments;o uuid;summary text;begin
 select * into j from job_assignments where id=p_job for update;
 if not field_manager(j.business_id) or j.status not in('requested','offered') or not worker_eligible(p_worker,p_job) or p_minutes not between 1 and 30 then raise exception 'Worker or job not eligible';end if;
 select make||' '||model into summary from customer_vehicles where id=j.vehicle_id;
 insert into job_offers(job_id,worker_id,title,approx_location,vehicle_summary,proposed_minor,deadline) values(p_job,p_worker,j.title,j.city,coalesce(summary,'Vehicle'),j.base_minor,now()+make_interval(mins=>p_minutes)) returning id into o;
 update job_assignments set status='offered' where id=p_job;
 insert into job_status_events(job_id,actor_id,status) values(p_job,auth.uid(),'offered');return o;
end$$;
create or replace function public.accept_job_offer(p_offer uuid) returns uuid language plpgsql security definer set search_path=public as $$declare o job_offers;j job_assignments;begin
 select * into o from job_offers where id=p_offer;
 if o.worker_id is distinct from auth.uid() then raise exception 'Offer not yours';end if;
 -- Serialize assignment and worker eligibility; a second winner observes the accepted status.
 select * into j from job_assignments where id=o.job_id for update;
 perform 1 from field_worker_profiles where worker_id=auth.uid() for update;
 select * into o from job_offers where id=p_offer for update;
 if o.status='accepted' and j.worker_id=auth.uid() then return j.id;end if;
 if j.status<>'offered' or o.status<>'offered' or o.deadline<=now() or not worker_eligible(auth.uid(),j.id) then raise exception 'Offer expired, unavailable, or worker offline';end if;
 update job_assignments set worker_id=auth.uid(),status='accepted' where id=j.id;
 update job_offers set status=case when id=p_offer then 'accepted' else 'expired' end where job_id=j.id and status='offered';
 insert into job_status_events(job_id,actor_id,status) values(j.id,auth.uid(),'accepted');
 insert into job_checklist_items(job_id,label) values(j.id,'Diagnose'),(j.id,'Repair / assist'),(j.id,'Safety test');
 insert into conversations(customer_id,business_id,job_id) values(j.customer_id,null,j.id);
 if j.emergency_request_id is not null then update emergency_requests set status='accepted',assigned_worker_id=auth.uid() where id=j.emergency_request_id;else update bookings set status='accepted' where id=j.booking_id;end if;
 return j.id;
end$$;
create or replace function public.decline_job_offer(p_offer uuid) returns void language plpgsql security definer set search_path=public as $$declare j uuid;begin
 update job_offers set status='declined' where id=p_offer and worker_id=auth.uid() and status='offered' returning job_id into j;
 if j is null then raise exception 'Offer unavailable';end if;
 insert into job_status_events(job_id,actor_id,status,reason) values(j,auth.uid(),'declined','Worker declined offer');
end$$;
create or replace function public.transition_field_job(p_job uuid,p_status text,p_reason text default '',p_lat double precision default null,p_lng double precision default null) returns void language plpgsql security definer set search_path=public as $$declare j job_assignments;ok boolean:=false;begin
 select * into j from job_assignments where id=p_job for update;
 if j.id is null or not job_participant(p_job) then raise exception 'Job access denied';end if;
 if j.status=p_status then return;end if;
 if j.worker_id=auth.uid() and job_worker(p_job) then
 ok:=(j.status='accepted' and p_status='en_route') or (j.status='en_route' and p_status='arrived') or (j.status='arrived' and p_status='in_progress') or (j.status='in_progress' and p_status='work_completed');
 if p_status='arrived' and p_lat is null and length(trim(p_reason))<5 then raise exception 'Manual arrival needs a reason';end if;
 if p_status='work_completed' and (exists(select 1 from job_checklist_items where job_id=p_job and not done) or length(trim(p_reason))<5 or exists(select 1 from extra_charge_requests where job_id=p_job and status='pending')) then raise exception 'Finish checklist and provide completion summary';end if;
 elsif j.customer_id=auth.uid() then ok:=(j.status='work_completed' and p_status='customer_confirmed') or (j.status in('requested','offered','accepted') and p_status='cancelled') or (j.status in('work_completed','customer_confirmed','closed') and p_status='disputed' and length(trim(p_reason))>=5);
 elsif field_manager(j.business_id) then ok:=(p_status='cancelled' and j.status not in('closed','cancelled','expired')) or (p_status='expired' and j.status in('requested','offered')) or (field_admin() and j.status='work_completed' and p_status='customer_confirmed' and length(trim(p_reason))>=10);end if;
 if not ok then raise exception 'Invalid or unauthorized transition: % to %',j.status,p_status;end if;
 if p_lat is not null and (p_lat not between -90 and 90 or p_lng is null or p_lng not between -180 and 180) then raise exception 'Invalid coordinates';end if;
 update job_assignments set status=p_status,started_at=case when p_status='in_progress' then now() else started_at end,completed_at=case when p_status='work_completed' then now() else completed_at end where id=p_job;
 insert into job_status_events(job_id,actor_id,status,reason) values(p_job,auth.uid(),p_status,coalesce(p_reason,'')||case when p_lat is not null then ' [GPS '||p_lat||','||p_lng||']' else '' end);
 if p_status in('work_completed','cancelled','expired','disputed') then delete from location_updates where job_id=p_job;end if;
 if p_status in('cancelled','expired') then update job_offers set status='expired' where job_id=p_job and status='offered';end if;
 if j.emergency_request_id is not null then update emergency_requests set status=case p_status when 'en_route' then 'en_route' when 'arrived' then 'arrived' when 'customer_confirmed' then 'completed' when 'cancelled' then 'cancelled' when 'expired' then 'unavailable' else status end where id=j.emergency_request_id;
 else if p_status in('in_progress','customer_confirmed','cancelled') then update bookings set status=case when p_status='customer_confirmed' then 'completed' else p_status end where id=j.booking_id;insert into booking_status_events(booking_id,actor_id,status) values(j.booking_id,auth.uid(),case when p_status='customer_confirmed' then 'completed' else p_status end);end if;end if;
end$$;
create or replace function public.set_job_check(p_item uuid,p_done boolean) returns void language plpgsql security definer set search_path=public as $$declare j uuid;begin select job_id into j from job_checklist_items where id=p_item;if not job_worker(j) or not exists(select 1 from job_assignments where id=j and status='in_progress') then raise exception 'Active job required';end if;update job_checklist_items set done=p_done where id=p_item;end$$;
create or replace function public.save_job_note(p_id uuid,p_job uuid,p_body text) returns void language plpgsql security definer set search_path=public as $$begin
 if exists(select 1 from job_work_notes where id=p_id and job_id=p_job and worker_id=auth.uid() and body=p_body) then return;end if;
 if not job_worker(p_job) then raise exception 'Active assignment required';end if;
 insert into job_work_notes(id,job_id,worker_id,body) values(p_id,p_job,auth.uid(),p_body) on conflict(id) do nothing;
 if not exists(select 1 from job_work_notes where id=p_id and job_id=p_job and worker_id=auth.uid() and body=p_body) then raise exception 'Conflicting note key';end if;
end$$;
create or replace function public.propose_job_charge(p_id uuid,p_job uuid,p_reason text,p_items jsonb) returns void language plpgsql security definer set search_path=public as $$declare j job_assignments;i jsonb;begin
 select * into j from job_assignments where id=p_job for update;
 if exists(select 1 from extra_charge_requests where id=p_id and job_id=p_job and worker_id=auth.uid()) then return;end if;
 if not job_worker(p_job) or j.status<>'in_progress' or length(trim(p_reason))<5 or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 20 then raise exception 'Active job, reason and charge items required';end if;
 insert into extra_charge_requests(id,job_id,worker_id,reason) values(p_id,p_job,auth.uid(),p_reason);
 for i in select * from jsonb_array_elements(p_items) loop insert into extra_charge_items(request_id,description,quantity,unit_minor) values(p_id,i->>'description',(i->>'quantity')::int,(i->>'unit_minor')::bigint);end loop;
 update job_assignments set status='awaiting_approval' where id=p_job;insert into job_status_events(job_id,actor_id,status,reason) values(p_job,auth.uid(),'awaiting_approval',p_reason);
end$$;
create or replace function public.decide_job_charge(p_request uuid,p_approve boolean) returns void language plpgsql security definer set search_path=public as $$declare r extra_charge_requests;j job_assignments;total bigint;begin
 select * into r from extra_charge_requests where id=p_request;
 select * into j from job_assignments where id=r.job_id for update;
 select * into r from extra_charge_requests where id=p_request for update;
 if j.customer_id is distinct from auth.uid() or r.status<>'pending' or j.status<>'awaiting_approval' then raise exception 'Customer approval required';end if;
 select sum(quantity::bigint*unit_minor) into total from extra_charge_items where request_id=p_request;
 update extra_charge_requests set status=case when p_approve then 'approved' else 'rejected' end,decided_at=now() where id=p_request;
 update job_assignments set status='in_progress',approved_extra_minor=approved_extra_minor+case when p_approve then total else 0 end where id=j.id;
 insert into job_status_events(job_id,actor_id,status,reason) values(j.id,auth.uid(),'in_progress',case when p_approve then 'Customer approved charges' else 'Customer rejected charges' end);
end$$;
create or replace function public.share_job_location(p_job uuid,p_lat double precision,p_lng double precision,p_accuracy double precision) returns void language plpgsql security definer set search_path=public as $$begin
 if not job_worker(p_job) or not exists(select 1 from job_assignments where id=p_job and status in('en_route','arrived','in_progress','awaiting_approval')) then raise exception 'Active navigation required';end if;
 insert into location_updates(job_id,worker_id,latitude,longitude,accuracy_m) values(p_job,auth.uid(),p_lat,p_lng,p_accuracy) on conflict(job_id) do update set latitude=excluded.latitude,longitude=excluded.longitude,accuracy_m=excluded.accuracy_m,updated_at=now();
end$$;
create or replace function public.stop_job_location(p_job uuid) returns void language plpgsql security definer set search_path=public as $$begin delete from location_updates where job_id=p_job and worker_id=auth.uid();end$$;
create or replace function public.job_contact(p_job uuid) returns table(full_name text,phone text,vehicle text) language plpgsql security definer set search_path=public as $$begin
 if not job_participant(p_job) or not exists(select 1 from job_assignments where id=p_job and worker_id is not null) then raise exception 'Accepted assignment required';end if;
 return query select p.full_name,p.phone,v.make||' '||v.model||' · '||v.registration from job_assignments j join profiles p on p.id=j.customer_id left join customer_vehicles v on v.id=j.vehicle_id where j.id=p_job;
end$$;
create or replace function public.record_job_payment(p_job uuid,p_status text,p_reference text) returns void language plpgsql security definer set search_path=public as $$declare j job_assignments;begin
 if not field_admin() and auth.role()<>'service_role' then raise exception 'Verified backend or administrator required';end if;
 select * into j from job_assignments where id=p_job for update;
 if j.id is null or p_status not in('processing','verified','failed','refunded') or length(trim(p_reference))<3 then raise exception 'Invalid payment update';end if;
 if j.payment_status='verified' and p_status='verified' then return;end if;
 if p_status='verified' and j.status<>'customer_confirmed' then raise exception 'Customer confirmation required';end if;
 if p_status='refunded' and j.payment_status<>'verified' then raise exception 'Only verified payments may be refunded';end if;
 if j.payment_status='verified' and p_status not in('verified','refunded') then raise exception 'Verified payment is final';end if;
 update job_assignments set payment_status=p_status,status=case when p_status='verified' then 'closed' when p_status='refunded' then 'disputed' else status end where id=p_job;
 if p_status='verified' then insert into worker_earnings(job_id,worker_id,gross_minor,earned_minor) values(p_job,j.worker_id,j.base_minor+j.approved_extra_minor,floor((j.base_minor+j.approved_extra_minor)::numeric*j.worker_share_bps/10000)::bigint) on conflict(job_id) do nothing;
 insert into job_status_events(job_id,actor_id,status,reason) values(p_job,auth.uid(),'closed','Verified payment');end if;
 insert into payments(field_job_id,amount_minor,status,gateway_reference) values(p_job,j.base_minor+j.approved_extra_minor,p_status,p_reference) on conflict(field_job_id) do update set status=excluded.status,gateway_reference=excluded.gateway_reference;
 insert into audit_events(actor_id,action,entity_id,detail) values(auth.uid(),'payment_'||p_status,p_job,jsonb_build_object('reference',p_reference));
end$$;
create or replace function public.create_worker_payout(p_worker uuid,p_reference text) returns uuid language plpgsql security definer set search_path=public as $$declare n uuid;total bigint;begin
 if not field_admin() then raise exception 'Administrator required';end if;perform 1 from field_worker_profiles where worker_id=p_worker for update;
 select sum(e.earned_minor) into total from worker_earnings e join job_assignments j on j.id=e.job_id where e.worker_id=p_worker and j.payment_status='verified' and not exists(select 1 from payout_items i where i.earning_id=e.id);
 if coalesce(total,0)<=0 then raise exception 'No unpaid verified earnings';end if;
 insert into payouts(worker_id,amount_minor,reference) values(p_worker,total,p_reference) returning id into n;
 insert into payout_items select n,e.id from worker_earnings e join job_assignments j on j.id=e.job_id where e.worker_id=p_worker and j.payment_status='verified' and not exists(select 1 from payout_items i where i.earning_id=e.id);
 insert into audit_events(actor_id,action,entity_id) values(auth.uid(),'create_payout',n);return n;
end$$;
create or replace function public.mark_worker_payout(p_payout uuid,p_paid boolean,p_reference text) returns void language plpgsql security definer set search_path=public as $$begin
 if not field_admin() or length(trim(p_reference))<3 then raise exception 'Administrator and settlement reference required';end if;
 update payouts set status=case when p_paid then 'paid' else 'failed' end,reference=p_reference where id=p_payout and status<>'paid';
 insert into audit_events(actor_id,action,entity_id,detail) values(auth.uid(),'settle_payout',p_payout,jsonb_build_object('paid',p_paid,'reference',p_reference));
end$$;
create or replace function public.mark_job_messages_read(p_conversation uuid) returns void language plpgsql security definer set search_path=public as $$begin
 if not exists(select 1 from conversations where id=p_conversation and job_participant(job_id)) then raise exception 'Conversation denied';end if;
 insert into job_message_reads values(p_conversation,auth.uid(),now()) on conflict(conversation_id,user_id) do update set read_at=excluded.read_at;
end$$;
create or replace function public.add_job_photo(p_job uuid,p_kind text,p_path text) returns void language plpgsql security definer set search_path=public as $$begin
 if not job_worker(p_job) or split_part(p_path,'/',1)<>p_job::text or split_part(p_path,'/',2)<>auth.uid()::text or not exists(select 1 from storage.objects where bucket_id='job-photos' and name=p_path) then raise exception 'Photo denied';end if;
 insert into job_photos(job_id,worker_id,kind,object_path) values(p_job,auth.uid(),p_kind,p_path) on conflict(object_path) do nothing;
end$$;
create or replace function public.add_message_attachment(p_message uuid,p_job uuid,p_path text) returns void language plpgsql security definer set search_path=public as $$begin
 if not job_participant(p_job) or split_part(p_path,'/',1)<>p_job::text or split_part(p_path,'/',2)<>auth.uid()::text or not exists(select 1 from messages m join conversations c on c.id=m.conversation_id where m.id=p_message and m.sender_id=auth.uid() and c.job_id=p_job) or not exists(select 1 from storage.objects where bucket_id='job-attachments' and name=p_path) then raise exception 'Attachment denied';end if;
 insert into message_attachments(message_id,job_id,object_path) values(p_message,p_job,p_path) on conflict(object_path) do nothing;
end$$;
-- Default PUBLIC execute is revoked from every function introduced here (no privilege-by-obscurity).
do $$declare f record;begin for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=any(array['field_admin','field_manager','job_participant','job_worker','worker_eligible','register_worker','add_worker_document','submit_worker_review','review_worker','link_worker_business','set_worker_availability','create_field_job','offer_field_job','accept_job_offer','decline_job_offer','transition_field_job','set_job_check','save_job_note','propose_job_charge','decide_job_charge','share_job_location','stop_job_location','job_contact','record_job_payment','create_worker_payout','mark_worker_payout','mark_job_messages_read','add_job_photo','add_message_attachment']) loop execute format('revoke all on function %s from public,anon',f.signature);execute format('grant execute on function %s to authenticated,service_role',f.signature);end loop;end$$;


-- ===== 202610040003_storage_realtime.sql =====
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
('worker-documents','worker-documents',false,10485760,array['image/jpeg','image/png','application/pdf']),
('job-photos','job-photos',false,10485760,array['image/jpeg','image/png']),
('job-attachments','job-attachments',false,10485760,array['image/jpeg','image/png','application/pdf']) on conflict(id) do nothing;
create policy field_docs_upload on storage.objects for insert to authenticated with check(bucket_id='worker-documents' and split_part(name,'/',1)=auth.uid()::text and exists(select 1 from public.field_worker_profiles where worker_id=auth.uid() and verification_status<>'approved'));
create policy field_docs_read on storage.objects for select to authenticated using(bucket_id='worker-documents' and (split_part(name,'/',1)=auth.uid()::text or public.field_admin()));
create policy field_photos_upload on storage.objects for insert to authenticated with check(bucket_id='job-photos' and split_part(name,'/',2)=auth.uid()::text and exists(select 1 from public.job_assignments j where j.id::text=split_part(name,'/',1) and public.job_worker(j.id)));
create policy field_photos_read on storage.objects for select to authenticated using(bucket_id='job-photos' and exists(select 1 from public.job_assignments j where j.id::text=split_part(name,'/',1) and public.job_participant(j.id)));
create policy field_attachments_upload on storage.objects for insert to authenticated with check(bucket_id='job-attachments' and split_part(name,'/',2)=auth.uid()::text and exists(select 1 from public.job_assignments j where j.id::text=split_part(name,'/',1) and public.job_participant(j.id) and j.status not in('closed','cancelled','expired')));
create policy field_attachments_read on storage.objects for select to authenticated using(bucket_id='job-attachments' and exists(select 1 from public.job_assignments j where j.id::text=split_part(name,'/',1) and public.job_participant(j.id)));
-- Purge expired current locations periodically with a scheduler/backend; never expose stale locations.
create or replace function public.purge_field_locations() returns void language plpgsql security definer set search_path=public as $$begin
 if not public.field_admin() and auth.role()<>'service_role' then raise exception 'Backend required';end if;
 delete from location_updates where updated_at<now()-interval '10 minutes';
end$$;
revoke all on function public.purge_field_locations() from public,anon;
grant execute on function public.purge_field_locations() to service_role,authenticated;
do $$declare t text;begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
 foreach t in array array['job_offers','job_assignments','job_status_events','extra_charge_requests','field_worker_profiles','worker_availability','notifications','messages'] loop
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then execute format('alter publication supabase_realtime add table public.%I',t);end if;
 end loop;end if;
end$$;
-- Extend shared payments, retaining the customer order/booking contracts.
alter table public.payments add column field_job_id uuid unique references public.job_assignments(id);
do $$declare c record;begin for c in select conname from pg_constraint where conrelid='public.payments'::regclass and contype='c' and pg_get_constraintdef(oid) like '%order_id%' and pg_get_constraintdef(oid) like '%booking_id%' loop execute format('alter table public.payments drop constraint %I',c.conname);end loop;end$$;
alter table public.payments add constraint payment_target check(num_nonnulls(order_id,booking_id,field_job_id)=1);
create policy field_payments_read on public.payments for select to authenticated using(field_job_id is not null and public.job_participant(field_job_id));
-- Keep cancellation initiated by older customer clients synchronized with the field extension.
create or replace function public.cancel_emergency(p_request uuid) returns void language plpgsql security definer set search_path=public as $$declare j uuid;v text;begin
 select id into j from job_assignments where emergency_request_id=p_request;
 if j is not null then perform transition_field_job(j,'cancelled','Customer cancelled');return;end if;
 select status into v from emergency_requests where id=p_request and customer_id=auth.uid() for update;
 if v is null or v not in('requested','accepted') then raise exception 'Emergency cannot be cancelled';end if;
 update emergency_requests set status='cancelled' where id=p_request;
end$$;
create or replace function public.cancel_booking(p_booking uuid) returns void language plpgsql security definer set search_path=public as $$declare j uuid;v text;begin
 select id into j from job_assignments where booking_id=p_booking;
 if j is not null then perform transition_field_job(j,'cancelled','Customer cancelled');return;end if;
 select status into v from bookings where id=p_booking and customer_id=auth.uid() for update;
 if v is null or v not in('requested','accepted','rescheduled') then raise exception 'Booking cannot be cancelled';end if;
 update bookings set status='cancelled' where id=p_booking;
 insert into booking_status_events(booking_id,actor_id,status) values(p_booking,auth.uid(),'cancelled');
end$$;


-- ===== 202610040004_summary_notifications.sql =====
create table public.worker_settings(worker_id uuid primary key references public.field_worker_profiles(worker_id),notifications_enabled boolean not null default true);
alter table public.worker_settings enable row level security;
revoke all on public.worker_settings from anon,authenticated;
grant select on public.worker_settings to authenticated;
create policy worker_settings_read on public.worker_settings for select to authenticated using(worker_id=auth.uid());
create or replace function public.set_worker_notifications(p_enabled boolean) returns void language plpgsql security definer set search_path=public as $$begin
 insert into worker_settings values(auth.uid(),p_enabled) on conflict(worker_id) do update set notifications_enabled=excluded.notifications_enabled;
end$$;
create or replace function public.field_summary(p_period text default 'month') returns jsonb language plpgsql stable security definer set search_path=public as $$declare u uuid:=auth.uid();start_at timestamptz;today_at timestamptz;begin
 if u is null then raise exception 'Authentication required';end if;
 today_at:=date_trunc('day',now() at time zone 'Africa/Dar_es_Salaam') at time zone 'Africa/Dar_es_Salaam';
 start_at:=case p_period when 'today' then today_at when 'week' then today_at-interval '6 days' when 'month' then date_trunc('month',now() at time zone 'Africa/Dar_es_Salaam') at time zone 'Africa/Dar_es_Salaam' else null end;
 if start_at is null then raise exception 'Invalid period';end if;
 return jsonb_build_object('today_jobs',(select count(*) from job_assignments where worker_id=u and created_at>=today_at),
 'today_earned',coalesce((select sum(e.earned_minor) from worker_earnings e join job_assignments j on j.id=e.job_id where e.worker_id=u and e.created_at>=today_at and j.payment_status='verified'),0),
 'period_earned',coalesce((select sum(e.earned_minor) from worker_earnings e join job_assignments j on j.id=e.job_id where e.worker_id=u and e.created_at>=start_at and j.payment_status='verified'),0),
 'period_jobs',(select count(*) from worker_earnings e join job_assignments j on j.id=e.job_id where e.worker_id=u and e.created_at>=start_at and j.payment_status='verified'),
 'pending_payouts',coalesce((select sum(amount_minor) from payouts where worker_id=u and status='pending'),0),
 'paid_payouts',coalesce((select sum(amount_minor) from payouts where worker_id=u and status='paid'),0),
 'unallocated',coalesce((select sum(e.earned_minor) from worker_earnings e join job_assignments j on j.id=e.job_id where e.worker_id=u and j.payment_status='verified' and not exists(select 1 from payout_items i where i.earning_id=e.id)),0));
end$$;
create or replace function public.field_notify() returns trigger language plpgsql security definer set search_path=public as $$declare recipient uuid;title_text text;body_text text;begin
 if tg_table_name='job_offers' then recipient:=new.worker_id;title_text:='New job offer';body_text:=new.title||' · '||new.approx_location;
 elsif tg_table_name='job_assignments' then if new.status=old.status and new.payment_status=old.payment_status then return new;end if;
 if new.worker_id is not null and new.worker_id is distinct from auth.uid() and not exists(select 1 from worker_settings where worker_id=new.worker_id and not notifications_enabled) then insert into notifications(recipient_id,title,body) values(new.worker_id,'Assignment updated',new.title||' · '||replace(new.status,'_',' ')||' · Payment '||new.payment_status);end if;recipient:=new.customer_id;title_text:='Job status updated';body_text:=new.title||' · '||replace(new.status,'_',' ');
 elsif tg_table_name='field_worker_profiles' then if new.verification_status=old.verification_status then return new;end if;recipient:=new.worker_id;title_text:='Worker verification';body_text:=replace(new.verification_status,'_',' ');
 end if;
 if not exists(select 1 from worker_settings where worker_id=recipient and not notifications_enabled) then insert into notifications(recipient_id,title,body) values(recipient,title_text,body_text);end if;return new;
end$$;
create trigger field_offer_notify after insert on public.job_offers for each row execute function public.field_notify();
create trigger field_job_notify after update on public.job_assignments for each row execute function public.field_notify();
create trigger field_worker_notify after update on public.field_worker_profiles for each row execute function public.field_notify();
revoke all on function public.set_worker_notifications(boolean),public.field_summary(text),public.field_notify() from public,anon;
grant execute on function public.set_worker_notifications(boolean),public.field_summary(text) to authenticated;


-- ===== 202610040005_reviews.sql =====
create table public.field_job_reviews(job_id uuid primary key references public.job_assignments(id),customer_id uuid not null references public.profiles(id),rating int not null check(rating between 1 and 5),body text not null default '',created_at timestamptz not null default now());
alter table public.field_job_reviews enable row level security;
revoke all on public.field_job_reviews from anon,authenticated;
grant select on public.field_job_reviews to authenticated;
create policy field_reviews_read on public.field_job_reviews for select to authenticated using(public.job_participant(job_id));
create or replace function public.review_field_job(p_job uuid,p_rating int,p_body text) returns void language plpgsql security definer set search_path=public as $$begin
 if not exists(select 1 from job_assignments where id=p_job and customer_id=auth.uid() and status in('customer_confirmed','closed')) then raise exception 'Confirmed customer job required';end if;
 insert into field_job_reviews(job_id,customer_id,rating,body) values(p_job,auth.uid(),p_rating,left(p_body,1500));
end$$;
create or replace function public.job_unread_count(p_conversation uuid) returns bigint language plpgsql stable security definer set search_path=public as $$begin
 if not exists(select 1 from conversations where id=p_conversation and job_participant(job_id)) then raise exception 'Conversation denied';end if;
 return(select count(*) from messages m where m.conversation_id=p_conversation and m.sender_id<>auth.uid() and m.created_at>coalesce((select read_at from job_message_reads where conversation_id=p_conversation and user_id=auth.uid()),'-infinity'::timestamptz));
end$$;
revoke all on function public.review_field_job(uuid,int,text),public.job_unread_count(uuid) from public,anon;
grant execute on function public.review_field_job(uuid,int,text),public.job_unread_count(uuid) to authenticated;
-- Keep amounts in the integer range safely representable by mobile JavaScript.
alter table public.job_assignments add constraint field_fee_mobile_range check(base_minor<=100000000000 and approved_extra_minor<=100000000000);
create or replace function public.field_worker_relationship(w uuid,b uuid) returns boolean language sql stable security definer set search_path=public as $$select exists(select 1 from field_worker_profiles p where p.worker_id=w and p.verification_status='approved' and (p.independent or exists(select 1 from worker_business_memberships m join business_members bm on bm.business_id=m.business_id and bm.user_id=w join businesses biz on biz.id=m.business_id where m.worker_id=w and m.business_id=b and m.approved and biz.verification_status='approved' and biz.is_published)))$$;
create or replace function public.job_worker(j uuid) returns boolean language sql stable security definer set search_path=public as $$select exists(select 1 from job_assignments where id=j and worker_id=auth.uid() and field_worker_relationship(worker_id,business_id) and status in('accepted','en_route','arrived','in_progress','awaiting_approval'))$$;
revoke all on function public.field_worker_relationship(uuid,uuid) from public,anon;
grant execute on function public.field_worker_relationship(uuid,uuid) to authenticated,service_role;
-- Legacy business-message writes must not bypass the job-message state checks.
alter policy messages_insert on public.messages with check(sender_id=auth.uid() and exists(select 1 from public.conversations c where c.id=conversation_id and c.job_id is null and (c.customer_id=auth.uid() or public.is_business_member(c.business_id))));
create or replace function public.field_manager(b uuid) returns boolean language sql stable security definer set search_path=public as $$select public.field_admin() or exists(select 1 from business_members bm join businesses biz on biz.id=bm.business_id where bm.business_id=b and bm.user_id=auth.uid() and bm.member_role in('owner','manager') and biz.verification_status='approved' and biz.is_published)$$;
create or replace function public.job_participant(j uuid) returns boolean language sql stable security definer set search_path=public as $$select exists(select 1 from job_assignments where id=j and (customer_id=auth.uid() or (worker_id=auth.uid() and field_worker_relationship(worker_id,business_id)) or field_manager(business_id)))$$;
do $$declare t text;begin if exists(select 1 from pg_publication where pubname='supabase_realtime') then foreach t in array array['worker_earnings','payouts','worker_settings','job_checklist_items','job_work_notes','job_photos','extra_charge_items','field_job_reviews','message_attachments'] loop if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then execute format('alter publication supabase_realtime add table public.%I',t);end if;end loop;end if;end$$;


-- ===== 202610040101_provider_schema.sql =====
-- Prerequisites: original customer schema + previously delivered field extension.
-- One shared Supabase project; no duplicate Auth users, profiles, inventory or transactions.
alter table public.businesses add column contact_phone text,add column contact_email text,add column owner_name text,add column address text,add column service_area text,add column service_radius_km int not null default 10 check(service_radius_km between 1 and 500),add column notifications_enabled boolean not null default true,add column phone_verified boolean not null default false;
create table public.provider_applications(business_id uuid primary key references public.businesses(id),applicant_id uuid not null references public.profiles(id),requested_capabilities text[] not null,created_at timestamptz not null default now());
create table public.verification_submissions(id uuid primary key default gen_random_uuid(),business_id uuid not null unique references public.businesses(id),status text not null default 'draft' check(status in('draft','pending','approved','rejected')),reason text,submitted_at timestamptz,created_at timestamptz not null default now());
create table public.verification_documents(id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id),submission_id uuid not null references public.verification_submissions(id),kind text not null check(kind in('identity','license','address')),object_path text not null unique,created_at timestamptz not null default now());
create table public.business_locations(business_id uuid primary key references public.businesses(id),location_text text not null,city text not null,latitude double precision check(latitude between -90 and 90),longitude double precision check(longitude between -180 and 180));
create table public.business_hours(business_id uuid references public.businesses(id),day int check(day between 0 and 6),opens text,closes text,closed boolean not null default false,primary key(business_id,day));
create table public.service_categories(id uuid primary key default gen_random_uuid(),name text not null unique);
insert into public.service_categories(name) values('Maintenance'),('Repair'),('Diagnostics'),('Wash'),('Roadside') on conflict do nothing;
alter table public.services add column category_id uuid references public.service_categories(id),add column duration_minutes int not null default 60 check(duration_minutes between 5 and 1440),add column service_area text;
alter table public.products add column condition text not null default 'new' check(condition in('new','used','refurbished')),add column low_stock_at int not null default 5 check(low_stock_at>=0),add constraint provider_price_range check(price_minor<=100000000000);
create table public.product_images(id uuid primary key default gen_random_uuid(),product_id uuid not null references public.products(id),business_id uuid not null references public.businesses(id),object_path text not null unique,created_at timestamptz not null default now());
create table public.inventory_movements(id uuid primary key,product_id uuid not null references public.products(id),business_id uuid not null references public.businesses(id),delta int not null,reason text not null,actor_id uuid,order_id uuid references public.orders(id),created_at timestamptz not null default now());
alter table public.bookings add column agreed_minor bigint check(agreed_minor between 0 and 100000000000);
alter table public.bookings drop constraint bookings_status_check;
alter table public.bookings add constraint bookings_status_check check(status in('requested','accepted','rescheduled','in_progress','completion_pending','completed','declined','cancelled'));
create table public.booking_reschedule_proposals(id uuid primary key default gen_random_uuid(),booking_id uuid not null references public.bookings(id),business_id uuid not null references public.businesses(id),proposed_at timestamptz not null,status text not null default 'pending' check(status in('pending','accepted','declined')),reason text not null,created_at timestamptz not null default now());
create unique index booking_pending_reschedule on public.booking_reschedule_proposals(booking_id) where status='pending';
alter table public.quotations add column note text not null default '';
create table public.provider_order_fulfillments(order_id uuid references public.orders(id),business_id uuid references public.businesses(id),status text not null default 'requested' check(status in('requested','accepted','processing','ready','completed','cancelled')),stock_released boolean not null default false,updated_at timestamptz not null default now(),primary key(order_id,business_id));
create table public.provider_order_events(id bigint generated always as identity primary key,order_id uuid references public.orders(id),business_id uuid references public.businesses(id),actor_id uuid,status text not null,reason text,created_at timestamptz not null default now());
create table public.business_staff_permissions(business_id uuid references public.businesses(id),user_id uuid references public.profiles(id),permissions text[] not null default array['view','messages'],available boolean not null default true,primary key(business_id,user_id));
create table public.staff_invitations(id uuid primary key default gen_random_uuid(),business_id uuid references public.businesses(id),email text not null,member_role text not null check(member_role in('manager','staff')),permissions text[] not null,token uuid not null unique default gen_random_uuid(),expires_at timestamptz not null default now()+interval '7 days',accepted_by uuid references public.profiles(id),created_at timestamptz not null default now());
create table public.staff_assignments(booking_id uuid primary key references public.bookings(id),business_id uuid not null references public.businesses(id),user_id uuid not null references public.profiles(id),created_at timestamptz not null default now());
create table public.conversation_links(conversation_id uuid primary key references public.conversations(id),booking_id uuid references public.bookings(id),quotation_id uuid references public.quotations(id),order_id uuid references public.orders(id),check(num_nonnulls(booking_id,quotation_id,order_id)=1));
create table public.conversation_participants(conversation_id uuid references public.conversations(id),user_id uuid references public.profiles(id),read_at timestamptz not null default '-infinity',primary key(conversation_id,user_id));
create table public.provider_message_attachments(id uuid primary key default gen_random_uuid(),message_id uuid not null references public.messages(id),conversation_id uuid not null references public.conversations(id),business_id uuid not null references public.businesses(id),object_path text not null unique,created_at timestamptz not null default now());
create table public.business_earnings(id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id),payment_id uuid not null references public.payments(id),gross_minor bigint not null,fee_minor bigint not null,net_minor bigint not null,created_at timestamptz not null default now(),unique(business_id,payment_id),check(net_minor=gross_minor-fee_minor and net_minor>=0));
create table public.business_payouts(id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id),amount_minor bigint not null check(amount_minor>0),status text not null default 'pending' check(status in('pending','paid','failed')),reference text unique,created_at timestamptz not null default now());
create table public.business_payout_items(payout_id uuid references public.business_payouts(id),earning_id uuid unique references public.business_earnings(id),primary key(payout_id,earning_id));
create table public.subscriptions(business_id uuid primary key references public.businesses(id),plan text not null default 'free',status text not null default 'inactive' check(status in('inactive','active','expired')),ends_at timestamptz);
create table public.provider_listing_events(id bigint generated always as identity primary key,business_id uuid references public.businesses(id),target_id uuid,kind text,status text,actor_id uuid,created_at timestamptz not null default now());
create or replace function public.provider_member(b uuid) returns boolean language sql stable security definer set search_path=public as $$select field_admin() or exists(select 1 from business_members where business_id=b and user_id=auth.uid())$$;
create or replace function public.provider_can(b uuid,a text) returns boolean language sql stable security definer set search_path=public as $$select field_admin() or exists(select 1 from business_members m join businesses biz on biz.id=m.business_id where m.business_id=b and m.user_id=auth.uid() and biz.verification_status='approved' and biz.is_published and (m.member_role in('owner','manager') or exists(select 1 from business_staff_permissions p where p.business_id=b and p.user_id=auth.uid() and a=any(p.permissions))))$$;
create or replace function public.provider_owner(b uuid) returns boolean language sql stable security definer set search_path=public as $$select field_admin() or exists(select 1 from business_members where business_id=b and user_id=auth.uid() and member_role='owner')$$;
create or replace function public.provider_capability(b uuid,c text) returns boolean language sql stable security definer set search_path=public as $$select exists(select 1 from business_capabilities where business_id=b and capability=c)$$;
create or replace function public.provider_conversation(c uuid) returns boolean language sql stable security definer set search_path=public as $$select exists(select 1 from conversations where id=c and business_id is not null and (customer_id=auth.uid() or provider_can(business_id,'messages')))$$;
do $$declare t text;begin foreach t in array array['provider_applications','verification_submissions','verification_documents','business_locations','business_hours','service_categories','product_images','inventory_movements','booking_reschedule_proposals','provider_order_fulfillments','provider_order_events','business_staff_permissions','staff_invitations','staff_assignments','conversation_links','conversation_participants','provider_message_attachments','business_earnings','business_payouts','business_payout_items','subscriptions','provider_listing_events'] loop execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from anon,authenticated',t);execute format('grant select on public.%I to authenticated',t);end loop;end$$;
create policy applications_read on public.provider_applications for select to authenticated using(provider_member(business_id));
create policy verification_read on public.verification_submissions for select to authenticated using(provider_member(business_id));
create policy verification_docs_read on public.verification_documents for select to authenticated using(provider_owner(business_id));
create policy locations_read on public.business_locations for select to authenticated using(provider_member(business_id) or exists(select 1 from businesses where id=business_id and verification_status='approved' and is_published));
create policy hours_read on public.business_hours for select to authenticated using(provider_member(business_id) or exists(select 1 from businesses where id=business_id and verification_status='approved' and is_published));
create policy categories_read on public.service_categories for select to authenticated using(true);
create policy product_images_read on public.product_images for select to authenticated using(provider_can(business_id,'products') or exists(select 1 from products p join businesses b on b.id=p.business_id where p.id=product_id and p.status='published' and b.verification_status='approved' and b.is_published));
create policy inventory_read on public.inventory_movements for select to authenticated using(provider_can(business_id,'inventory'));
create policy proposals_read on public.booking_reschedule_proposals for select to authenticated using(provider_can(business_id,'bookings') or exists(select 1 from bookings where id=booking_id and customer_id=auth.uid()));
create policy fulfillments_read on public.provider_order_fulfillments for select to authenticated using(provider_can(business_id,'orders') or exists(select 1 from orders where id=order_id and customer_id=auth.uid()));
create policy provider_events_read on public.provider_order_events for select to authenticated using(provider_can(business_id,'orders') or exists(select 1 from orders where id=order_id and customer_id=auth.uid()));
create policy staff_permissions_read on public.business_staff_permissions for select to authenticated using(provider_owner(business_id) or (user_id=auth.uid() and provider_member(business_id)));
create policy invites_read on public.staff_invitations for select to authenticated using(provider_owner(business_id));
create policy assignments_provider_read on public.staff_assignments for select to authenticated using(provider_can(business_id,'bookings'));
create policy conversation_links_read on public.conversation_links for select to authenticated using(provider_conversation(conversation_id));
create policy conversation_participants_read on public.conversation_participants for select to authenticated using(user_id=auth.uid() and provider_conversation(conversation_id));
create policy provider_attachments_read on public.provider_message_attachments for select to authenticated using(provider_conversation(conversation_id));
create policy business_earnings_read on public.business_earnings for select to authenticated using(provider_can(business_id,'finance'));
create policy business_payouts_read on public.business_payouts for select to authenticated using(provider_can(business_id,'finance'));
create policy business_payout_items_read on public.business_payout_items for select to authenticated using(exists(select 1 from business_payouts p where p.id=payout_id and provider_can(p.business_id,'finance')));
create policy subscriptions_read on public.subscriptions for select to authenticated using(provider_member(business_id));
create policy listing_events_read on public.provider_listing_events for select to authenticated using(provider_member(business_id));
-- Tighten the old "any business member" policies to the actual granted module permissions.
alter policy services_read on public.services using((active and exists(select 1 from businesses b where b.id=business_id and b.verification_status='approved' and b.is_published)) or provider_can(business_id,'services'));
alter policy products_read on public.products using((status='published' and exists(select 1 from businesses b where b.id=business_id and b.verification_status='approved' and b.is_published)) or provider_can(business_id,'products'));
alter policy bookings_read on public.bookings using(customer_id=auth.uid() or provider_can(business_id,'bookings'));
alter policy booking_events_read on public.booking_status_events using(exists(select 1 from bookings b where b.id=booking_id and (b.customer_id=auth.uid() or provider_can(b.business_id,'bookings'))));
alter policy quote_requests_read on public.quotation_requests using(customer_id=auth.uid() or provider_can(business_id,'quotes'));
alter policy quotes_read on public.quotations using(customer_id=auth.uid() or provider_can(business_id,'quotes'));
alter policy quote_items_read on public.quotation_items using(exists(select 1 from quotations q where q.id=quotation_id and (q.customer_id=auth.uid() or provider_can(q.business_id,'quotes'))));
alter policy order_items_read on public.order_items using(exists(select 1 from orders o where o.id=order_id and o.customer_id=auth.uid()) or provider_can(business_id,'orders'));
alter policy conversations_read on public.conversations using((job_id is null and provider_conversation(id)));
alter policy messages_read on public.messages using(exists(select 1 from conversations c where c.id=conversation_id and c.job_id is null and provider_conversation(c.id)));
alter policy messages_insert on public.messages with check(sender_id=auth.uid() and exists(select 1 from conversations c where c.id=conversation_id and c.job_id is null and provider_conversation(c.id)));
-- Customer and field policies remain intact. Providers do not get raw access to all customer profiles or full multi-seller order headers.
create index on public.business_earnings(business_id,created_at desc);
create index on public.provider_order_events(business_id,created_at desc);

create policy provider_compatibility_read on public.product_vehicle_compatibility for select to authenticated using(exists(select 1 from products p where p.id=product_id and provider_can(p.business_id,'products')));

insert into provider_applications(business_id,applicant_id,requested_capabilities)
select b.id,(select user_id from business_members where business_id=b.id and member_role='owner' order by user_id limit 1),coalesce((select array_agg(capability) from business_capabilities where business_id=b.id),array['garage']::text[]) from businesses b where exists(select 1 from business_members where business_id=b.id and member_role='owner') on conflict do nothing;
insert into verification_submissions(business_id,status) select business_id,case when b.verification_status='approved' then 'approved' else 'draft' end from provider_applications a join businesses b on b.id=a.business_id on conflict do nothing;
insert into subscriptions(business_id) select business_id from provider_applications on conflict do nothing;


-- ===== 202610040102_provider_workflows.sql =====
create or replace function public.provider_register(p_id uuid,p_name text,p_owner text,p_phone text,p_email text,p_city text,p_address text,p_description text,p_area text,p_capabilities text[]) returns uuid language plpgsql security definer set search_path=public as $$begin
 if auth.uid() is null or length(trim(p_name))<2 or length(trim(p_owner))<2 or length(trim(p_phone))<7 or length(trim(p_city))<2 or length(trim(p_address))<5 or cardinality(p_capabilities)<1 or not p_capabilities<@array['garage','parts','dealer','rental','towing','driver','wash']::text[] then raise exception 'Complete the business registration';end if;
 if exists(select 1 from businesses where id=p_id) then if not provider_owner(p_id) then raise exception 'Business access denied';end if;return p_id;end if;
 if (select count(*) from business_members where user_id=auth.uid() and member_role='owner')>=10 then raise exception 'Business limit reached';end if;
 insert into businesses(id,name,city,description,contact_phone,contact_email,owner_name,address,service_area) values(p_id,trim(p_name),trim(p_city),p_description,trim(p_phone),trim(p_email),trim(p_owner),trim(p_address),p_area);
 insert into business_members values(p_id,auth.uid(),'owner');insert into provider_applications values(p_id,auth.uid(),p_capabilities,now());
 insert into verification_submissions(business_id) values(p_id);insert into business_locations values(p_id,p_address,p_city,null,null);insert into subscriptions(business_id) values(p_id);
 insert into business_hours(business_id,day,opens,closes) select p_id,n,'08:00','18:00' from generate_series(0,6) n;
 insert into audit_events(actor_id,action,entity_id) values(auth.uid(),'provider_register',p_id);return p_id;
end$$;
create or replace function public.provider_update_profile(p_business uuid,p_name text,p_phone text,p_email text,p_address text,p_city text,p_description text,p_area text,p_radius int,p_notifications boolean,p_hours jsonb) returns void language plpgsql security definer set search_path=public as $$declare h jsonb;begin
 if not provider_owner(p_business) or length(trim(p_name))<2 or length(trim(p_phone))<7 or jsonb_typeof(p_hours)<>'array' or jsonb_array_length(p_hours)<>7 then raise exception 'Owner and valid profile required';end if;
 update businesses set name=p_name,contact_phone=p_phone,contact_email=p_email,address=p_address,city=p_city,description=p_description,service_area=p_area,service_radius_km=p_radius,notifications_enabled=p_notifications where id=p_business;
 update business_locations set city=p_city,location_text=p_address where business_id=p_business;
 delete from business_hours where business_id=p_business;
 for h in select * from jsonb_array_elements(p_hours) loop
 if not coalesce((h->>'closed')::boolean,false) and ((h->>'opens')!~'^([01][0-9]|2[0-3]):[0-5][0-9]$' or (h->>'closes')!~'^([01][0-9]|2[0-3]):[0-5][0-9]$' or (h->>'opens')>=(h->>'closes')) then raise exception 'Use valid opening/closing times';end if;
 insert into business_hours values(p_business,(h->>'day')::int,h->>'opens',h->>'closes',coalesce((h->>'closed')::boolean,false));end loop;
end$$;
create or replace function public.provider_request_capabilities(p_business uuid,p_capabilities text[]) returns void language plpgsql security definer set search_path=public as $$begin
 if not provider_owner(p_business) or cardinality(p_capabilities)<1 or not p_capabilities<@array['garage','parts','dealer','rental','towing','driver','wash']::text[] then raise exception 'Invalid capability request';end if;
 update provider_applications set requested_capabilities=p_capabilities where business_id=p_business;
 insert into audit_events(actor_id,action,entity_id,detail) values(auth.uid(),'request_capabilities',p_business,to_jsonb(p_capabilities));
end$$;
create or replace function public.provider_add_document(p_business uuid,p_kind text,p_path text) returns void language plpgsql security definer set search_path=public as $$declare sid uuid;begin
 if not provider_owner(p_business) or split_part(p_path,'/',1)<>p_business::text or not exists(select 1 from storage.objects where bucket_id='provider-verification' and name=p_path) then raise exception 'Verification document denied';end if;
 select id into sid from verification_submissions where business_id=p_business;
 insert into verification_documents(business_id,submission_id,kind,object_path) values(p_business,sid,p_kind,p_path) on conflict(object_path) do nothing;
end$$;
create or replace function public.provider_submit(p_business uuid) returns void language plpgsql security definer set search_path=public as $$declare k text;begin
 if not provider_owner(p_business) then raise exception 'Owner required';end if;
 foreach k in array array['identity','license','address'] loop if not exists(select 1 from verification_documents where business_id=p_business and kind=k) then raise exception 'Missing required % document',k;end if;end loop;
 update verification_submissions set status='pending',reason=null,submitted_at=now() where business_id=p_business and status<>'approved';update businesses set verification_status='pending' where id=p_business and verification_status<>'approved';
end$$;
create or replace function public.provider_review(p_business uuid,p_approve boolean,p_reason text,p_capabilities text[]) returns void language plpgsql security definer set search_path=public as $$declare k text;begin
 if not field_admin() then raise exception 'Administrator required';end if;
 if p_approve then foreach k in array array['identity','license','address'] loop if not exists(select 1 from verification_documents where business_id=p_business and kind=k) then raise exception 'Documents missing';end if;end loop;
 if cardinality(p_capabilities)<1 or not p_capabilities<@array['garage','parts','dealer','rental','towing','driver','wash']::text[] or not exists(select 1 from provider_applications where business_id=p_business and p_capabilities<@requested_capabilities) then raise exception 'Approve requested capabilities only';end if;
 else if length(trim(p_reason))<3 then raise exception 'Rejection reason required';end if;end if;
 update businesses set verification_status=case when p_approve then 'approved' else 'rejected' end,is_published=p_approve where id=p_business;
 update verification_submissions set status=case when p_approve then 'approved' else 'rejected' end,reason=case when p_approve then null else p_reason end where business_id=p_business;
 if p_approve then delete from business_capabilities where business_id=p_business;insert into business_capabilities select p_business,unnest(p_capabilities);end if;
 insert into audit_events(actor_id,action,entity_id,detail) values(auth.uid(),'provider_review',p_business,jsonb_build_object('approved',p_approve,'reason',p_reason));
 insert into notifications(recipient_id,title,body) select user_id,'Business verification',case when p_approve then 'Approved' else 'Rejected: '||p_reason end from business_members where business_id=p_business and member_role='owner';
end$$;
create or replace function public.provider_save_service(p_id uuid,p_business uuid,p_name text,p_description text,p_price bigint,p_duration int,p_category uuid,p_area text,p_active boolean) returns uuid language plpgsql security definer set search_path=public as $$begin
 if not provider_can(p_business,'services') or not (provider_capability(p_business,'garage') or provider_capability(p_business,'wash') or provider_capability(p_business,'towing')) or length(trim(p_name))<2 or p_price not between 0 and 100000000000 then raise exception 'Service permission or fields invalid';end if;
 if exists(select 1 from services where id=p_id and business_id<>p_business) then raise exception 'Service belongs to another business';end if;
 insert into services(id,business_id,name,description,base_price_minor,duration_minutes,category_id,service_area,active) values(p_id,p_business,p_name,p_description,p_price,p_duration,p_category,p_area,p_active) on conflict(id) do update set name=excluded.name,description=excluded.description,base_price_minor=excluded.base_price_minor,duration_minutes=excluded.duration_minutes,category_id=excluded.category_id,service_area=excluded.service_area,active=excluded.active;return p_id;
end$$;
create or replace function public.provider_booking_action(p_booking uuid,p_status text,p_reason text default '',p_new_time timestamptz default null) returns void language plpgsql security definer set search_path=public as $$declare b bookings;fee bigint;begin
 select * into b from bookings where id=p_booking for update;
 if not provider_can(b.business_id,'bookings') then raise exception 'Booking permission denied';end if;
 if exists(select 1 from job_assignments where booking_id=p_booking and status not in('cancelled','expired')) then raise exception 'Use the assigned field job workflow';end if;
 if p_status=b.status then return;end if;
 if p_status='propose_time' then
 if b.status not in('requested','accepted','rescheduled') or p_new_time<=now() or p_new_time>now()+interval '90 days' or length(trim(p_reason))<3 then raise exception 'Invalid reschedule proposal';end if;
 insert into booking_reschedule_proposals(booking_id,business_id,proposed_at,reason) values(p_booking,b.business_id,p_new_time,p_reason);
 insert into booking_status_events(booking_id,actor_id,status,reason) values(p_booking,auth.uid(),'reschedule_proposed',p_reason);return;
 end if;
 if not ((b.status='requested' and p_status in('accepted','declined')) or (b.status in('accepted','rescheduled') and p_status='in_progress') or (b.status='in_progress' and p_status='completion_pending') or (b.status in('requested','accepted','rescheduled') and p_status='cancelled')) then raise exception 'Invalid booking transition';end if;
 if p_status in('declined','cancelled') and length(trim(p_reason))<3 then raise exception 'Reason required';end if;
 if p_status='in_progress' and exists(select 1 from booking_reschedule_proposals where booking_id=p_booking and status='pending') then raise exception 'Customer must decide reschedule first';end if;
 select base_price_minor into fee from services where id=b.service_id;
 update bookings set status=p_status,agreed_minor=case when p_status='accepted' then coalesce(agreed_minor,fee) else agreed_minor end where id=p_booking;
 insert into booking_status_events(booking_id,actor_id,status,reason) values(p_booking,auth.uid(),p_status,p_reason);
 insert into notifications(recipient_id,title,body) values(b.customer_id,'Booking updated',replace(p_status,'_',' '));
end$$;
create or replace function public.customer_decide_reschedule(p_proposal uuid,p_accept boolean) returns void language plpgsql security definer set search_path=public as $$declare p booking_reschedule_proposals;b bookings;begin
 select * into p from booking_reschedule_proposals where id=p_proposal;
 select * into b from bookings where id=p.booking_id for update;
 select * into p from booking_reschedule_proposals where id=p_proposal for update;
 if b.customer_id is distinct from auth.uid() or p.status<>'pending' or b.status not in('requested','accepted','rescheduled') or p.proposed_at<=now() then raise exception 'Reschedule unavailable';end if;
 update booking_reschedule_proposals set status=case when p_accept then 'accepted' else 'declined' end where id=p_proposal;
 if p_accept then update bookings set status='rescheduled',requested_at=p.proposed_at,agreed_minor=coalesce(agreed_minor,(select base_price_minor from services where id=b.service_id)) where id=b.id;end if;
 insert into booking_status_events(booking_id,actor_id,status,reason) values(b.id,auth.uid(),case when p_accept then 'rescheduled' else 'reschedule_declined' end,p.reason);
end$$;
create or replace function public.customer_confirm_booking(p_booking uuid) returns void language plpgsql security definer set search_path=public as $$declare b bookings;begin
 select * into b from bookings where id=p_booking for update;
 if b.customer_id is distinct from auth.uid() or b.status<>'completion_pending' then raise exception 'Completed work confirmation required';end if;
 update bookings set status='completed' where id=p_booking;insert into booking_status_events(booking_id,actor_id,status) values(p_booking,auth.uid(),'completed');
end$$;
create or replace function public.provider_booking_detail(p_booking uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$declare b bookings;begin
 select * into b from bookings where id=p_booking;if not provider_can(b.business_id,'bookings') and b.customer_id is distinct from auth.uid() then raise exception 'Booking denied';end if;
 return jsonb_build_object('booking',to_jsonb(b),'customer',(select jsonb_build_object('name',full_name,'phone',phone) from profiles where id=b.customer_id),'vehicle',(select jsonb_build_object('make',make,'model',model,'year',year,'registration',registration) from customer_vehicles where id=b.vehicle_id),'service',(select jsonb_build_object('name',name,'price',base_price_minor) from services where id=b.service_id));
end$$;
alter table public.quotations add column booking_id uuid references public.bookings(id);
create or replace function public.provider_send_quote(p_id uuid,p_request uuid,p_booking uuid,p_valid_until timestamptz,p_note text,p_items jsonb) returns uuid language plpgsql security definer set search_path=public as $$declare r quotation_requests;i jsonb;total bigint:=0;begin
 select * into r from quotation_requests where id=p_request;
 if not provider_can(r.business_id,'quotes') or p_valid_until<=now() or p_valid_until>now()+interval '90 days' or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 30 then raise exception 'Quotation unavailable';end if;
 if exists(select 1 from quotations where id=p_id and request_id=p_request and business_id=r.business_id) then return p_id;end if;
 if p_booking is not null and not exists(select 1 from bookings where id=p_booking and customer_id=r.customer_id and vehicle_id=r.vehicle_id and business_id=r.business_id and status in('requested','accepted','rescheduled')) then raise exception 'Booking mismatch';end if;
 for i in select * from jsonb_array_elements(p_items) loop if (i->>'quantity')::int not between 1 and 1000 or (i->>'unit_price_minor')::bigint not between 0 and 100000000 or length(trim(i->>'description'))<1 then raise exception 'Invalid quotation item';end if;total:=total+(i->>'quantity')::bigint*(i->>'unit_price_minor')::bigint;end loop;
 insert into quotations(id,request_id,customer_id,business_id,total_minor,status,valid_until,note,booking_id) values(p_id,p_request,r.customer_id,r.business_id,total,'sent',p_valid_until,p_note,p_booking);
 for i in select * from jsonb_array_elements(p_items) loop insert into quotation_items(quotation_id,description,quantity,unit_price_minor) values(p_id,i->>'description',(i->>'quantity')::int,(i->>'unit_price_minor')::bigint);end loop;
 insert into notifications(recipient_id,title,body) values(r.customer_id,'Quotation received','Review and accept before it becomes an agreed price.');return p_id;
end$$;
create or replace function public.decide_quotation(p_quotation uuid,p_accept boolean) returns void language plpgsql security definer set search_path=public as $$declare q quotations;sum_minor bigint;begin
 select * into q from quotations where id=p_quotation for update;
 if q.customer_id is distinct from auth.uid() or q.status<>'sent' or q.valid_until<=now() then raise exception 'Quotation unavailable or expired';end if;
 select sum(quantity::bigint*unit_price_minor) into sum_minor from quotation_items where quotation_id=p_quotation;
 if sum_minor<>q.total_minor then raise exception 'Quotation total mismatch';end if;
 if p_accept and q.booking_id is not null then
 perform 1 from bookings where id=q.booking_id and status in('requested','accepted','rescheduled') for update;
 if not found then raise exception 'Booking no longer editable';end if;update bookings set agreed_minor=q.total_minor where id=q.booking_id;
 insert into booking_status_events(booking_id,actor_id,status,reason) values(q.booking_id,auth.uid(),'quotation_accepted','Customer accepted agreed price');end if;
 update quotations set status=case when p_accept then 'accepted' else 'declined' end where id=p_quotation;
end$$;


-- ===== 202610040103_catalog_orders_staff.sql =====
create or replace function public.provider_save_product(p_id uuid,p_business uuid,p_name text,p_brand text,p_part text,p_oem text,p_description text,p_price bigint,p_stock int,p_condition text,p_threshold int,p_publish boolean,p_compatibility jsonb) returns uuid language plpgsql security definer set search_path=public as $$declare c jsonb;begin
 if not provider_can(p_business,'products') or not provider_capability(p_business,'parts') or length(trim(p_name))<2 or p_price not between 0 and 100000000000 or p_stock<0 or jsonb_typeof(p_compatibility)<>'array' or jsonb_array_length(p_compatibility)>30 then raise exception 'Product permission or fields invalid';end if;
 if exists(select 1 from products where id=p_id and business_id<>p_business) then raise exception 'Product belongs to another business';end if;
 insert into products(id,business_id,name,brand,part_number,oem_reference,description,price_minor,stock_quantity,condition,low_stock_at,status) values(p_id,p_business,p_name,p_brand,p_part,p_oem,p_description,p_price,p_stock,p_condition,p_threshold,case when p_publish then 'published' else 'draft' end) on conflict(id) do update set name=excluded.name,brand=excluded.brand,part_number=excluded.part_number,oem_reference=excluded.oem_reference,description=excluded.description,price_minor=excluded.price_minor,condition=excluded.condition,low_stock_at=excluded.low_stock_at,status=excluded.status;
 delete from product_vehicle_compatibility where product_id=p_id;
 for c in select * from jsonb_array_elements(p_compatibility) loop insert into product_vehicle_compatibility(product_id,make,model,year_from,year_to,verified) values(p_id,c->>'make',c->>'model',(c->>'year_from')::int,(c->>'year_to')::int,false);end loop;return p_id;
end$$;
create or replace function public.provider_inventory_adjust(p_id uuid,p_product uuid,p_delta int,p_reason text) returns void language plpgsql security definer set search_path=public as $$declare p products;begin
 select * into p from products where id=p_product for update;
 if not provider_can(p.business_id,'inventory') or length(trim(p_reason))<3 or p_delta=0 or abs(p_delta::bigint)>1000000 then raise exception 'Inventory permission or adjustment invalid';end if;
 if exists(select 1 from inventory_movements where id=p_id and product_id=p_product and delta=p_delta and reason=p_reason) then return;end if;
 if p.stock_quantity+p_delta<0 then raise exception 'Stock cannot be negative';end if;
 perform set_config('app.inventory_reason',p_reason,true);perform set_config('app.inventory_id',p_id::text,true);
 update products set stock_quantity=stock_quantity+p_delta where id=p_product;
 perform set_config('app.inventory_reason','',true);perform set_config('app.inventory_id','',true);
end$$;
create or replace function public.provider_inventory_audit() returns trigger language plpgsql security definer set search_path=public as $$declare delta_value int;movement_id uuid;begin
 if tg_op='INSERT' then delta_value:=new.stock_quantity;else delta_value:=new.stock_quantity-old.stock_quantity;end if;
 if delta_value<>0 then movement_id:=coalesce(nullif(current_setting('app.inventory_id',true),'')::uuid,gen_random_uuid());insert into inventory_movements(id,product_id,business_id,delta,reason,actor_id) values(movement_id,new.id,new.business_id,delta_value,coalesce(nullif(current_setting('app.inventory_reason',true),''),'Initial stock / customer reservation'),auth.uid());end if;return new;
end$$;
create trigger provider_stock_audit after insert or update of stock_quantity on public.products for each row execute function public.provider_inventory_audit();
create or replace function public.provider_create_fulfillment() returns trigger language plpgsql security definer set search_path=public as $$begin insert into provider_order_fulfillments(order_id,business_id) values(new.order_id,new.business_id) on conflict do nothing;return new;end$$;
create trigger provider_order_split after insert on public.order_items for each row execute function public.provider_create_fulfillment();
insert into public.provider_order_fulfillments(order_id,business_id) select distinct order_id,business_id from public.order_items on conflict do nothing;
create or replace function public.provider_order_list(p_business uuid,p_offset int default 0) returns jsonb language plpgsql stable security definer set search_path=public as $$begin
 if not provider_can(p_business,'orders') then raise exception 'Orders permission denied';end if;
 return coalesce((select jsonb_agg(to_jsonb(r)) from (select o.id,f.status,o.payment_status,o.created_at,o.delivery_method,o.delivery_address,(select sum(i.quantity::bigint*i.unit_price_minor) from order_items i where i.order_id=o.id and i.business_id=p_business) as own_total_minor,(select full_name from profiles where id=o.customer_id) as customer_name from orders o join provider_order_fulfillments f on f.order_id=o.id where f.business_id=p_business order by o.created_at desc limit 30 offset greatest(p_offset,0))r),'[]'::jsonb);
end$$;
create or replace function public.provider_order_action(p_order uuid,p_business uuid,p_status text,p_reason text default '') returns void language plpgsql security definer set search_path=public as $$declare f provider_order_fulfillments;o orders;stock_item record;header_status text;begin
 select * into o from orders where id=p_order for update;
 select * into f from provider_order_fulfillments where order_id=p_order and business_id=p_business for update;
 if f.order_id is null or not provider_can(p_business,'orders') then raise exception 'Order permission denied';end if;
 if f.status=p_status then return;end if;
 if not ((f.status='requested' and p_status='accepted') or (f.status='accepted' and p_status='processing') or (f.status='processing' and p_status='ready') or (f.status='ready' and p_status='completed') or (f.status in('requested','accepted','processing') and p_status='cancelled')) then raise exception 'Invalid order transition';end if;
 if p_status='completed' and o.payment_status<>'verified' then raise exception 'Verified payment required before fulfillment completion';end if;
 if p_status='cancelled' then
 if o.payment_status in('processing','verified','refunded') or length(trim(p_reason))<3 then raise exception 'Paid order cancellation requires authorized refund workflow';end if;
 if not f.stock_released then
 for stock_item in select product_id,quantity from order_items where order_id=p_order and business_id=p_business order by product_id loop perform set_config('app.inventory_reason','Cancelled reservation released',true);update products set stock_quantity=stock_quantity+stock_item.quantity where id=stock_item.product_id;end loop;
 end if;
 end if;
 update provider_order_fulfillments set status=p_status,stock_released=stock_released or p_status='cancelled',updated_at=now() where order_id=p_order and business_id=p_business;
 insert into provider_order_events(order_id,business_id,actor_id,status,reason) values(p_order,p_business,auth.uid(),p_status,p_reason);
 select case when bool_and(status='cancelled') then 'cancelled' when bool_and(status in('completed','cancelled')) then 'completed' when bool_and(status in('ready','completed','cancelled')) then 'ready' when bool_or(status='processing') then 'processing' when bool_or(status in('accepted','ready','completed')) then 'accepted' else 'requested' end into header_status from provider_order_fulfillments where order_id=p_order;
 update orders set status=header_status,subtotal_minor=(select coalesce(sum(i.quantity::bigint*i.unit_price_minor),0) from order_items i join provider_order_fulfillments ff on ff.order_id=i.order_id and ff.business_id=i.business_id where i.order_id=p_order and ff.status<>'cancelled'),total_minor=(select coalesce(sum(i.quantity::bigint*i.unit_price_minor),0)+case when header_status='cancelled' then 0 else o.delivery_minor end from order_items i join provider_order_fulfillments ff on ff.order_id=i.order_id and ff.business_id=i.business_id where i.order_id=p_order and ff.status<>'cancelled') where id=p_order;
 insert into order_status_events(order_id,actor_id,status) values(p_order,auth.uid(),header_status);
end$$;
create or replace function public.provider_staff_invite(p_business uuid,p_email text,p_role text,p_permissions text[]) returns uuid language plpgsql security definer set search_path=public as $$declare t uuid;begin
 if not provider_owner(p_business) or not provider_can(p_business,'staff') or p_email!~'^[^ @]+@[^ @]+\.[^ @]+$' or p_role not in('manager','staff') or not p_permissions<@array['view','bookings','services','products','inventory','orders','quotes','messages','finance','dispatch','staff']::text[] then raise exception 'Owner and valid invitation required';end if;
 insert into staff_invitations(business_id,email,member_role,permissions) values(p_business,lower(trim(p_email)),p_role,p_permissions) returning token into t;return t;
end$$;
create or replace function public.provider_accept_invite(p_token uuid) returns void language plpgsql security definer set search_path=public as $$declare i staff_invitations;e text;begin
 select * into i from staff_invitations where token=p_token for update;
 select lower(email) into e from auth.users where id=auth.uid();
 if i.id is null or i.email is distinct from e or i.expires_at<=now() or i.accepted_by is not null then raise exception 'Invitation expired or email mismatch';end if;
 if exists(select 1 from business_members where business_id=i.business_id and user_id=auth.uid() and member_role='owner') then raise exception 'Cannot replace owner membership';end if;
 insert into business_members values(i.business_id,auth.uid(),i.member_role) on conflict(business_id,user_id) do update set member_role=excluded.member_role;
 insert into business_staff_permissions values(i.business_id,auth.uid(),i.permissions,true) on conflict(business_id,user_id) do update set permissions=excluded.permissions;
 update staff_invitations set accepted_by=auth.uid() where id=i.id;
 insert into audit_events(actor_id,action,entity_id) values(auth.uid(),'accept_business_invite',i.business_id);
end$$;
create or replace function public.provider_manage_staff(p_business uuid,p_user uuid,p_available boolean,p_remove boolean) returns void language plpgsql security definer set search_path=public as $$begin
 if not provider_owner(p_business) or not provider_can(p_business,'staff') or not exists(select 1 from business_members where business_id=p_business and user_id=p_user and member_role<>'owner') then raise exception 'Owner and non-owner staff required';end if;
 if p_remove then delete from business_staff_permissions where business_id=p_business and user_id=p_user;delete from business_members where business_id=p_business and user_id=p_user;delete from worker_business_memberships where business_id=p_business and worker_id=p_user;
 else update business_staff_permissions set available=p_available where business_id=p_business and user_id=p_user;end if;
 insert into audit_events(actor_id,action,entity_id,detail) values(auth.uid(),'manage_business_staff',p_business,jsonb_build_object('user',p_user,'removed',p_remove));
end$$;
create or replace function public.provider_assign_staff(p_booking uuid,p_user uuid) returns void language plpgsql security definer set search_path=public as $$declare b bookings;begin select * into b from bookings where id=p_booking;
 if not provider_can(b.business_id,'dispatch') or not exists(select 1 from business_members where business_id=b.business_id and user_id=p_user) or exists(select 1 from business_staff_permissions where business_id=b.business_id and user_id=p_user and not available) then raise exception 'Staff assignment denied';end if;
 insert into staff_assignments values(p_booking,b.business_id,p_user,now()) on conflict(booking_id) do update set user_id=excluded.user_id;
end$$;
create or replace function public.provider_contact_thread(p_business uuid,p_customer uuid,p_kind text,p_target uuid) returns uuid language plpgsql security definer set search_path=public as $$declare c uuid;begin
 if not provider_can(p_business,'messages') then raise exception 'Messages permission denied';end if;
 if not ((p_kind='booking' and exists(select 1 from bookings where id=p_target and business_id=p_business and customer_id=p_customer)) or (p_kind='quote' and exists(select 1 from quotations where id=p_target and business_id=p_business and customer_id=p_customer)) or (p_kind='order' and exists(select 1 from orders o join order_items i on i.order_id=o.id where o.id=p_target and i.business_id=p_business and o.customer_id=p_customer))) then raise exception 'Conversation transaction mismatch';end if;
 insert into conversations(customer_id,business_id) values(p_customer,p_business) on conflict(customer_id,business_id) do update set updated_at=now() returning id into c;
 insert into conversation_links(conversation_id,booking_id,quotation_id,order_id) values(c,case when p_kind='booking' then p_target end,case when p_kind='quote' then p_target end,case when p_kind='order' then p_target end) on conflict(conversation_id) do update set booking_id=excluded.booking_id,quotation_id=excluded.quotation_id,order_id=excluded.order_id;
 return c;
end$$;
create or replace function public.provider_unread(p_conversation uuid,p_mark boolean default false) returns bigint language plpgsql security definer set search_path=public as $$declare n bigint;begin
 if not provider_conversation(p_conversation) then raise exception 'Conversation denied';end if;
 select count(*) into n from messages where conversation_id=p_conversation and sender_id<>auth.uid() and created_at>coalesce((select read_at from conversation_participants where conversation_id=p_conversation and user_id=auth.uid()),'-infinity'::timestamptz);
 if p_mark then insert into conversation_participants values(p_conversation,auth.uid(),now()) on conflict(conversation_id,user_id) do update set read_at=excluded.read_at;end if;return n;
end$$;
create or replace function public.provider_save_listing(p_id uuid,p_business uuid,p_kind text,p_title text,p_description text,p_city text,p_price bigint,p_publish boolean) returns uuid language plpgsql security definer set search_path=public as $$declare t text;cap text;begin
 t:=case p_kind when 'car' then 'car_listings' when 'rental' then 'rental_vehicles' when 'driver' then 'driver_offers' else null end;cap:=case p_kind when 'car' then 'dealer' when 'rental' then 'rental' when 'driver' then 'driver' end;
 if t is null or not provider_can(p_business,'products') or not provider_capability(p_business,cap) or length(trim(p_title))<2 or p_price not between 0 and 100000000000 then raise exception 'Listing unavailable';end if;
 if exists(select 1 from car_listings where id=p_id and business_id<>p_business) or exists(select 1 from rental_vehicles where id=p_id and business_id<>p_business) or exists(select 1 from driver_offers where id=p_id and business_id<>p_business) then raise exception 'Listing belongs to another business';end if;
 execute format('insert into %I(id,business_id,title,description,city,price_minor,status) values($1,$2,$3,$4,$5,$6,$7) on conflict(id) do update set title=excluded.title,description=excluded.description,city=excluded.city,price_minor=excluded.price_minor,status=excluded.status',t) using p_id,p_business,p_title,p_description,p_city,p_price,case when p_publish then 'published' else 'draft' end;return p_id;
end$$;
create policy provider_cars_read on public.car_listings for select to authenticated using(provider_can(business_id,'products'));
create policy provider_rentals_read on public.rental_vehicles for select to authenticated using(provider_can(business_id,'products'));
create policy provider_drivers_read on public.driver_offers for select to authenticated using(provider_can(business_id,'products'));
create policy provider_inquiries_read on public.marketplace_inquiries for select to authenticated using(exists(select 1 from car_listings l where l.id=listing_id and provider_can(l.business_id,'products')));
create policy provider_reservations_read on public.rental_reservations for select to authenticated using(exists(select 1 from rental_vehicles l where l.id=vehicle_id and provider_can(l.business_id,'bookings')));
create policy provider_driver_requests_read on public.driver_requests for select to authenticated using(exists(select 1 from driver_offers l where l.id=offer_id and provider_can(l.business_id,'bookings')));
create or replace function public.provider_market_action(p_target uuid,p_kind text,p_status text) returns void language plpgsql security definer set search_path=public as $$declare b uuid;s text;begin
 if p_kind='rental' then select l.business_id,r.status into b,s from rental_reservations r join rental_vehicles l on l.id=r.vehicle_id where r.id=p_target for update of r;
 elsif p_kind='driver' then select l.business_id,r.status into b,s from driver_requests r join driver_offers l on l.id=r.offer_id where r.id=p_target for update of r;else raise exception 'Invalid request';end if;
 if p_kind='rental' then perform 1 from rental_vehicles where id=(select vehicle_id from rental_reservations where id=p_target) for update;end if;
 if not provider_can(b,'bookings') or not ((s='requested' and p_status in('accepted','cancelled')) or (s='accepted' and p_status in('completed','cancelled'))) then raise exception 'Invalid reservation transition';end if;
 if p_kind='rental' and p_status='accepted' and exists(select 1 from rental_reservations a join rental_reservations n on n.vehicle_id=a.vehicle_id where n.id=p_target and a.id<>n.id and a.status='accepted' and a.starts_at<n.ends_at and a.ends_at>n.starts_at) then raise exception 'Vehicle already reserved';end if;
 if p_kind='rental' then update rental_reservations set status=p_status where id=p_target;else update driver_requests set status=p_status where id=p_target;end if;
 insert into provider_listing_events(business_id,target_id,kind,status,actor_id) values(b,p_target,p_kind,p_status,auth.uid());
end$$;


-- ===== 202610040104_finance_storage.sql =====
alter table public.businesses add column commission_bps int not null default 1000 check(commission_bps between 0 and 10000);
create unique index provider_booking_payment on public.payments(booking_id) where booking_id is not null;
create unique index provider_order_payment on public.payments(order_id) where order_id is not null;
create or replace function public.provider_record_payment(p_kind text,p_target uuid,p_status text,p_reference text) returns void language plpgsql security definer set search_path=public as $$declare amount_value bigint;pid uuid;previous text;r record;fee bigint;begin
 if not field_admin() and auth.role()<>'service_role' then raise exception 'Verified backend or administrator required';end if;
 if p_status not in('processing','verified','failed','refunded') or length(trim(p_reference))<3 then raise exception 'Invalid payment update';end if;
 if p_kind='booking' then
 perform 1 from bookings where id=p_target for update;
 if exists(select 1 from job_assignments where booking_id=p_target) then raise exception 'Field job payment uses its own verified settlement workflow';end if;
 select agreed_minor into amount_value from bookings where id=p_target and status='completed';
 select id,status into pid,previous from payments where booking_id=p_target;
 elsif p_kind='order' then perform 1 from orders where id=p_target for update;
 select total_minor into amount_value from orders where id=p_target and status in('ready','completed');select id,status into pid,previous from payments where order_id=p_target;
 else raise exception 'Invalid transaction kind';end if;
 if amount_value is null then raise exception 'Confirmed work or ready order required';end if;
 if previous='refunded' then if p_status='refunded' then return;else raise exception 'Refunded payment is final';end if;end if;
 if previous='verified' and p_status='verified' then return;end if;
 if previous='verified' and p_status<>'refunded' then raise exception 'Verified payment is final';end if;
 if p_status='refunded' and previous is distinct from 'verified' then raise exception 'Only verified payment can be refunded';end if;
 if p_status='refunded' then
 perform 1 from businesses b where b.id in(select business_id from business_earnings where payment_id=pid) order by b.id for update;
 if exists(select 1 from business_payout_items i join business_earnings e on e.id=i.earning_id where e.payment_id=pid) then raise exception 'Allocated earnings require an administrator recovery workflow before refund';end if;end if;
 if pid is null then insert into payments(booking_id,order_id,amount_minor,status,gateway_reference) values(case when p_kind='booking' then p_target end,case when p_kind='order' then p_target end,amount_value,p_status,p_reference) returning id into pid;else update payments set status=p_status,gateway_reference=p_reference where id=pid;end if;
 if p_kind='order' then update orders set payment_status=p_status where id=p_target;end if;
 if p_status='verified' then
 if p_kind='booking' then select business_id into r from bookings where id=p_target;select floor(amount_value::numeric*commission_bps/10000)::bigint into fee from businesses where id=r.business_id;insert into business_earnings(business_id,payment_id,gross_minor,fee_minor,net_minor) values(r.business_id,pid,amount_value,fee,amount_value-fee) on conflict do nothing;
 else for r in select i.business_id,sum(i.quantity::bigint*i.unit_price_minor) as subtotal from order_items i join provider_order_fulfillments f on f.order_id=i.order_id and f.business_id=i.business_id where i.order_id=p_target and f.status<>'cancelled' group by i.business_id loop select floor(r.subtotal::numeric*commission_bps/10000)::bigint into fee from businesses where id=r.business_id;insert into business_earnings(business_id,payment_id,gross_minor,fee_minor,net_minor) values(r.business_id,pid,r.subtotal,fee,r.subtotal-fee) on conflict do nothing;end loop;end if;
 end if;
 insert into audit_events(actor_id,action,entity_id,detail) values(auth.uid(),'provider_payment_'||p_status,p_target,jsonb_build_object('reference',p_reference));
end$$;
create or replace function public.provider_set_commission(p_business uuid,p_bps int) returns void language plpgsql security definer set search_path=public as $$begin if not field_admin() then raise exception 'Administrator required';end if;update businesses set commission_bps=p_bps where id=p_business;insert into audit_events(actor_id,action,entity_id,detail) values(auth.uid(),'set_commission',p_business,jsonb_build_object('bps',p_bps));end$$;
create or replace function public.provider_create_payout(p_business uuid,p_reference text) returns uuid language plpgsql security definer set search_path=public as $$declare pid uuid;amount_value bigint;begin
 if not field_admin() then raise exception 'Administrator required';end if;perform 1 from businesses where id=p_business for update;
 select sum(e.net_minor) into amount_value from business_earnings e join payments p on p.id=e.payment_id where e.business_id=p_business and p.status='verified' and not exists(select 1 from business_payout_items i where i.earning_id=e.id);
 if coalesce(amount_value,0)<=0 then raise exception 'No unallocated verified earnings';end if;
 insert into business_payouts(business_id,amount_minor,reference) values(p_business,amount_value,p_reference) returning id into pid;
 insert into business_payout_items select pid,e.id from business_earnings e join payments p on p.id=e.payment_id where e.business_id=p_business and p.status='verified' and not exists(select 1 from business_payout_items i where i.earning_id=e.id);return pid;
end$$;
create or replace function public.provider_settle_payout(p_payout uuid,p_reference text,p_paid boolean) returns void language plpgsql security definer set search_path=public as $$begin if not field_admin() or length(trim(p_reference))<3 then raise exception 'Administrator and settlement reference required';end if;perform 1 from business_payouts where id=p_payout for update;if p_paid and exists(select 1 from business_payout_items i join business_earnings e on e.id=i.earning_id join payments p on p.id=e.payment_id where i.payout_id=p_payout and p.status<>'verified') then raise exception 'Payout includes unavailable earnings';end if;update business_payouts set status=case when p_paid then 'paid' else 'failed' end,reference=p_reference where id=p_payout and status<>'paid';insert into audit_events(actor_id,action,entity_id,detail) values(auth.uid(),'provider_settle_payout',p_payout,jsonb_build_object('reference',p_reference,'paid',p_paid));end$$;
create or replace function public.provider_summary(p_business uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$declare start_at timestamptz;finance boolean;begin
 if not provider_can(p_business,'view') then raise exception 'Dashboard permission denied';end if;
 start_at:=date_trunc('month',now() at time zone 'Africa/Dar_es_Salaam') at time zone 'Africa/Dar_es_Salaam';finance:=provider_can(p_business,'finance');
 return jsonb_build_object('bookings',(select count(*) from bookings where business_id=p_business),'completed_bookings',(select count(*) from bookings where business_id=p_business and status='completed'),'active_services',(select count(*) from services where business_id=p_business and active),'products',(select count(*) from products where business_id=p_business and status='published'),
 'gross',case when finance then coalesce((select sum(e.gross_minor) from business_earnings e join payments p on p.id=e.payment_id where e.business_id=p_business and e.created_at>=start_at and p.status='verified'),0) end,
 'fees',case when finance then coalesce((select sum(e.fee_minor) from business_earnings e join payments p on p.id=e.payment_id where e.business_id=p_business and e.created_at>=start_at and p.status='verified'),0) end,
 'net',case when finance then coalesce((select sum(e.net_minor) from business_earnings e join payments p on p.id=e.payment_id where e.business_id=p_business and e.created_at>=start_at and p.status='verified'),0) end,
 'pending_payouts',case when finance then coalesce((select sum(amount_minor) from business_payouts where business_id=p_business and status='pending'),0) end,
 'paid_payouts',case when finance then coalesce((select sum(amount_minor) from business_payouts where business_id=p_business and status='paid'),0) end,
 'refunds',case when finance then coalesce((select sum(e.gross_minor) from business_earnings e join payments p on p.id=e.payment_id where e.business_id=p_business and p.status='refunded'),0) end,
 'rating',(select avg(rating)::numeric(3,2) from reviews where business_id=p_business),
 'unread',(select count(*) from messages m join conversations c on c.id=m.conversation_id where c.business_id=p_business and m.sender_id<>auth.uid() and m.created_at>coalesce((select read_at from conversation_participants where conversation_id=c.id and user_id=auth.uid()),'-infinity'::timestamptz)),
 'top_services',coalesce((select jsonb_agg(to_jsonb(r)) from (select s.name,count(*) as jobs from bookings b join services s on s.id=b.service_id where b.business_id=p_business and b.status='completed' group by s.name order by count(*) desc limit 5)r),'[]'::jsonb));
end$$;
create or replace function public.provider_staff_list(p_business uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$begin if not provider_can(p_business,'staff') then raise exception 'Staff permission denied';end if;return coalesce((select jsonb_agg(jsonb_build_object('id',m.user_id,'name',p.full_name,'role',m.member_role,'available',coalesce(s.available,true),'permissions',coalesce(s.permissions,array[]::text[]))) from business_members m join profiles p on p.id=m.user_id left join business_staff_permissions s on s.business_id=m.business_id and s.user_id=m.user_id where m.business_id=p_business),'[]'::jsonb);end$$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('provider-verification','provider-verification',false,10485760,array['image/jpeg','image/png','application/pdf']),('provider-products','provider-products',false,10485760,array['image/jpeg','image/png']),('provider-attachments','provider-attachments',false,10485760,array['image/jpeg','image/png','application/pdf']) on conflict(id) do nothing;
create policy provider_verification_upload on storage.objects for insert to authenticated with check(bucket_id='provider-verification' and exists(select 1 from businesses b where b.id::text=split_part(storage.objects.name,'/',1) and provider_owner(b.id)));
create policy provider_verification_file_read on storage.objects for select to authenticated using(bucket_id='provider-verification' and exists(select 1 from businesses b where b.id::text=split_part(storage.objects.name,'/',1) and provider_owner(b.id)));
create policy provider_product_upload on storage.objects for insert to authenticated with check(bucket_id='provider-products' and exists(select 1 from businesses b where b.id::text=split_part(storage.objects.name,'/',1) and provider_can(b.id,'products')));
create policy provider_product_file_read on storage.objects for select to authenticated using(bucket_id='provider-products' and (exists(select 1 from businesses b where b.id::text=split_part(storage.objects.name,'/',1) and provider_can(b.id,'products')) or exists(select 1 from product_images i join products p on p.id=i.product_id join businesses b on b.id=p.business_id where i.object_path=storage.objects.name and p.status='published' and b.verification_status='approved' and b.is_published)));
create policy provider_attachment_upload on storage.objects for insert to authenticated with check(bucket_id='provider-attachments' and split_part(storage.objects.name,'/',2)=auth.uid()::text and exists(select 1 from conversations c where c.id::text=split_part(storage.objects.name,'/',1) and provider_conversation(c.id)));
create policy provider_attachment_file_read on storage.objects for select to authenticated using(bucket_id='provider-attachments' and exists(select 1 from conversations c where c.id::text=split_part(storage.objects.name,'/',1) and provider_conversation(c.id)));
create or replace function public.provider_add_product_image(p_product uuid,p_path text) returns void language plpgsql security definer set search_path=public as $$declare b uuid;begin select business_id into b from products where id=p_product;if not provider_can(b,'products') or split_part(p_path,'/',1)<>b::text or not exists(select 1 from storage.objects where bucket_id='provider-products' and name=p_path) then raise exception 'Product photo denied';end if;insert into product_images(product_id,business_id,object_path) values(p_product,b,p_path) on conflict(object_path) do nothing;end$$;
create or replace function public.provider_add_attachment(p_message uuid,p_path text) returns void language plpgsql security definer set search_path=public as $$declare c uuid;b uuid;begin select m.conversation_id,cc.business_id into c,b from messages m join conversations cc on cc.id=m.conversation_id where m.id=p_message and m.sender_id=auth.uid();if not provider_conversation(c) or split_part(p_path,'/',1)<>c::text or split_part(p_path,'/',2)<>auth.uid()::text or not exists(select 1 from storage.objects where bucket_id='provider-attachments' and name=p_path) then raise exception 'Attachment denied';end if;insert into provider_message_attachments(message_id,conversation_id,business_id,object_path) values(p_message,c,b,p_path) on conflict(object_path) do nothing;end$$;
create or replace function public.provider_dispatch_workers(p_job uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$declare b uuid;begin select business_id into b from job_assignments where id=p_job;if not field_manager(b) or not provider_can(b,'dispatch') then raise exception 'Dispatch denied';end if;return coalesce((select jsonb_agg(jsonb_build_object('id',w.worker_id,'name',p.full_name,'city',w.city)) from field_worker_profiles w join profiles p on p.id=w.worker_id where worker_eligible(w.worker_id,p_job)),'[]'::jsonb);end$$;
create or replace function public.provider_assignment_candidates(p_business uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$begin if not provider_can(p_business,'dispatch') then raise exception 'Assignment denied';end if;return coalesce((select jsonb_agg(jsonb_build_object('id',m.user_id,'name',p.full_name)) from business_members m join profiles p on p.id=m.user_id left join business_staff_permissions a on a.business_id=m.business_id and a.user_id=m.user_id where m.business_id=p_business and coalesce(a.available,true)),'[]'::jsonb);end$$;
-- Expose only explicitly authorized functions; helper/trigger functions cannot be invoked directly by clients.
do $$declare f record;begin for f in select p.oid::regprocedure as signature,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and (p.proname like 'provider_%' or p.proname in('customer_confirm_booking','customer_decide_reschedule')) loop execute format('revoke all on function %s from public,anon,authenticated',f.signature);if f.proname not in('provider_inventory_audit','provider_create_fulfillment') then execute format('grant execute on function %s to authenticated,service_role',f.signature);end if;end loop;end$$;
do $$declare t text;begin if exists(select 1 from pg_publication where pubname='supabase_realtime') then foreach t in array array['businesses','business_capabilities','business_staff_permissions','business_members','bookings','booking_status_events','quotation_requests','quotations','orders','order_items','provider_order_fulfillments','provider_order_events','products','services','conversations','provider_message_attachments','business_earnings','business_payouts','verification_submissions'] loop if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then execute format('alter publication supabase_realtime add table public.%I',t);end if;end loop;end if;end$$;


-- ===== 202610040201_admin_security.sql =====
-- Additive admin extension. The customer, field and provider migrations are prerequisites.
create table public.admin_permissions(key text primary key,label text not null);
insert into admin_permissions values ('overview','Overview'),('verification','Verification'),('users.read','User records'),('users.manage','Suspend accounts'),('admins.manage','Administrator roles'),('bookings','Booking operations'),('dispatch','Emergency dispatch'),('moderation','Marketplace moderation'),('finance','Finance'),('support','Customer support'),('reports','Reports'),('settings','Platform settings'),('audit','Audit history'),('legacy.all','Legacy super administrator');
create table public.admin_role_templates(role text primary key,permissions text[] not null);
insert into admin_role_templates values('super_admin',array['*']),('administrator',array['overview','verification','users.read','bookings','dispatch','moderation','support','reports','audit']),('verification_officer',array['overview','verification']),('finance_administrator',array['overview','finance','reports','audit']),('customer_support',array['overview','support','bookings']),('marketplace_moderator',array['overview','moderation']);
create table public.admin_role_assignments(user_id uuid primary key references public.profiles(id),role text not null references public.admin_role_templates(role),permissions text[] not null,active boolean not null default true,created_at timestamptz not null default now());
insert into admin_role_assignments(user_id,role,permissions) select user_id,'super_admin',array['*'] from platform_admins;
create table public.account_suspensions(user_id uuid primary key references public.profiles(id),suspended boolean not null,reason text not null,actor_id uuid references public.profiles(id),updated_at timestamptz not null default now());
create table public.admin_invitations(id uuid primary key default gen_random_uuid(),email text not null,role text not null references public.admin_role_templates(role),permissions text[] not null,token uuid unique not null default gen_random_uuid(),expires_at timestamptz not null default now()+interval '7 days',accepted_by uuid references public.profiles(id),created_at timestamptz not null default now());
create table public.platform_settings(key text primary key,value jsonb not null,updated_at timestamptz not null default now());
insert into platform_settings values('general','{"name":"AutoCare Tanzania","email":"","phone":""}',now()),('security','{"enforce_mfa":false}',now()),('integrations','{"payment_provider":"","payout_provider":"","maps":"","push":""}',now()),('notification_templates','{"verification":"Your application has been reviewed","booking":"Booking updated"}',now());
create table public.verification_decisions(id uuid primary key default gen_random_uuid(),kind text not null check(kind in('provider','worker')),target_id uuid not null,decision text not null check(decision in('approved','changes_requested','rejected')),reason text not null,actor_id uuid not null references public.profiles(id),created_at timestamptz not null default now());
create table public.listing_moderation_events(id uuid primary key default gen_random_uuid(),kind text not null,target_id uuid not null,business_id uuid not null references public.businesses(id),previous_status text,decision text not null,reason text not null,actor_id uuid references public.profiles(id),created_at timestamptz not null default now());
alter table public.products drop constraint products_status_check;
alter table public.products add constraint products_status_check check(status in('draft','pending','published','rejected','removed'));
alter table public.services add column moderation_status text not null default 'published' check(moderation_status in('draft','pending','published','rejected','removed'));
create table public.support_tickets(id uuid primary key default gen_random_uuid(),customer_id uuid not null references public.profiles(id),business_id uuid references public.businesses(id),booking_id uuid references public.bookings(id),order_id uuid references public.orders(id),subject text not null check(length(trim(subject)) between 3 and 200),priority text not null default 'normal' check(priority in('low','normal','high','urgent')),status text not null default 'open' check(status in('open','in_progress','escalated','resolved')),assigned_to uuid references public.admin_role_assignments(user_id),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),check(num_nonnulls(booking_id,order_id)<=1));
create table public.support_ticket_messages(id uuid primary key default gen_random_uuid(),ticket_id uuid not null references public.support_tickets(id),sender_id uuid not null references public.profiles(id),body text not null check(length(trim(body)) between 1 and 4000),created_at timestamptz not null default now());
create table public.support_internal_notes(id uuid primary key default gen_random_uuid(),ticket_id uuid not null references public.support_tickets(id),actor_id uuid not null references public.profiles(id),body text not null check(length(trim(body)) between 1 and 4000),created_at timestamptz not null default now());
create table public.support_attachments(id uuid primary key default gen_random_uuid(),ticket_id uuid not null references public.support_tickets(id),uploader_id uuid not null references public.profiles(id),object_path text not null unique,created_at timestamptz not null default now());
create table public.dispute_resolutions(id uuid primary key default gen_random_uuid(),ticket_id uuid not null references public.support_tickets(id),actor_id uuid not null references public.profiles(id),reason text not null,approved_adjustment_minor bigint not null default 0 check(approved_adjustment_minor>=0),created_at timestamptz not null default now());
create table public.reconciliation_exceptions(id uuid primary key default gen_random_uuid(),payment_id uuid references public.payments(id),reference text not null,reason text not null,status text not null default 'open' check(status in('open','resolved')),actor_id uuid references public.profiles(id),created_at timestamptz not null default now());
create table public.admin_payout_approvals(kind text not null check(kind in('business','worker')),payout_id uuid not null,approved_by uuid not null references public.profiles(id),reason text not null,created_at timestamptz not null default now(),primary key(kind,payout_id));
create table public.admin_settlement_receipts(reference text primary key,kind text not null check(kind in('business','worker')),payout_id uuid not null,amount_minor bigint not null check(amount_minor>0),currency text not null check(currency='TZS'),created_at timestamptz not null default now());
create table public.admin_payment_receipts(reference text primary key,kind text not null check(kind in('booking','order','job')),target_id uuid not null,amount_minor bigint not null,currency text not null check(currency='TZS'),status text not null check(status in('verified','refunded')),created_at timestamptz not null default now());
create index on support_tickets(status,created_at desc);create index on verification_decisions(target_id,created_at desc);create index on audit_events(created_at desc);create index on listing_moderation_events(target_id,created_at desc);
create or replace function public.account_is_suspended(u uuid) returns boolean language sql stable security definer set search_path=public as $$select coalesce((select suspended from account_suspensions where user_id=u),false)$$;
create or replace function public.admin_can(p_permission text) returns boolean language sql stable security definer set search_path=public as $$select auth.uid() is not null and not account_is_suspended(auth.uid()) and exists(select 1 from admin_role_assignments a where a.user_id=auth.uid() and a.active and ('*'=any(a.permissions) or p_permission=any(a.permissions))) and (not coalesce((select (value->>'enforce_mfa')::boolean from platform_settings where key='security'),false) or coalesce(auth.jwt()->>'aal','aal1')='aal2')$$;
create or replace function public.admin_require(p text) returns void language plpgsql security definer set search_path=public as $$begin if not admin_can(p) then raise exception 'Permission denied: %',p using errcode='42501';end if;end$$;
create or replace function public.field_admin() returns boolean language sql stable security definer set search_path=public as $$select admin_can('legacy.all')$$;
create or replace function public.admin_sync_legacy() returns trigger language plpgsql security definer set search_path=public as $$begin if tg_op='INSERT' then insert into admin_role_assignments values(new.user_id,'super_admin',array['*'],true,now()) on conflict(user_id) do update set role='super_admin',permissions=array['*'],active=true;return new;else update admin_role_assignments set active=false where user_id=old.user_id and role='super_admin';return old;end if;end$$;
create trigger legacy_admin_sync after insert or delete on public.platform_admins for each row execute function admin_sync_legacy();
create or replace function public.admin_ticket_participant(t uuid) returns boolean language sql stable security definer set search_path=public as $$select not account_is_suspended(auth.uid()) and exists(select 1 from support_tickets where id=t and (customer_id=auth.uid() or provider_can(business_id,'messages') or admin_can('support')))$$;
do $$declare t text;begin foreach t in array array['admin_permissions','admin_role_templates','admin_role_assignments','account_suspensions','admin_invitations','platform_settings','verification_decisions','listing_moderation_events','support_tickets','support_ticket_messages','support_internal_notes','support_attachments','dispute_resolutions','reconciliation_exceptions','admin_payout_approvals','admin_settlement_receipts','admin_payment_receipts'] loop execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from anon,authenticated',t);execute format('grant select on public.%I to authenticated',t);end loop;end$$;
create policy admin_templates_read on admin_role_templates for select to authenticated using(admin_can('admins.manage'));
create policy admin_permissions_read on admin_permissions for select to authenticated using(admin_can('admins.manage'));
create policy admin_assignments_read on admin_role_assignments for select to authenticated using((user_id=auth.uid() and not account_is_suspended(auth.uid())) or admin_can('admins.manage') or admin_can('support'));
create policy suspensions_read on account_suspensions for select to authenticated using(admin_can('users.read') or admin_can('users.manage'));
create policy admin_invites_read on admin_invitations for select to authenticated using(admin_can('admins.manage'));
create policy settings_read on platform_settings for select to authenticated using(admin_can('settings') or (key='integrations' and admin_can('finance')));
create policy decisions_read on verification_decisions for select to authenticated using(admin_can('verification'));
create policy moderation_events_read on listing_moderation_events for select to authenticated using(admin_can('moderation'));
create policy support_read on support_tickets for select to authenticated using(admin_ticket_participant(id));
create policy support_messages_read on support_ticket_messages for select to authenticated using(admin_ticket_participant(ticket_id));
create policy support_notes_read on support_internal_notes for select to authenticated using(admin_can('support'));
create policy support_attachments_read on support_attachments for select to authenticated using(admin_ticket_participant(ticket_id));
create policy disputes_read on dispute_resolutions for select to authenticated using(admin_can('support') or admin_can('finance'));
create policy exceptions_read on reconciliation_exceptions for select to authenticated using(admin_can('finance'));
create policy payout_approvals_read on admin_payout_approvals for select to authenticated using(admin_can('finance'));
create policy settlement_read on admin_settlement_receipts for select to authenticated using(admin_can('finance'));
create policy payment_receipts_read on admin_payment_receipts for select to authenticated using(admin_can('finance'));
create policy admin_audit_read on audit_events for select to authenticated using(admin_can('audit'));
-- Public mobile accounts cannot use suspension to remove history or bypass a privileged function.
do $$declare r record;begin for r in select tablename from pg_tables where schemaname='public' loop execute format('create policy admin_active_account on public.%I as restrictive for all to authenticated using(not account_is_suspended(auth.uid())) with check(not account_is_suspended(auth.uid()))',r.tablename);end loop;end$$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('support-evidence','support-evidence',false,10485760,array['image/jpeg','image/png','application/pdf']) on conflict do nothing;
create policy admin_verification_documents on storage.objects for select to authenticated using(bucket_id in('provider-verification','worker-documents') and admin_can('verification'));
create policy admin_moderation_images on storage.objects for select to authenticated using(bucket_id='provider-products' and admin_can('moderation'));
create policy support_upload on storage.objects for insert to authenticated with check(bucket_id='support-evidence' and split_part(name,'/',2)=auth.uid()::text and exists(select 1 from support_tickets t where t.id::text=split_part(storage.objects.name,'/',1) and admin_ticket_participant(t.id)));
create policy support_file_read on storage.objects for select to authenticated using(bucket_id='support-evidence' and exists(select 1 from support_attachments a where a.object_path=storage.objects.name and admin_ticket_participant(a.ticket_id)));
create policy active_storage on storage.objects as restrictive for all to authenticated using(not account_is_suspended(auth.uid())) with check(not account_is_suspended(auth.uid()));
create policy admin_business_read on businesses for select to authenticated using(admin_can('verification') or admin_can('moderation') or admin_can('finance') or admin_can('dispatch') or admin_can('users.read'));
create policy admin_worker_read on field_worker_profiles for select to authenticated using(admin_can('verification') or admin_can('dispatch'));
create policy admin_booking_read on bookings for select to authenticated using(admin_can('bookings'));
create policy admin_job_read on job_assignments for select to authenticated using(admin_can('dispatch'));
create policy admin_emergency_read on emergency_requests for select to authenticated using(admin_can('dispatch'));
create policy admin_product_read on products for select to authenticated using(admin_can('moderation'));
create policy admin_product_image_read on product_images for select to authenticated using(admin_can('moderation'));
create policy admin_payment_read on payments for select to authenticated using(admin_can('finance'));
create policy admin_business_payout_read on business_payouts for select to authenticated using(admin_can('finance'));
create policy admin_worker_payout_read on payouts for select to authenticated using(admin_can('finance'));


-- ===== 202610040202_admin_queries.sql =====
create or replace function public.admin_session() returns jsonb language plpgsql stable security definer set search_path=public as $$declare a admin_role_assignments;begin select * into a from admin_role_assignments where user_id=auth.uid() and active;if a.user_id is null or account_is_suspended(auth.uid()) then return null;end if;return jsonb_build_object('id',a.user_id,'role',a.role,'permissions',a.permissions,'name',(select full_name from profiles where id=a.user_id),'mfa_required',coalesce((select (value->>'enforce_mfa')::boolean from platform_settings where key='security'),false) and coalesce(auth.jwt()->>'aal','aal1')<>'aal2');end$$;
create or replace function public.admin_list(p_kind text,p_search text default '',p_status text default '',p_offset int default 0,p_from timestamptz default '2000-01-01',p_to timestamptz default '2100-01-01') returns jsonb language plpgsql stable security definer set search_path=public as $$declare q text;permission text;result jsonb;begin
 if p_offset<0 or p_offset>100000 or length(p_search)>200 or p_from>p_to then raise exception 'Invalid filters';end if;
 case p_kind
 when 'providers' then permission:='verification';q:='select b.*,b.verification_status as status,a.requested_capabilities from businesses b left join provider_applications a on a.business_id=b.id';
 when 'workers' then permission:='verification';q:='select w.*,w.worker_id as id,w.verification_status as status,p.full_name as name,(select jsonb_agg(role) from field_worker_roles where worker_id=w.worker_id) as roles from field_worker_profiles w join profiles p on p.id=w.worker_id';
 when 'users' then permission:='users.read';q:='select p.*,u.email,case when coalesce(s.suspended,false) then ''suspended'' else ''active'' end as status,s.reason,(select count(*) from business_members where user_id=p.id) as businesses from profiles p join auth.users u on u.id=p.id left join account_suspensions s on s.user_id=p.id';
 when 'admins' then permission:='admins.manage';q:='select a.*,a.user_id as id,p.full_name as name,u.email,case when a.active then ''active'' else ''inactive'' end as status from admin_role_assignments a join profiles p on p.id=a.user_id join auth.users u on u.id=a.user_id';
 when 'bookings' then permission:='bookings';q:='select b.*,p.full_name as customer_name,biz.name as business_name,s.name as service_name from bookings b join profiles p on p.id=b.customer_id join businesses biz on biz.id=b.business_id join services s on s.id=b.service_id';
 when 'orders' then permission:='bookings';q:='select o.*,p.full_name as customer_name from orders o join profiles p on p.id=o.customer_id';
 when 'emergencies' then permission:='dispatch';q:='select e.*,p.full_name as customer_name,j.id as job_id,j.status as job_status from emergency_requests e join profiles p on p.id=e.customer_id left join job_assignments j on j.emergency_request_id=e.id';
 when 'jobs' then permission:='dispatch';q:='select j.*,p.full_name as customer_name,w.full_name as worker_name from job_assignments j join profiles p on p.id=j.customer_id left join profiles w on w.id=j.worker_id';
 when 'listings' then permission:='moderation';q:='select p.id,p.business_id,p.name,p.status,p.price_minor,p.created_at,''product'' as kind,b.name as business_name from products p join businesses b on b.id=p.business_id union all select s.id,s.business_id,s.name,s.moderation_status,s.base_price_minor,s.created_at,''service'',b.name from services s join businesses b on b.id=s.business_id union all select c.id,c.business_id,c.title,c.status,c.price_minor,c.created_at,''car'',b.name from car_listings c join businesses b on b.id=c.business_id union all select r.id,r.business_id,r.title,r.status,r.price_minor,r.created_at,''rental'',b.name from rental_vehicles r join businesses b on b.id=r.business_id union all select d.id,d.business_id,d.title,d.status,d.price_minor,d.created_at,''driver'',b.name from driver_offers d join businesses b on b.id=d.business_id';
 when 'payments' then permission:='finance';q:='select p.*,case when booking_id is not null then ''booking'' when order_id is not null then ''order'' else ''job'' end as kind,coalesce(booking_id,order_id,field_job_id) as target_id from payments p';
 when 'payouts' then permission:='finance';q:='select p.id,p.business_id as recipient_id,b.name as recipient,p.amount_minor,p.status,p.reference,p.created_at,''business'' as kind,(select reason from admin_payout_approvals where kind=''business'' and payout_id=p.id) as approval from business_payouts p join businesses b on b.id=p.business_id union all select p.id,p.worker_id,r.full_name,p.amount_minor,p.status,p.reference,p.created_at,''worker'',(select reason from admin_payout_approvals where kind=''worker'' and payout_id=p.id) from payouts p join profiles r on r.id=p.worker_id';
 when 'exceptions' then permission:='finance';q:='select * from reconciliation_exceptions';
 when 'tickets' then permission:='support';q:='select t.*,p.full_name as customer_name,a.full_name as assigned_name from support_tickets t join profiles p on p.id=t.customer_id left join profiles a on a.id=t.assigned_to';
 when 'audit' then permission:='audit';q:='select e.*,p.full_name as actor_name,''recorded'' as status from audit_events e left join profiles p on p.id=e.actor_id';
 else raise exception 'Unknown list';end case;
 perform admin_require(permission);
 execute 'with source as ('||q||'), filtered as (select * from source r where r.created_at >= $1 and r.created_at <= $2 and ($3='''' or to_jsonb(r)::text ilike ''%''||$3||''%'') and ($4='''' or r.status=$4)) select jsonb_build_object(''rows'',coalesce((select jsonb_agg(to_jsonb(page)) from (select * from filtered order by created_at desc limit 25 offset $5) page),''[]''::jsonb),''total'',(select count(*) from filtered))' into result using p_from,p_to,p_search,p_status,p_offset;return result;
end$$;
create or replace function public.admin_detail(p_kind text,p_id uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$declare result jsonb;customer uuid;business uuid;permission text;begin
 case p_kind
 when 'provider' then perform admin_require('verification');select jsonb_build_object('record',to_jsonb(b),'application',(select to_jsonb(a) from provider_applications a where a.business_id=b.id),'submission',(select to_jsonb(s) from verification_submissions s where s.business_id=b.id),'documents',coalesce((select jsonb_agg(to_jsonb(d)) from verification_documents d where d.business_id=b.id),'[]'::jsonb),'history',coalesce((select jsonb_agg(to_jsonb(v) order by v.created_at desc) from verification_decisions v where v.kind='provider' and v.target_id=b.id),'[]'::jsonb)) into result from businesses b where id=p_id;
 when 'worker' then perform admin_require('verification');select jsonb_build_object('record',to_jsonb(w)||jsonb_build_object('name',p.full_name,'phone',p.phone,'id',w.worker_id),'roles',coalesce((select jsonb_agg(to_jsonb(r)) from field_worker_roles r where worker_id=p_id),'[]'::jsonb),'documents',coalesce((select jsonb_agg(to_jsonb(d)) from worker_documents d where worker_id=p_id),'[]'::jsonb),'history',coalesce((select jsonb_agg(to_jsonb(v) order by v.created_at desc) from verification_decisions v where v.kind='worker' and v.target_id=p_id),'[]'::jsonb)) into result from field_worker_profiles w join profiles p on p.id=w.worker_id where w.worker_id=p_id;
 when 'booking' then perform admin_require('bookings');select customer_id,business_id into customer,business from bookings where id=p_id;select jsonb_build_object('record',to_jsonb(b),'service',(select to_jsonb(s) from services s where s.id=b.service_id),'vehicle',(select to_jsonb(v) from customer_vehicles v where v.id=b.vehicle_id),'timeline',coalesce((select jsonb_agg(to_jsonb(e) order by created_at) from booking_status_events e where booking_id=p_id),'[]'::jsonb),'quotations',coalesce((select jsonb_agg(to_jsonb(q)) from quotations q where booking_id=p_id),'[]'::jsonb),'job',(select to_jsonb(j) from job_assignments j where booking_id=p_id),'payments',case when admin_can('finance') then coalesce((select jsonb_agg(to_jsonb(p)) from payments p where p.booking_id=p_id),'[]'::jsonb) end) into result from bookings b where id=p_id;
 when 'order' then perform admin_require('bookings');select customer_id into customer from orders where id=p_id;select jsonb_build_object('record',to_jsonb(o),'items',coalesce((select jsonb_agg(to_jsonb(i)) from order_items i where order_id=p_id),'[]'::jsonb),'fulfillments',coalesce((select jsonb_agg(to_jsonb(f)) from provider_order_fulfillments f where order_id=p_id),'[]'::jsonb),'timeline',coalesce((select jsonb_agg(to_jsonb(e)) from order_status_events e where order_id=p_id),'[]'::jsonb)) into result from orders o where id=p_id;
 when 'emergency' then perform admin_require('dispatch');select customer_id into customer from emergency_requests where id=p_id;select jsonb_build_object('record',to_jsonb(e),'job',(select to_jsonb(j) from job_assignments j where emergency_request_id=p_id),'offers',coalesce((select jsonb_agg(to_jsonb(o)) from job_offers o join job_assignments j on j.id=o.job_id where j.emergency_request_id=p_id),'[]'::jsonb)) into result from emergency_requests e where id=p_id;
 when 'ticket' then perform admin_require('support');select customer_id,business_id into customer,business from support_tickets where id=p_id;select jsonb_build_object('record',to_jsonb(t),'messages',coalesce((select jsonb_agg(to_jsonb(m)||jsonb_build_object('sender_name',p.full_name) order by m.created_at) from support_ticket_messages m join profiles p on p.id=m.sender_id where ticket_id=p_id),'[]'::jsonb),'notes',coalesce((select jsonb_agg(to_jsonb(n)) from support_internal_notes n where ticket_id=p_id),'[]'::jsonb),'attachments',coalesce((select jsonb_agg(to_jsonb(a)) from support_attachments a where ticket_id=p_id),'[]'::jsonb),'resolutions',coalesce((select jsonb_agg(to_jsonb(r)) from dispute_resolutions r where ticket_id=p_id),'[]'::jsonb)) into result from support_tickets t where id=p_id;
 when 'user' then perform admin_require('users.read');select jsonb_build_object('record',to_jsonb(p)||jsonb_build_object('email',u.email),'suspension',(select to_jsonb(s) from account_suspensions s where user_id=p_id),'memberships',coalesce((select jsonb_agg(to_jsonb(m)||jsonb_build_object('business_name',b.name)) from business_members m join businesses b on b.id=m.business_id where user_id=p_id),'[]'::jsonb)) into result from profiles p join auth.users u on u.id=p.id where p.id=p_id;
 else raise exception 'Unknown detail';end case;
 if result is null then raise exception 'Record not found';end if;
 if customer is not null then result:=result||jsonb_build_object('customer',(select jsonb_build_object('id',id,'name',full_name,'phone',phone) from profiles where id=customer));end if;
 if business is not null then result:=result||jsonb_build_object('business',(select jsonb_build_object('id',id,'name',name,'phone',contact_phone) from businesses where id=business));end if;return result;
end$$;
create or replace function public.admin_overview(p_from timestamptz,p_to timestamptz) returns jsonb language plpgsql stable security definer set search_path=public as $$begin perform admin_require('overview');if p_from>p_to or p_to-p_from>interval '366 days' then raise exception 'Choose up to 366 days';end if;return jsonb_build_object('customers',(select count(*) from profiles),'providers',(select count(*) from businesses where verification_status='approved' and is_published),'pending',(select count(*) from verification_submissions where status='pending')+(select count(*) from field_worker_profiles where verification_status='under_review'),'bookings',(select count(*) from bookings where created_at between p_from and p_to),'emergencies',(select count(*) from emergency_requests where created_at between p_from and p_to),'orders',(select count(*) from orders where created_at between p_from and p_to),'revenue',case when admin_can('finance') then (select coalesce(sum(amount_minor),0) from payments where status='verified' and created_at between p_from and p_to) end,'commissions',case when admin_can('finance') then (select coalesce(sum(e.fee_minor),0) from business_earnings e join payments p on p.id=e.payment_id where p.status='verified' and e.created_at between p_from and p_to)+(select coalesce(sum(e.gross_minor-e.earned_minor),0) from worker_earnings e join job_assignments j on j.id=e.job_id where j.payment_status='verified' and e.created_at between p_from and p_to) end,'trend',coalesce((select jsonb_agg(to_jsonb(t)) from (select to_char(date_trunc('day',created_at at time zone 'Africa/Dar_es_Salaam'),'YYYY-MM-DD') as date,count(*) as bookings from bookings where created_at between p_from and p_to group by 1 order by 1)t),'[]'::jsonb),'recent',case when admin_can('audit') then coalesce((select jsonb_agg(to_jsonb(a)) from (select action,created_at,entity_id from audit_events order by created_at desc limit 8)a),'[]'::jsonb) else '[]'::jsonb end);end$$;
create or replace function public.admin_report(p_from timestamptz,p_to timestamptz) returns jsonb language plpgsql stable security definer set search_path=public as $$begin perform admin_require('reports');if p_from>p_to or p_to-p_from>interval '366 days' then raise exception 'Choose up to 366 days';end if;return jsonb_build_object('booking_status',coalesce((select jsonb_agg(to_jsonb(r)) from (select status,count(*) as count from bookings where created_at between p_from and p_to group by status)r),'[]'::jsonb),'orders',coalesce((select jsonb_agg(to_jsonb(r)) from (select status,count(*) as count from orders where created_at between p_from and p_to group by status)r),'[]'::jsonb),'services',coalesce((select jsonb_agg(to_jsonb(r)) from (select coalesce(c.name,'Uncategorized') as name,count(*) as count from bookings b join services s on s.id=b.service_id left join service_categories c on c.id=s.category_id where b.created_at between p_from and p_to group by c.name)r),'[]'::jsonb),'providers',coalesce((select jsonb_agg(to_jsonb(r)) from (select biz.name,count(*) as bookings,count(*) filter(where b.status='completed') as completed from bookings b join businesses biz on biz.id=b.business_id where b.created_at between p_from and p_to group by biz.name order by count(*) desc limit 100)r),'[]'::jsonb),'response',coalesce((select jsonb_agg(to_jsonb(r)) from (select j.service_role,avg(extract(epoch from e.created_at-j.created_at))/60 as response_minutes,count(*) as jobs from job_assignments j join job_status_events e on e.job_id=j.id and e.status='accepted' where j.created_at between p_from and p_to group by j.service_role)r),'[]'::jsonb),'turnaround_minutes',(select avg(extract(epoch from d.created_at-v.submitted_at))/60 from verification_decisions d join verification_submissions v on d.target_id=v.business_id where d.kind='provider' and d.decision='approved' and d.created_at between p_from and p_to and v.submitted_at is not null),'payments',case when admin_can('finance') then coalesce((select jsonb_agg(to_jsonb(r)) from (select status,sum(amount_minor) as amount_minor,count(*) as count from payments where created_at between p_from and p_to group by status)r),'[]'::jsonb) end);end$$;
create or replace function public.admin_workers(p_job uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$begin perform admin_require('dispatch');return coalesce((select jsonb_agg(jsonb_build_object('id',w.worker_id,'name',p.full_name,'city',w.city)) from field_worker_profiles w join profiles p on p.id=w.worker_id where worker_eligible(w.worker_id,p_job)),'[]'::jsonb);end$$;
create or replace function public.admin_log_security(p_event text) returns void language plpgsql security definer set search_path=public as $$begin if admin_session() is null or p_event not in('sign_in','sign_out','mfa_verified','password_changed') then raise exception 'Invalid security event';end if;insert into audit_events(actor_id,action,detail) values(auth.uid(),'admin_'||p_event,jsonb_build_object('aal',auth.jwt()->>'aal'));end$$;
create or replace function public.admin_finance(p_from timestamptz,p_to timestamptz) returns jsonb language plpgsql stable security definer set search_path=public as $$begin perform admin_require('finance');if p_from>p_to or p_to-p_from>interval '366 days' then raise exception 'Choose up to 366 days';end if;return jsonb_build_object('gross',(select coalesce(sum(amount_minor),0) from payments where status='verified' and created_at between p_from and p_to),'refunds',(select coalesce(sum(amount_minor),0) from payments where status='refunded' and created_at between p_from and p_to),'fees',(select coalesce(sum(e.fee_minor),0) from business_earnings e join payments p on p.id=e.payment_id where p.status='verified' and e.created_at between p_from and p_to)+(select coalesce(sum(e.gross_minor-e.earned_minor),0) from worker_earnings e join job_assignments j on j.id=e.job_id where j.payment_status='verified' and e.created_at between p_from and p_to),'provider_net',(select coalesce(sum(e.net_minor),0) from business_earnings e join payments p on p.id=e.payment_id where p.status='verified' and e.created_at between p_from and p_to),'worker_net',(select coalesce(sum(e.earned_minor),0) from worker_earnings e join job_assignments j on j.id=e.job_id where j.payment_status='verified' and e.created_at between p_from and p_to),'pending',(select coalesce(sum(amount_minor),0) from business_payouts where status='pending')+(select coalesce(sum(amount_minor),0) from payouts where status='pending'),'paid',(select coalesce(sum(amount_minor),0) from business_payouts where status='paid')+(select coalesce(sum(amount_minor),0) from payouts where status='paid'));end$$;
create or replace function public.admin_payout_recipients() returns jsonb language plpgsql stable security definer set search_path=public as $$begin perform admin_require('finance');return coalesce((select jsonb_agg(to_jsonb(r)) from (select b.id,b.name,'business' as kind,sum(e.net_minor) as available_minor from businesses b join business_earnings e on e.business_id=b.id join payments p on p.id=e.payment_id where p.status='verified' and not exists(select 1 from business_payout_items i where i.earning_id=e.id) group by b.id union all select p.id,p.full_name,'worker',sum(e.earned_minor) from profiles p join worker_earnings e on e.worker_id=p.id join job_assignments j on j.id=e.job_id where j.payment_status='verified' and not exists(select 1 from payout_items i where i.earning_id=e.id) group by p.id limit 200)r),'[]'::jsonb);end$$;
create or replace function public.admin_support_customers(p_search text) returns jsonb language plpgsql stable security definer set search_path=public as $$begin perform admin_require('support');if length(p_search)>100 then raise exception 'Search too long';end if;return coalesce((select jsonb_agg(to_jsonb(p)) from (select id,full_name as name from profiles where full_name ilike '%'||p_search||'%' and not exists(select 1 from admin_role_assignments where user_id=profiles.id) order by full_name limit 25)p),'[]'::jsonb);end$$;
create or replace function public.admin_support_agents() returns jsonb language plpgsql stable security definer set search_path=public as $$begin perform admin_require('support');return coalesce((select jsonb_agg(jsonb_build_object('id',a.user_id,'name',p.full_name,'role',a.role)) from admin_role_assignments a join profiles p on p.id=a.user_id where a.active and not account_is_suspended(a.user_id) and ('*'=any(a.permissions) or 'support'=any(a.permissions))),'[]'::jsonb);end$$;
create or replace function public.admin_listing_detail(p_kind text,p_id uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$declare t text;r jsonb;begin perform admin_require('moderation');t:=case p_kind when 'product' then 'products' when 'service' then 'services' when 'car' then 'car_listings' when 'rental' then 'rental_vehicles' when 'driver' then 'driver_offers' end;if t is null then raise exception 'Invalid listing kind';end if;execute format('select to_jsonb(x) from %I x where id=$1',t) into r using p_id;if r is null then raise exception 'Listing not found';end if;return jsonb_build_object('record',r,'history',coalesce((select jsonb_agg(to_jsonb(e) order by created_at desc) from listing_moderation_events e where kind=p_kind and target_id=p_id),'[]'::jsonb));end$$;


-- ===== 202610040203_admin_actions.sql =====
create or replace function public.admin_accept_invite(p_token uuid) returns void language plpgsql security definer set search_path=public as $$declare i admin_invitations;e text;begin if auth.uid() is null or account_is_suspended(auth.uid()) then raise exception 'Sign in required';end if;select * into i from admin_invitations where token=p_token for update;select lower(email) into e from auth.users where id=auth.uid();if i.id is null or i.expires_at<=now() or e is distinct from i.email or i.accepted_by is not null then raise exception 'Invitation unavailable for this email';end if;if exists(select 1 from admin_role_assignments where user_id=auth.uid()) then raise exception 'Existing administrator roles require explicit management';end if;insert into admin_role_assignments values(auth.uid(),i.role,i.permissions,true,now());update admin_invitations set accepted_by=auth.uid() where id=i.id;insert into audit_events(actor_id,action,entity_id,detail) values(auth.uid(),'admin_invite_accepted',i.id,jsonb_build_object('role',i.role));end$$;
create or replace function public.admin_action(p_action text,p_args jsonb) returns jsonb language plpgsql security definer set search_path=public as $$declare target uuid;kind text;reason text;decision text;before_data jsonb;after_data jsonb;b uuid;customer uuid;recipient uuid;template text[];requested text[];inv uuid;t text;status_value text;r record;row_id uuid;begin
 if jsonb_typeof(p_args)<>'object' or length(p_args::text)>20000 then raise exception 'Invalid action';end if;
 target:=nullif(p_args->>'id','')::uuid;kind:=p_args->>'kind';reason:=trim(coalesce(p_args->>'reason',''));decision:=p_args->>'decision';
 case p_action
 when 'verify' then
 perform admin_require('verification');if decision not in('approved','changes_requested','rejected') or (decision<>'approved' and length(reason)<3) then raise exception 'Decision and explanation required';end if;
 if kind='provider' then perform 1 from verification_submissions where business_id=target and status='pending' for update;if not found then raise exception 'Application no longer pending';end if;select to_jsonb(biz) into before_data from businesses biz where id=target;select array_agg(x) into requested from jsonb_array_elements_text(p_args->'capabilities') x;perform provider_review(target,decision='approved',reason,coalesce(requested,array[]::text[]));
 elsif kind='worker' then perform 1 from field_worker_profiles where worker_id=target and verification_status='under_review' for update;if not found then raise exception 'Application no longer pending';end if;select to_jsonb(w) into before_data from field_worker_profiles w where worker_id=target;perform review_worker(target,decision='approved',reason,coalesce((p_args->>'independent')::boolean,false));insert into notifications(recipient_id,title,body) values(target,'Worker application reviewed',decision||case when reason='' then '' else ': '||reason end);
 else raise exception 'Unknown application';end if;
 insert into verification_decisions(kind,target_id,decision,reason,actor_id) values(kind,target,decision,reason,auth.uid());
 when 'suspend' then
 perform admin_require('users.manage');perform 1 from platform_settings where key='security' for update;if target=auth.uid() or length(reason)<3 then raise exception 'Cannot change own access; reason required';end if;if exists(select 1 from admin_role_assignments where user_id=target and role='super_admin' and active) and (select count(*) from admin_role_assignments where role='super_admin' and active and not account_is_suspended(user_id))<=1 then raise exception 'Last super administrator protected';end if;
 select to_jsonb(s) into before_data from account_suspensions s where user_id=target;insert into account_suspensions values(target,(p_args->>'suspended')::boolean,reason,auth.uid(),now()) on conflict(user_id) do update set suspended=excluded.suspended,reason=excluded.reason,actor_id=excluded.actor_id,updated_at=now();
 when 'admin_invite' then
 perform admin_require('admins.manage');if length(reason)<3 or (p_args->>'email')!~'^[^ @]+@[^ @]+\.[^ @]+$' then raise exception 'Email and reason required';end if;select permissions into template from admin_role_templates where role=p_args->>'role';select array_agg(x) into requested from jsonb_array_elements_text(p_args->'permissions') x;if template is null or requested is null or cardinality(requested)=0 or (template<>array['*'] and not requested<@template) or (template=array['*'] and requested<>array['*']) then raise exception 'Invalid or excessive permissions';end if;
 insert into admin_invitations(email,role,permissions) values(lower(trim(p_args->>'email')),p_args->>'role',requested) returning token,id into inv,target;after_data:=jsonb_build_object('token',inv,'expires_days',7);
 when 'admin_role' then
 perform admin_require('admins.manage');perform 1 from platform_settings where key='security' for update;if target=auth.uid() or length(reason)<3 then raise exception 'Cannot change own role; reason required';end if;perform 1 from admin_role_assignments where user_id=target for update;if not found then raise exception 'Administrator not found';end if;
 if exists(select 1 from admin_role_assignments where user_id=target and role='super_admin' and active) and (select count(*) from admin_role_assignments where role='super_admin' and active and not account_is_suspended(user_id))<=1 then raise exception 'Last super administrator protected';end if;
 select to_jsonb(a) into before_data from admin_role_assignments a where user_id=target;select permissions into template from admin_role_templates where role=p_args->>'role';select array_agg(x) into requested from jsonb_array_elements_text(p_args->'permissions') x;
 if template is null or requested is null or cardinality(requested)=0 or (template<>array['*'] and not requested<@template) or (template=array['*'] and requested<>array['*']) then raise exception 'Invalid or excessive permissions';end if;delete from platform_admins where user_id=target;update admin_role_assignments set role=p_args->>'role',permissions=requested,active=coalesce((p_args->>'active')::boolean,true) where user_id=target;
 when 'booking_override' then
 perform admin_require('bookings');if length(reason)<3 or p_args->>'status' not in('cancelled','declined') then raise exception 'Reason and permitted transition required';end if;select to_jsonb(bk) into before_data from bookings bk where id=target for update;if before_data is null or before_data->>'status' not in('requested','accepted','rescheduled') or (p_args->>'status'='declined' and before_data->>'status'<>'requested') or exists(select 1 from job_assignments where booking_id=target and status not in('cancelled','expired')) then raise exception 'Booking transition unavailable';end if;update bookings set status=p_args->>'status' where id=target;insert into booking_status_events(booking_id,actor_id,status,reason) values(target,auth.uid(),p_args->>'status',reason);insert into notifications(recipient_id,title,body) values((before_data->>'customer_id')::uuid,'Booking reviewed',reason);
 when 'dispatch_create' then
 perform admin_require('dispatch');target:=create_field_job(target,'emergency',p_args->>'city',p_args->>'role',(p_args->>'fee_minor')::bigint,(p_args->>'share_bps')::int,null);after_data:=jsonb_build_object('job_id',target);
 when 'dispatch_offer' then perform admin_require('dispatch');row_id:=offer_field_job(target,(p_args->>'worker_id')::uuid,coalesce((p_args->>'minutes')::int,5));after_data:=jsonb_build_object('offer_id',row_id);
 when 'dispatch_reassign' then
 perform admin_require('dispatch');if length(reason)<3 then raise exception 'Reassignment reason required';end if;select to_jsonb(j) into before_data from job_assignments j where id=target for update;if before_data is null or before_data->>'status' not in('requested','offered','accepted','en_route','arrived') then raise exception 'Started or completed work cannot be reassigned';end if;update job_offers set status='expired' where job_id=target and status='offered';update job_assignments set worker_id=null,status='requested' where id=target;update emergency_requests set status='requested',assigned_worker_id=null where id=(before_data->>'emergency_request_id')::uuid;delete from location_updates where job_id=target;insert into job_status_events(job_id,actor_id,status,reason) values(target,auth.uid(),'requested',reason);
 when 'moderate' then
 perform admin_require('moderation');if decision not in('published','rejected','removed','pending') or (decision in('rejected','removed') and length(reason)<3) then raise exception 'Decision and reason required';end if;t:=case kind when 'product' then 'products' when 'service' then 'services' when 'car' then 'car_listings' when 'rental' then 'rental_vehicles' when 'driver' then 'driver_offers' end;if t is null then raise exception 'Unknown listing';end if;
 execute format('select to_jsonb(x) from %I x where id=$1 for update',t) into before_data using target;if before_data is null then raise exception 'Listing not found';end if;b:=(before_data->>'business_id')::uuid;
 perform 1 from businesses where id=b for update;if decision='published' and (not exists(select 1 from businesses where id=b and verification_status='approved' and is_published) or not exists(select 1 from business_capabilities where business_id=b and capability=any(case kind when 'product' then array['parts'] when 'car' then array['dealer'] when 'rental' then array['rental'] when 'driver' then array['driver'] else array['garage','wash','towing'] end))) then raise exception 'Approved eligible seller required';end if;
 if kind='service' then update services set moderation_status=decision,active=decision='published' where id=target;else execute format('update %I set status=$1 where id=$2',t) using decision,target;end if;
 insert into listing_moderation_events(kind,target_id,business_id,previous_status,decision,reason,actor_id) values(kind,target,b,coalesce(before_data->>'status',before_data->>'moderation_status'),decision,reason,auth.uid());insert into notifications(recipient_id,title,body) select user_id,'Marketplace review',decision||': '||reason from business_members where business_id=b and member_role='owner';
 when 'ticket_create' then
 perform admin_require('support');customer:=(p_args->>'customer_id')::uuid;insert into support_tickets(customer_id,subject,priority) values(customer,p_args->>'subject',coalesce(p_args->>'priority','normal')) returning id into target;insert into support_ticket_messages(ticket_id,sender_id,body) values(target,auth.uid(),p_args->>'body');after_data:=jsonb_build_object('ticket_id',target);
 when 'ticket_update' then
 perform admin_require('support');if length(reason)<3 then raise exception 'Explanation required';end if;select to_jsonb(tt) into before_data from support_tickets tt where id=target for update;if before_data is null then raise exception 'Ticket not found';end if;
 recipient:=nullif(p_args->>'assigned_to','')::uuid;if recipient is not null and not exists(select 1 from admin_role_assignments a where user_id=recipient and active and ('*'=any(permissions) or 'support'=any(permissions)) and not account_is_suspended(user_id)) then raise exception 'Assignee must have support access';end if;
 status_value:=coalesce(p_args->>'status',before_data->>'status');update support_tickets set assigned_to=recipient,priority=coalesce(p_args->>'priority',priority),status=status_value,updated_at=now() where id=target;
 if status_value='resolved' and before_data->>'status'<>'resolved' then if coalesce((p_args->>'adjustment_minor')::bigint,0)>0 then perform admin_require('finance');end if;insert into dispute_resolutions(ticket_id,actor_id,reason,approved_adjustment_minor) values(target,auth.uid(),reason,coalesce((p_args->>'adjustment_minor')::bigint,0));insert into notifications(recipient_id,title,body) values((before_data->>'customer_id')::uuid,'Support ticket resolved',reason);end if;
 when 'ticket_message' then perform admin_require('support');if not exists(select 1 from support_tickets where id=target and status<>'resolved') then raise exception 'Ticket closed';end if;if coalesce((p_args->>'internal')::boolean,false) then insert into support_internal_notes(ticket_id,actor_id,body) values(target,auth.uid(),p_args->>'body');else insert into support_ticket_messages(ticket_id,sender_id,body) values(target,auth.uid(),p_args->>'body');end if;
 when 'finance_exception' then perform admin_require('finance');if length(reason)<3 or length(p_args->>'reference')<3 then raise exception 'Reference and reason required';end if;insert into reconciliation_exceptions(payment_id,reference,reason,actor_id) values(target,p_args->>'reference',reason,auth.uid()) returning id into target;
 when 'exception_resolve' then perform admin_require('finance');if length(reason)<3 then raise exception 'Resolution reason required';end if;update reconciliation_exceptions e set status='resolved',reason=e.reason||E'\nResolution: '||(p_args->>'reason') where id=target;
 when 'payout_create' then perform admin_require('finance');if length(reason)<3 then raise exception 'Reason required';end if;if kind='business' then target:=provider_create_payout(target,p_args->>'reference');elsif kind='worker' then target:=create_worker_payout(target,p_args->>'reference');else raise exception 'Invalid payout recipient';end if;after_data:=jsonb_build_object('payout_id',target);
 when 'payout_approve' then perform admin_require('finance');if length(reason)<3 then raise exception 'Approval reason required';end if;if kind='business' then perform 1 from business_payouts where id=target and status='pending' for update;elsif kind='worker' then perform 1 from payouts where id=target and status='pending' for update;else raise exception 'Invalid payout kind';end if;if not found then raise exception 'Pending payout required';end if;insert into admin_payout_approvals values(kind,target,auth.uid(),reason,now()) on conflict do nothing;
 when 'setting' then perform admin_require('settings');kind:=p_args->>'key';if kind not in('general','security','notification_templates') or length(reason)<3 or jsonb_typeof(p_args->'value')<>'object' then raise exception 'Setting and reason required';end if;if kind='security' and (p_args->'value'->>'enforce_mfa')::boolean and coalesce(auth.jwt()->>'aal','aal1')<>'aal2' then raise exception 'Verify your MFA factor before enabling enforcement';end if;if kind='security' and jsonb_typeof(p_args->'value'->'enforce_mfa')<>'boolean' then raise exception 'MFA flag required';end if;select value into before_data from platform_settings where key=kind for update;update platform_settings set value=p_args->'value',updated_at=now() where key=kind;after_data:=p_args->'value';
 when 'commission' then perform admin_require('settings');if length(reason)<3 then raise exception 'Reason required';end if;select jsonb_build_object('commission_bps',commission_bps) into before_data from businesses where id=target;perform provider_set_commission(target,(p_args->>'bps')::int);
 when 'category' then perform admin_require('settings');if length(trim(p_args->>'name'))<2 or length(reason)<3 then raise exception 'Name and reason required';end if;if target is null then insert into service_categories(name) values(trim(p_args->>'name')) returning id into target;else update service_categories set name=trim(p_args->>'name') where id=target;end if;
 else raise exception 'Unknown administrator action';end case;
 insert into audit_events(actor_id,action,entity_id,detail) values(auth.uid(),'admin_'||p_action,target,jsonb_build_object('kind',kind,'reason',reason,'before',before_data,'after',after_data));return coalesce(after_data,jsonb_build_object('id',target,'ok',true));
end$$;
create or replace function public.customer_support_ticket(p_subject text,p_body text,p_booking uuid default null,p_order uuid default null) returns uuid language plpgsql security definer set search_path=public as $$declare t uuid;b uuid;begin if auth.uid() is null or account_is_suspended(auth.uid()) or num_nonnulls(p_booking,p_order)>1 then raise exception 'Invalid support request';end if;if p_booking is not null then select business_id into b from bookings where id=p_booking and customer_id=auth.uid();if not found then raise exception 'Booking access denied';end if;end if;if p_order is not null and not exists(select 1 from orders where id=p_order and customer_id=auth.uid()) then raise exception 'Order access denied';end if;insert into support_tickets(customer_id,business_id,booking_id,order_id,subject) values(auth.uid(),b,p_booking,p_order,p_subject) returning id into t;insert into support_ticket_messages(ticket_id,sender_id,body) values(t,auth.uid(),p_body);return t;end$$;
create or replace function public.support_reply(p_ticket uuid,p_body text) returns uuid language plpgsql security definer set search_path=public as $$declare m uuid;begin if not admin_ticket_participant(p_ticket) or not exists(select 1 from support_tickets where id=p_ticket and status<>'resolved') then raise exception 'Ticket unavailable';end if;insert into support_ticket_messages(ticket_id,sender_id,body) values(p_ticket,auth.uid(),p_body) returning id into m;return m;end$$;
create or replace function public.support_attach(p_ticket uuid,p_path text) returns void language plpgsql security definer set search_path=public as $$begin if not admin_ticket_participant(p_ticket) or split_part(p_path,'/',1)<>p_ticket::text or split_part(p_path,'/',2)<>auth.uid()::text or not exists(select 1 from storage.objects where bucket_id='support-evidence' and name=p_path) then raise exception 'Attachment denied';end if;insert into support_attachments(ticket_id,uploader_id,object_path) values(p_ticket,auth.uid(),p_path) on conflict(object_path) do nothing;end$$;


-- ===== 202610040204_shared_security_bridge.sql =====
-- Existing shared function signatures remain stable. Scoped admins never gain blanket field_admin privileges.

create or replace function public.provider_review(p_business uuid,p_approve boolean,p_reason text,p_capabilities text[]) returns void language plpgsql security definer set search_path=public as $$declare k text;begin
 if not admin_can('verification') then raise exception 'Administrator required';end if;
 if p_approve and not exists(select 1 from verification_submissions where business_id=p_business and status='pending') then raise exception 'Application no longer pending';end if;
 if p_approve then foreach k in array array['identity','license','address'] loop if not exists(select 1 from verification_documents where business_id=p_business and kind=k) then raise exception 'Documents missing';end if;end loop;
 if cardinality(p_capabilities)<1 or not p_capabilities<@array['garage','parts','dealer','rental','towing','driver','wash']::text[] or not exists(select 1 from provider_applications where business_id=p_business and p_capabilities<@requested_capabilities) then raise exception 'Approve requested capabilities only';end if;
 else if length(trim(p_reason))<3 then raise exception 'Rejection reason required';end if;end if;
 update businesses set verification_status=case when p_approve then 'approved' else 'rejected' end,is_published=p_approve where id=p_business;
 update verification_submissions set status=case when p_approve then 'approved' else 'rejected' end,reason=case when p_approve then null else p_reason end where business_id=p_business;
 if p_approve then delete from business_capabilities where business_id=p_business;insert into business_capabilities select p_business,unnest(p_capabilities);end if;
 insert into audit_events(actor_id,action,entity_id,detail) values(auth.uid(),'provider_review',p_business,jsonb_build_object('approved',p_approve,'reason',p_reason));
 insert into notifications(recipient_id,title,body) select user_id,'Business verification',case when p_approve then 'Approved' else 'Rejected: '||p_reason end from business_members where business_id=p_business and member_role='owner';
end$$;

create or replace function public.review_worker(p_worker uuid,p_approve boolean,p_reason text,p_independent boolean) returns void language plpgsql security definer set search_path=public as $$begin
 if not admin_can('verification') then raise exception 'Administrator required';end if;
 if p_approve and not exists(select 1 from field_worker_profiles where worker_id=p_worker and verification_status='under_review') then raise exception 'Worker application no longer pending';end if;
 if p_approve and (not exists(select 1 from worker_documents where worker_id=p_worker and kind='identity') or (exists(select 1 from field_worker_roles where worker_id=p_worker and role='Mechanic') and not exists(select 1 from worker_documents where worker_id=p_worker and kind='qualification')) or (exists(select 1 from field_worker_roles where worker_id=p_worker and role in('Driver','Tow Operator')) and (not exists(select 1 from worker_documents where worker_id=p_worker and kind='license') or not exists(select 1 from worker_documents where worker_id=p_worker and kind='vehicle')))) then raise exception 'Required documents missing';end if;
 if not p_approve and length(trim(coalesce(p_reason,'')))<3 then raise exception 'Rejection reason required';end if;
 update field_worker_profiles set verification_status=case when p_approve then 'approved' else 'rejected' end,rejection_reason=case when p_approve then null else p_reason end,independent=p_independent where worker_id=p_worker;
 update field_worker_roles set approved=p_approve where worker_id=p_worker;
 if not p_approve then update worker_availability set online=false where worker_id=p_worker;end if;
 insert into audit_events(actor_id,action,entity_id,detail) values(auth.uid(),'review_worker',p_worker,jsonb_build_object('approved',p_approve,'reason',p_reason));
end$$;

create or replace function public.link_worker_business(p_worker uuid,p_business uuid) returns void language plpgsql security definer set search_path=public as $$begin
 if not admin_can('dispatch') or not exists(select 1 from business_members bm join businesses b on b.id=bm.business_id where bm.user_id=p_worker and bm.business_id=p_business and b.verification_status='approved' and b.is_published) then raise exception 'Administrator and existing approved membership required';end if;
 insert into worker_business_memberships values(p_worker,p_business,true) on conflict(worker_id,business_id) do update set approved=true;
 insert into audit_events(actor_id,action,entity_id,detail) values(auth.uid(),'link_business',p_worker,jsonb_build_object('business',p_business));
end$$;

create or replace function public.create_field_job(p_source uuid,p_kind text,p_city text,p_role text,p_fee bigint,p_share_bps int,p_business uuid default null) returns uuid language plpgsql security definer set search_path=public as $$
declare n uuid;e emergency_requests;b bookings;v uuid;c uuid;t text;issue_text text;loc text;lat double precision;lng double precision;biz uuid;begin
 if p_kind='emergency' then select * into e from emergency_requests where id=p_source for update; if e.id is null or e.status<>'requested' then raise exception 'Emergency unavailable';end if;c:=e.customer_id;v:=e.vehicle_id;t:=e.type;issue_text:=e.note;loc:=e.location_text;lat:=e.latitude;lng:=e.longitude;biz:=p_business;
 elsif p_kind='booking' then select * into b from bookings where id=p_source for update;if b.id is null or b.status not in('requested','accepted') then raise exception 'Booking unavailable';end if;c:=b.customer_id;v:=b.vehicle_id;select name into t from services where id=b.service_id;issue_text:=b.note;loc:=p_city;biz:=b.business_id;
 else raise exception 'Invalid source';end if;
 if not admin_can('dispatch') and (p_kind='emergency' or not field_manager(biz)) then raise exception 'Dispatch permission required';end if;
 if biz is not null and not exists(select 1 from businesses where id=biz and verification_status='approved' and is_published) then raise exception 'Business unavailable';end if;
 insert into job_assignments(customer_id,business_id,emergency_request_id,booking_id,title,issue,city,location_text,latitude,longitude,vehicle_id,service_role,base_minor,worker_share_bps) values(c,biz,case when p_kind='emergency' then p_source end,case when p_kind='booking' then p_source end,t,issue_text,p_city,loc,lat,lng,v,p_role,p_fee,p_share_bps) returning id into n;
 insert into job_status_events(job_id,actor_id,status) values(n,auth.uid(),'requested');
 insert into audit_events(actor_id,action,entity_id) values(auth.uid(),'create_field_job',n);return n;
end$$;

create or replace function public.offer_field_job(p_job uuid,p_worker uuid,p_minutes int default 5) returns uuid language plpgsql security definer set search_path=public as $$declare j job_assignments;o uuid;summary text;begin
 select * into j from job_assignments where id=p_job for update;
 if not (admin_can('dispatch') or field_manager(j.business_id)) or j.status not in('requested','offered') or not worker_eligible(p_worker,p_job) or p_minutes not between 1 and 30 then raise exception 'Worker or job not eligible';end if;
 select make||' '||model into summary from customer_vehicles where id=j.vehicle_id;
 insert into job_offers(job_id,worker_id,title,approx_location,vehicle_summary,proposed_minor,deadline) values(p_job,p_worker,j.title,j.city,coalesce(summary,'Vehicle'),j.base_minor,now()+make_interval(mins=>p_minutes)) returning id into o;
 update job_assignments set status='offered' where id=p_job;
 insert into job_status_events(job_id,actor_id,status) values(p_job,auth.uid(),'offered');return o;
end$$;

create or replace function public.provider_set_commission(p_business uuid,p_bps int) returns void language plpgsql security definer set search_path=public as $$begin if not admin_can('settings') then raise exception 'Administrator required';end if;update businesses set commission_bps=p_bps where id=p_business;insert into audit_events(actor_id,action,entity_id,detail) values(auth.uid(),'set_commission',p_business,jsonb_build_object('bps',p_bps));end$$;

create or replace function public.provider_create_payout(p_business uuid,p_reference text) returns uuid language plpgsql security definer set search_path=public as $$declare pid uuid;amount_value bigint;begin
 if not admin_can('finance') then raise exception 'Administrator required';end if;perform 1 from businesses where id=p_business for update;
 select sum(e.net_minor) into amount_value from business_earnings e join payments p on p.id=e.payment_id where e.business_id=p_business and p.status='verified' and not exists(select 1 from business_payout_items i where i.earning_id=e.id);
 if coalesce(amount_value,0)<=0 then raise exception 'No unallocated verified earnings';end if;
 insert into business_payouts(business_id,amount_minor,reference) values(p_business,amount_value,p_reference) returning id into pid;
 insert into business_payout_items select pid,e.id from business_earnings e join payments p on p.id=e.payment_id where e.business_id=p_business and p.status='verified' and not exists(select 1 from business_payout_items i where i.earning_id=e.id);return pid;
end$$;

create or replace function public.create_worker_payout(p_worker uuid,p_reference text) returns uuid language plpgsql security definer set search_path=public as $$declare n uuid;total bigint;begin
 if not admin_can('finance') then raise exception 'Administrator required';end if;perform 1 from field_worker_profiles where worker_id=p_worker for update;
 select sum(e.earned_minor) into total from worker_earnings e join job_assignments j on j.id=e.job_id where e.worker_id=p_worker and j.payment_status='verified' and not exists(select 1 from payout_items i where i.earning_id=e.id);
 if coalesce(total,0)<=0 then raise exception 'No unpaid verified earnings';end if;
 insert into payouts(worker_id,amount_minor,reference) values(p_worker,total,p_reference) returning id into n;
 insert into payout_items select n,e.id from worker_earnings e join job_assignments j on j.id=e.job_id where e.worker_id=p_worker and j.payment_status='verified' and not exists(select 1 from payout_items i where i.earning_id=e.id);
 insert into audit_events(actor_id,action,entity_id) values(auth.uid(),'create_payout',n);return n;
end$$;

create or replace function public.provider_settle_payout(p_payout uuid,p_reference text,p_paid boolean) returns void language plpgsql security definer set search_path=public as $$begin  if p_paid and not exists(select 1 from admin_settlement_receipts r join business_payouts p on p.id=r.payout_id join admin_payout_approvals a on a.payout_id=p.id and a.kind='business' where r.reference=p_reference and r.kind='business' and r.payout_id=p_payout and r.amount_minor=p.amount_minor and r.currency='TZS') then raise exception 'Verified payout-provider settlement receipt and approval required';end if;if (not admin_can('finance') and auth.role()<>'service_role') or length(trim(p_reference))<3 then raise exception 'Administrator and settlement reference required';end if;perform 1 from business_payouts where id=p_payout for update;if p_paid and exists(select 1 from business_payout_items i join business_earnings e on e.id=i.earning_id join payments p on p.id=e.payment_id where i.payout_id=p_payout and p.status<>'verified') then raise exception 'Payout includes unavailable earnings';end if;update business_payouts set status=case when p_paid then 'paid' else 'failed' end,reference=p_reference where id=p_payout and status<>'paid';insert into audit_events(actor_id,action,entity_id,detail) values(auth.uid(),'provider_settle_payout',p_payout,jsonb_build_object('reference',p_reference,'paid',p_paid));end$$;

create or replace function public.mark_worker_payout(p_payout uuid,p_paid boolean,p_reference text) returns void language plpgsql security definer set search_path=public as $$begin
 if p_paid and not exists(select 1 from admin_settlement_receipts r join payouts p on p.id=r.payout_id join admin_payout_approvals a on a.payout_id=p.id and a.kind='worker' where r.reference=p_reference and r.kind='worker' and r.payout_id=p_payout and r.amount_minor=p.amount_minor and r.currency='TZS') then raise exception 'Verified payout-provider settlement receipt and approval required';end if;
 if (not admin_can('finance') and auth.role()<>'service_role') or length(trim(p_reference))<3 then raise exception 'Administrator and settlement reference required';end if;
 update payouts set status=case when p_paid then 'paid' else 'failed' end,reference=p_reference where id=p_payout and status<>'paid';
 insert into audit_events(actor_id,action,entity_id,detail) values(auth.uid(),'settle_payout',p_payout,jsonb_build_object('paid',p_paid,'reference',p_reference));
end$$;

create or replace function public.provider_record_payment(p_kind text,p_target uuid,p_status text,p_reference text) returns void language plpgsql security definer set search_path=public as $$declare amount_value bigint;pid uuid;previous text;r record;fee bigint;begin
if p_status in('verified','refunded') and auth.role()<>'service_role' and not exists(select 1 from admin_payment_receipts where kind=p_kind and target_id=p_target and reference=p_reference and status=p_status) then raise exception 'Verified payment-provider receipt required';end if;
 if not admin_can('finance') and auth.role()<>'service_role' then raise exception 'Verified backend or administrator required';end if;
 if p_status not in('processing','verified','failed','refunded') or length(trim(p_reference))<3 then raise exception 'Invalid payment update';end if;
 if p_kind='booking' then
 perform 1 from bookings where id=p_target for update;
 if exists(select 1 from job_assignments where booking_id=p_target) then raise exception 'Field job payment uses its own verified settlement workflow';end if;
 select agreed_minor into amount_value from bookings where id=p_target and status='completed';
 select id,status into pid,previous from payments where booking_id=p_target;
 elsif p_kind='order' then perform 1 from orders where id=p_target for update;
 select total_minor into amount_value from orders where id=p_target and status in('ready','completed');select id,status into pid,previous from payments where order_id=p_target;
 else raise exception 'Invalid transaction kind';end if;
 if amount_value is null then raise exception 'Confirmed work or ready order required';end if;
 if previous='refunded' then if p_status='refunded' then return;else raise exception 'Refunded payment is final';end if;end if;
 if previous='verified' and p_status='verified' then return;end if;
 if previous='verified' and p_status<>'refunded' then raise exception 'Verified payment is final';end if;
 if p_status='refunded' and previous is distinct from 'verified' then raise exception 'Only verified payment can be refunded';end if;
 if p_status='refunded' then
 perform 1 from businesses b where b.id in(select business_id from business_earnings where payment_id=pid) order by b.id for update;
 if exists(select 1 from business_payout_items i join business_earnings e on e.id=i.earning_id where e.payment_id=pid) then raise exception 'Allocated earnings require an administrator recovery workflow before refund';end if;end if;
 if pid is null then insert into payments(booking_id,order_id,amount_minor,status,gateway_reference) values(case when p_kind='booking' then p_target end,case when p_kind='order' then p_target end,amount_value,p_status,p_reference) returning id into pid;else update payments set status=p_status,gateway_reference=p_reference where id=pid;end if;
 if p_kind='order' then update orders set payment_status=p_status where id=p_target;end if;
 if p_status='verified' then
 if p_kind='booking' then select business_id into r from bookings where id=p_target;select floor(amount_value::numeric*commission_bps/10000)::bigint into fee from businesses where id=r.business_id;insert into business_earnings(business_id,payment_id,gross_minor,fee_minor,net_minor) values(r.business_id,pid,amount_value,fee,amount_value-fee) on conflict do nothing;
 else for r in select i.business_id,sum(i.quantity::bigint*i.unit_price_minor) as subtotal from order_items i join provider_order_fulfillments f on f.order_id=i.order_id and f.business_id=i.business_id where i.order_id=p_target and f.status<>'cancelled' group by i.business_id loop select floor(r.subtotal::numeric*commission_bps/10000)::bigint into fee from businesses where id=r.business_id;insert into business_earnings(business_id,payment_id,gross_minor,fee_minor,net_minor) values(r.business_id,pid,r.subtotal,fee,r.subtotal-fee) on conflict do nothing;end loop;end if;
 end if;
 insert into audit_events(actor_id,action,entity_id,detail) values(auth.uid(),'provider_payment_'||p_status,p_target,jsonb_build_object('reference',p_reference));
end$$;

create or replace function public.record_job_payment(p_job uuid,p_status text,p_reference text) returns void language plpgsql security definer set search_path=public as $$declare j job_assignments;begin
if p_status in('verified','refunded') and auth.role()<>'service_role' and not exists(select 1 from admin_payment_receipts where kind='job' and target_id=p_job and reference=p_reference and status=p_status) then raise exception 'Verified payment-provider receipt required';end if;
 if not admin_can('finance') and auth.role()<>'service_role' then raise exception 'Verified backend or administrator required';end if;
 select * into j from job_assignments where id=p_job for update;
 if j.id is null or p_status not in('processing','verified','failed','refunded') or length(trim(p_reference))<3 then raise exception 'Invalid payment update';end if;
 if j.payment_status='verified' and p_status='verified' then return;end if;
 if p_status='verified' and j.status<>'customer_confirmed' then raise exception 'Customer confirmation required';end if;
 if p_status='refunded' and j.payment_status<>'verified' then raise exception 'Only verified payments may be refunded';end if;
 if j.payment_status='verified' and p_status not in('verified','refunded') then raise exception 'Verified payment is final';end if;
 update job_assignments set payment_status=p_status,status=case when p_status='verified' then 'closed' when p_status='refunded' then 'disputed' else status end where id=p_job;
 if p_status='verified' then insert into worker_earnings(job_id,worker_id,gross_minor,earned_minor) values(p_job,j.worker_id,j.base_minor+j.approved_extra_minor,floor((j.base_minor+j.approved_extra_minor)::numeric*j.worker_share_bps/10000)::bigint) on conflict(job_id) do nothing;
 insert into job_status_events(job_id,actor_id,status,reason) values(p_job,auth.uid(),'closed','Verified payment');end if;
 insert into payments(field_job_id,amount_minor,status,gateway_reference) values(p_job,j.base_minor+j.approved_extra_minor,p_status,p_reference) on conflict(field_job_id) do update set status=excluded.status,gateway_reference=excluded.gateway_reference;
 insert into audit_events(actor_id,action,entity_id,detail) values(auth.uid(),'payment_'||p_status,p_job,jsonb_build_object('reference',p_reference));
end$$;

-- Block suspended accounts in all previously exposed transactional functions, which bypass RLS.
do $$declare f record;definition text;begin for f in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace join pg_language l on l.oid=p.prolang where n.nspname='public' and p.prosecdef and l.lanname='plpgsql' and p.prorettype<>'trigger'::regtype loop definition:=pg_get_functiondef(f.oid);definition:=regexp_replace(definition,'\mbegin\M', 'begin if account_is_suspended(auth.uid()) then raise exception ''Account suspended'' using errcode=''42501'';end if;', 'i');execute definition;end loop;end$$;
-- Expose only the explicitly reviewed entry points; trigger functions remain inaccessible.
do $$declare f record;begin for f in select p.oid::regprocedure as signature,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and (p.proname like 'admin_%' or p.proname in('account_is_suspended','customer_support_ticket','support_reply','support_attach')) loop execute format('revoke all on function %s from public,anon,authenticated',f.signature);if f.proname<>'admin_sync_legacy' then execute format('grant execute on function %s to authenticated,service_role',f.signature);end if;end loop;end$$;

-- Suspended workers must not remain offer candidates.
create or replace function public.worker_eligible(w uuid,j uuid) returns boolean language sql stable security definer set search_path=public as $$select not account_is_suspended(w) and exists(select 1 from field_worker_profiles p join worker_availability a on a.worker_id=p.worker_id join job_assignments n on n.id=j where p.worker_id=w and p.verification_status='approved' and a.online and exists(select 1 from field_worker_roles r where r.worker_id=w and r.role=n.service_role and r.approved) and exists(select 1 from worker_service_areas s where s.worker_id=w and lower(s.city)=lower(n.city)) and (p.independent or exists(select 1 from worker_business_memberships m join businesses b on b.id=m.business_id join business_members bm on bm.business_id=b.id and bm.user_id=w where m.worker_id=w and m.business_id=n.business_id and m.approved and b.verification_status='approved' and b.is_published)))$$;


-- ===== 202610040205_gateway_receipts.sql =====
-- Called only by a signature-validating webhook using a secret service-role credential.
create or replace function public.admin_ingest_payment(p_kind text,p_target uuid,p_amount bigint,p_currency text,p_status text,p_reference text) returns void language plpgsql security definer set search_path=public as $$declare due bigint;old_receipt admin_payment_receipts;begin
 if auth.role()<>'service_role' then raise exception 'Trusted webhook required';end if;if p_currency<>'TZS' or p_status not in('verified','refunded') or length(p_reference)<3 then raise exception 'Invalid receipt';end if;
 if p_kind='booking' then select agreed_minor into due from bookings where id=p_target and status='completed' for update;
 elsif p_kind='order' then select total_minor into due from orders where id=p_target and status in('ready','completed') for update;
 elsif p_kind='job' then select base_minor+approved_extra_minor into due from job_assignments where id=p_target and status in('customer_confirmed','closed') for update;else raise exception 'Invalid transaction';end if;
 if due is null or due<>p_amount then raise exception 'Receipt amount does not match confirmed invoice';end if;
 select * into old_receipt from admin_payment_receipts where reference=p_reference;if old_receipt.reference is not null then if old_receipt.kind<>p_kind or old_receipt.target_id<>p_target or old_receipt.amount_minor<>p_amount or old_receipt.status<>p_status then raise exception 'Receipt replay mismatch';end if;return;end if;
 insert into admin_payment_receipts values(p_reference,p_kind,p_target,p_amount,p_currency,p_status,now());
 if p_kind='job' then perform record_job_payment(p_target,p_status,p_reference);else perform provider_record_payment(p_kind,p_target,p_status,p_reference);end if;
 insert into audit_events(action,entity_id,detail) values('gateway_payment_receipt',p_target,jsonb_build_object('reference',p_reference,'amount_minor',p_amount,'status',p_status));
end$$;
create or replace function public.admin_ingest_settlement(p_kind text,p_payout uuid,p_amount bigint,p_currency text,p_reference text) returns void language plpgsql security definer set search_path=public as $$declare due bigint;old_receipt admin_settlement_receipts;begin
 if auth.role()<>'service_role' then raise exception 'Trusted webhook required';end if;if p_currency<>'TZS' or length(p_reference)<3 or not exists(select 1 from admin_payout_approvals where kind=p_kind and payout_id=p_payout) then raise exception 'Approved payout and valid receipt required';end if;
 if p_kind='business' then select amount_minor into due from business_payouts where id=p_payout for update;elsif p_kind='worker' then select amount_minor into due from payouts where id=p_payout for update;else raise exception 'Invalid payout kind';end if;if due is null or due<>p_amount then raise exception 'Settlement amount mismatch';end if;
 select * into old_receipt from admin_settlement_receipts where reference=p_reference;if old_receipt.reference is not null then if old_receipt.kind<>p_kind or old_receipt.payout_id<>p_payout or old_receipt.amount_minor<>p_amount then raise exception 'Receipt replay mismatch';end if;return;end if;
 insert into admin_settlement_receipts values(p_reference,p_kind,p_payout,p_amount,p_currency,now());
 if p_kind='business' then perform provider_settle_payout(p_payout,p_reference,true);else perform mark_worker_payout(p_payout,true,p_reference);end if;
 insert into audit_events(action,entity_id,detail) values('gateway_payout_settlement',p_payout,jsonb_build_object('reference',p_reference,'amount_minor',p_amount));
end$$;
revoke all on function admin_ingest_payment(text,uuid,bigint,text,text,text),admin_ingest_settlement(text,uuid,bigint,text,text) from public,anon,authenticated;
grant execute on function admin_ingest_payment(text,uuid,bigint,text,text,text),admin_ingest_settlement(text,uuid,bigint,text,text) to service_role;
do $$declare t text;begin if exists(select 1 from pg_publication where pubname='supabase_realtime') then foreach t in array array['admin_role_assignments','verification_decisions','listing_moderation_events','support_tickets','support_ticket_messages','support_internal_notes','reconciliation_exceptions','audit_events'] loop if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then execute format('alter publication supabase_realtime add table public.%I',t);end if;end loop;end if;end$$;


COMMIT;
