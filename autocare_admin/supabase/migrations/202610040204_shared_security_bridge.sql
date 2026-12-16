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
