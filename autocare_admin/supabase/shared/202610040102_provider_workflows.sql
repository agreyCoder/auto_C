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
