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
