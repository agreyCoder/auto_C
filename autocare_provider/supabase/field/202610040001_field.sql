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
