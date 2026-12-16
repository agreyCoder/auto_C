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
