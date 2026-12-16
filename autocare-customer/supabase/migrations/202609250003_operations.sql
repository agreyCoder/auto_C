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
