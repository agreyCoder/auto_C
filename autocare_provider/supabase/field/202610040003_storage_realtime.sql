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
