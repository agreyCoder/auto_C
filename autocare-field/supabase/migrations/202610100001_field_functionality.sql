-- AutoCare Field functionality upgrade. Apply LAST to the existing SHARED project.
-- Transactional, repeatable and additive. No user data is deleted.
begin;
do $$begin
 if to_regclass('public.job_assignments') is null or to_regprocedure('public.register_worker(text,text,text,text,text[],text,text)') is null then
  raise exception 'Install the existing shared AutoCare field schema before this upgrade';
 end if;
end$$;

create table if not exists public.field_role_catalog(
 role text primary key check(length(trim(role)) between 2 and 60),
 required_documents text[] not null default array['identity']::text[]
  check(required_documents <@ array['identity','license','qualification','vehicle']::text[] and 'identity'=any(required_documents)),
 requires_vehicle boolean not null default false,
 enabled boolean not null default true,
 created_at timestamptz not null default now());
insert into public.field_role_catalog(role,required_documents,requires_vehicle) values
 ('Driver',array['identity','license','vehicle'],true),
 ('Mechanic',array['identity','qualification'],false),
 ('Tow Operator',array['identity','license','vehicle'],true)
on conflict(role) do nothing;
alter table public.field_role_catalog enable row level security;
revoke all on public.field_role_catalog from public,anon,authenticated;
grant select on public.field_role_catalog to authenticated;
drop policy if exists field_role_catalog_read on public.field_role_catalog;
create policy field_role_catalog_read on public.field_role_catalog for select to authenticated using(true);

-- Respect scoped admin permissions in the combined backend; retain standalone compatibility.
create or replace function public.field_upgrade_allowed(p_permission text) returns boolean language plpgsql stable security definer set search_path=public as $$
declare result boolean;begin
 if auth.uid() is null then return false;end if;
 if to_regprocedure('public.account_is_suspended(uuid)') is not null then
  execute 'select public.account_is_suspended($1)' into result using auth.uid();
  if result then return false;end if;
 end if;
 if to_regprocedure('public.admin_can(text)') is not null then
  execute 'select public.admin_can($1)' into result using p_permission;return coalesce(result,false);
 end if;
 return public.field_admin();
end$$;
create or replace function public.field_upgrade_active() returns boolean language plpgsql stable security definer set search_path=public as $$
declare suspended boolean;begin
 if auth.uid() is null then return false;end if;
 if to_regprocedure('public.account_is_suspended(uuid)') is not null then
  execute 'select public.account_is_suspended($1)' into suspended using auth.uid();
  return not coalesce(suspended,false);
 end if;return true;
end$$;
create or replace function public.set_field_role(p_role text,p_documents text[],p_vehicle boolean,p_enabled boolean) returns void language plpgsql security definer set search_path=public as $$begin
 if not field_upgrade_allowed('settings') then raise exception 'Administrator settings permission required';end if;
 insert into field_role_catalog(role,required_documents,requires_vehicle,enabled) values(trim(p_role),p_documents,p_vehicle,p_enabled)
 on conflict(role) do update set required_documents=excluded.required_documents,requires_vehicle=excluded.requires_vehicle,enabled=excluded.enabled;
 insert into audit_events(actor_id,action,detail) values(auth.uid(),'field_role_configuration',jsonb_build_object('role',trim(p_role),'enabled',p_enabled));
end$$;
create or replace function public.field_documents_complete(p_worker uuid) returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from field_worker_roles where worker_id=p_worker)
 and not exists(select 1 from field_worker_roles r join field_role_catalog c on c.role=r.role
 cross join lateral unnest(c.required_documents) d(kind)
 where r.worker_id=p_worker and not exists(select 1 from worker_documents w where w.worker_id=p_worker and w.kind=d.kind));
$$;
-- Replace only the old fixed-role checks; existing roles and public signatures remain intact.
do $$declare item record;begin
 for item in select conrelid::regclass as tab,conname from pg_constraint
 where conrelid in('public.field_worker_roles'::regclass,'public.job_assignments'::regclass) and contype='c'
 and pg_get_constraintdef(oid) like '%Driver%' and pg_get_constraintdef(oid) like '%Mechanic%' and pg_get_constraintdef(oid) like '%Tow Operator%'
 loop execute format('alter table %s drop constraint %I',item.tab,item.conname);end loop;
 if not exists(select 1 from pg_constraint where conrelid='public.field_worker_roles'::regclass and conname='field_role_catalog_fk') then
 alter table public.field_worker_roles add constraint field_role_catalog_fk foreign key(role) references public.field_role_catalog(role);end if;
 if not exists(select 1 from pg_constraint where conrelid='public.job_assignments'::regclass and conname='job_role_catalog_fk') then
 alter table public.job_assignments add constraint job_role_catalog_fk foreign key(service_role) references public.field_role_catalog(role);end if;
end$$;
-- Amend installed definitions rather than replacing shared admin/suspension guards.
do $$declare definition text;replacement text;begin
 select pg_get_functiondef('public.register_worker(text,text,text,text,text[],text,text)'::regprocedure) into definition;
 replacement:=replace(definition,$anchor$not p_roles<@array['Driver','Mechanic','Tow Operator']::text[]$anchor$,'exists(select 1 from unnest(p_roles) x(role) where not exists(select 1 from field_role_catalog c where c.role=x.role and c.enabled))');
 replacement:=replace(replacement,$anchor$p_roles && array['Driver','Tow Operator']::text[]$anchor$,'exists(select 1 from field_role_catalog c where c.role=any(p_roles) and c.requires_vehicle)');
 if replacement=definition and position('field_role_catalog' in definition)=0 then raise exception 'Unknown register_worker contract. Upgrade aborted without changing data';end if;
 execute replacement;
 select pg_get_functiondef('public.submit_worker_review()'::regprocedure) into definition;
 if position('field_documents_complete' in definition)=0 then
 definition:=regexp_replace(definition,'\mbegin\M','begin if not public.field_documents_complete(auth.uid()) then raise exception ''Required documents missing'';end if;','i');execute definition;end if;
 select pg_get_functiondef('public.review_worker(uuid,boolean,text,boolean)'::regprocedure) into definition;
 if position('field_documents_complete' in definition)=0 then
 definition:=regexp_replace(definition,'\mbegin\M','begin if not public.field_upgrade_allowed(''verification'') then raise exception ''Administrator required'';end if; if p_approve and not public.field_documents_complete(p_worker) then raise exception ''Required documents missing'';end if;','i');execute definition;end if;
 select pg_get_functiondef('public.worker_eligible(uuid,uuid)'::regprocedure) into definition;
 if position('field_role_catalog' in definition)=0 then
 replacement:=replace(definition,'r.approved','r.approved and exists(select 1 from public.field_role_catalog c where c.role=r.role and c.enabled)');
 if replacement=definition then raise exception 'Unknown worker_eligible contract';end if;execute replacement;end if;
end$$;

create table if not exists public.job_arrival_evidence(
 job_id uuid primary key references public.job_assignments(id),worker_id uuid not null references public.field_worker_profiles(worker_id),
 arrived_at timestamptz not null default now(),latitude double precision,longitude double precision,manual_reason text,
 verified_by uuid references public.profiles(id),verified_at timestamptz,verification_note text,
 check((latitude is not null and longitude is not null and latitude between -90 and 90 and longitude between -180 and 180)
 or (latitude is null and longitude is null and length(trim(coalesce(manual_reason,'')))>=5)),
 check((verified_by is null and verified_at is null) or (verified_by is not null and verified_at is not null)));
alter table public.job_arrival_evidence enable row level security;
revoke all on public.job_arrival_evidence from public,anon,authenticated;
grant select on public.job_arrival_evidence to authenticated;
drop policy if exists arrival_evidence_read on public.job_arrival_evidence;
create policy arrival_evidence_read on public.job_arrival_evidence for select to authenticated using(public.job_participant(job_id));
do $$declare definition text;anchor text;begin
 select pg_get_functiondef('public.transition_field_job(uuid,text,text,double precision,double precision)'::regprocedure) into definition;
 if position('job_arrival_evidence' in definition)=0 then
 anchor:='insert into job_status_events(job_id,actor_id,status,reason) values(p_job,auth.uid(),p_status';
 if position(anchor in definition)=0 then raise exception 'Unknown transition_field_job contract';end if;
 definition:=replace(definition,anchor,'if p_status=''arrived'' then insert into public.job_arrival_evidence(job_id,worker_id,latitude,longitude,manual_reason) values(p_job,j.worker_id,p_lat,p_lng,case when p_lat is null then trim(p_reason) else null end) on conflict(job_id) do nothing;end if; '||anchor);
 execute definition;end if;
end$$;
create or replace function public.verify_field_arrival(p_job uuid,p_note text) returns void language plpgsql security definer set search_path=public as $$declare j job_assignments;begin
 select * into j from job_assignments where id=p_job for update;
 if not field_upgrade_active() or j.id is null or not (j.customer_id=auth.uid() or field_manager(j.business_id)) or j.worker_id=auth.uid() then raise exception 'Customer or authorized provider verification required';end if;
 if length(trim(coalesce(p_note,'')))<5 then raise exception 'Verification note required';end if;
 update job_arrival_evidence set verified_by=auth.uid(),verified_at=now(),verification_note=trim(p_note) where job_id=p_job and verified_at is null;
 if not found then raise exception 'Arrival is absent or already verified';end if;
 insert into audit_events(actor_id,action,entity_id,detail) values(auth.uid(),'verify_field_arrival',p_job,jsonb_build_object('note',trim(p_note)));
end$$;

-- Atomic, idempotent job-message insert. Shared ordinary conversations are untouched.
create or replace function public.send_field_message(p_id uuid,p_conversation uuid,p_body text,p_path text default null) returns uuid language plpgsql security definer set search_path=public as $$
declare j job_assignments;c conversations;m messages;begin
 select * into c from conversations where id=p_conversation;
 select * into j from job_assignments where id=c.job_id for update;
 if not field_upgrade_active() or j.id is null or not job_participant(j.id) then raise exception 'Job conversation denied';end if;
 select * into m from messages where id=p_id;
 if m.id is not null then
  if m.conversation_id<>p_conversation or m.sender_id<>auth.uid() or m.body<>trim(p_body)
  or (p_path is null and exists(select 1 from message_attachments where message_id=p_id))
  or (p_path is not null and not exists(select 1 from message_attachments where message_id=p_id and object_path=p_path)) then raise exception 'Conflicting message retry';end if;
  return p_id;
 end if;
 if j.status in('closed','cancelled','expired','disputed') then raise exception 'Job conversation is read-only';end if;
 if length(trim(coalesce(p_body,''))) not between 1 and 4000 then raise exception 'Message must contain 1 to 4000 characters';end if;
 if p_path is not null and (split_part(p_path,'/',1)<>j.id::text or split_part(p_path,'/',2)<>auth.uid()::text or not exists(select 1 from storage.objects where bucket_id='job-attachments' and name=p_path)) then raise exception 'Attachment denied';end if;
 insert into messages(id,conversation_id,sender_id,body) values(p_id,p_conversation,auth.uid(),trim(p_body));
 if p_path is not null then insert into message_attachments(message_id,job_id,object_path) values(p_id,j.id,p_path);end if;
 return p_id;
end$$;
create or replace function public.field_message_attachments(p_conversation uuid,p_messages uuid[]) returns setof public.message_attachments language plpgsql stable security definer set search_path=public as $$begin
 if not field_upgrade_active() or not exists(select 1 from conversations c where c.id=p_conversation and job_participant(c.job_id)) or cardinality(p_messages)>300 then raise exception 'Conversation denied';end if;
 return query select a.* from message_attachments a join messages m on m.id=a.message_id where m.conversation_id=p_conversation and m.id=any(p_messages);
end$$;
create or replace function public.field_earnings_page(p_offset int default 0,p_limit int default 30) returns setof public.worker_earnings language plpgsql stable security definer set search_path=public as $$begin
 if not field_upgrade_active() or p_offset<0 or p_limit not between 1 and 300 then raise exception 'Invalid earnings request';end if;
 return query select e.* from worker_earnings e join job_assignments j on j.id=e.job_id where e.worker_id=auth.uid() and j.payment_status='verified' order by e.created_at desc,e.id desc limit p_limit offset p_offset;
end$$;

-- Scheduled timeout maintenance; locks the job before offers, like acceptance.
create or replace function public.expire_field_offers() returns int language plpgsql security definer set search_path=public as $$declare j job_assignments;count_jobs int:=0;begin
 if auth.role()<>'service_role' and not field_upgrade_allowed('dispatch') then raise exception 'Dispatch backend required';end if;
 for j in select a.* from job_assignments a where a.status='offered' and exists(select 1 from job_offers o where o.job_id=a.id and o.status='offered' and o.deadline<=now()) for update skip locked loop
  update job_offers set status='expired' where job_id=j.id and status='offered' and deadline<=now();
  if not exists(select 1 from job_offers where job_id=j.id and status='offered' and deadline>now()) then
   update job_assignments set status='expired' where id=j.id;
   insert into job_status_events(job_id,actor_id,status,reason) values(j.id,auth.uid(),'expired','All offer response deadlines elapsed');
   if j.emergency_request_id is not null then update emergency_requests set status='unavailable' where id=j.emergency_request_id;end if;
   insert into audit_events(actor_id,action,entity_id) values(auth.uid(),'expire_field_job',j.id);count_jobs:=count_jobs+1;
  end if;
 end loop;return count_jobs;
end$$;

-- Secure every new entry point; helpers have no client EXECUTE.
revoke all on function public.field_upgrade_allowed(text),public.field_upgrade_active(),public.field_documents_complete(uuid) from public,anon,authenticated;
revoke all on function public.set_field_role(text,text[],boolean,boolean),public.verify_field_arrival(uuid,text),public.send_field_message(uuid,uuid,text,text),public.field_message_attachments(uuid,uuid[]),public.field_earnings_page(int,int),public.expire_field_offers() from public,anon,authenticated;
grant execute on function public.set_field_role(text,text[],boolean,boolean),public.verify_field_arrival(uuid,text),public.send_field_message(uuid,uuid,text,text),public.field_message_attachments(uuid,uuid[]),public.field_earnings_page(int,int),public.expire_field_offers() to authenticated,service_role;
-- Only field tables are added to Realtime; RLS continues to authorize row delivery.
do $$declare t text;begin if exists(select 1 from pg_publication where pubname='supabase_realtime') then
 foreach t in array array['field_role_catalog','job_arrival_evidence','job_checklist_items','job_work_notes','job_photos','extra_charge_items','worker_earnings','payouts','worker_settings','message_attachments','field_worker_roles','worker_business_memberships','worker_service_areas'] loop
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then execute format('alter publication supabase_realtime add table public.%I',t);end if;end loop;
end if;end$$;
notify pgrst,'reload schema';
commit;
