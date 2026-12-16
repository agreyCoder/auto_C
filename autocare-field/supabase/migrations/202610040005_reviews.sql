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
