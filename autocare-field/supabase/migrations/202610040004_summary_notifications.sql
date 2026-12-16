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
