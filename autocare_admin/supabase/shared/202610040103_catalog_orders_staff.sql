create or replace function public.provider_save_product(p_id uuid,p_business uuid,p_name text,p_brand text,p_part text,p_oem text,p_description text,p_price bigint,p_stock int,p_condition text,p_threshold int,p_publish boolean,p_compatibility jsonb) returns uuid language plpgsql security definer set search_path=public as $$declare c jsonb;begin
 if not provider_can(p_business,'products') or not provider_capability(p_business,'parts') or length(trim(p_name))<2 or p_price not between 0 and 100000000000 or p_stock<0 or jsonb_typeof(p_compatibility)<>'array' or jsonb_array_length(p_compatibility)>30 then raise exception 'Product permission or fields invalid';end if;
 if exists(select 1 from products where id=p_id and business_id<>p_business) then raise exception 'Product belongs to another business';end if;
 insert into products(id,business_id,name,brand,part_number,oem_reference,description,price_minor,stock_quantity,condition,low_stock_at,status) values(p_id,p_business,p_name,p_brand,p_part,p_oem,p_description,p_price,p_stock,p_condition,p_threshold,case when p_publish then 'published' else 'draft' end) on conflict(id) do update set name=excluded.name,brand=excluded.brand,part_number=excluded.part_number,oem_reference=excluded.oem_reference,description=excluded.description,price_minor=excluded.price_minor,condition=excluded.condition,low_stock_at=excluded.low_stock_at,status=excluded.status;
 delete from product_vehicle_compatibility where product_id=p_id;
 for c in select * from jsonb_array_elements(p_compatibility) loop insert into product_vehicle_compatibility(product_id,make,model,year_from,year_to,verified) values(p_id,c->>'make',c->>'model',(c->>'year_from')::int,(c->>'year_to')::int,false);end loop;return p_id;
end$$;
create or replace function public.provider_inventory_adjust(p_id uuid,p_product uuid,p_delta int,p_reason text) returns void language plpgsql security definer set search_path=public as $$declare p products;begin
 select * into p from products where id=p_product for update;
 if not provider_can(p.business_id,'inventory') or length(trim(p_reason))<3 or p_delta=0 or abs(p_delta::bigint)>1000000 then raise exception 'Inventory permission or adjustment invalid';end if;
 if exists(select 1 from inventory_movements where id=p_id and product_id=p_product and delta=p_delta and reason=p_reason) then return;end if;
 if p.stock_quantity+p_delta<0 then raise exception 'Stock cannot be negative';end if;
 perform set_config('app.inventory_reason',p_reason,true);perform set_config('app.inventory_id',p_id::text,true);
 update products set stock_quantity=stock_quantity+p_delta where id=p_product;
 perform set_config('app.inventory_reason','',true);perform set_config('app.inventory_id','',true);
end$$;
create or replace function public.provider_inventory_audit() returns trigger language plpgsql security definer set search_path=public as $$declare delta_value int;movement_id uuid;begin
 if tg_op='INSERT' then delta_value:=new.stock_quantity;else delta_value:=new.stock_quantity-old.stock_quantity;end if;
 if delta_value<>0 then movement_id:=coalesce(nullif(current_setting('app.inventory_id',true),'')::uuid,gen_random_uuid());insert into inventory_movements(id,product_id,business_id,delta,reason,actor_id) values(movement_id,new.id,new.business_id,delta_value,coalesce(nullif(current_setting('app.inventory_reason',true),''),'Initial stock / customer reservation'),auth.uid());end if;return new;
end$$;
create trigger provider_stock_audit after insert or update of stock_quantity on public.products for each row execute function public.provider_inventory_audit();
create or replace function public.provider_create_fulfillment() returns trigger language plpgsql security definer set search_path=public as $$begin insert into provider_order_fulfillments(order_id,business_id) values(new.order_id,new.business_id) on conflict do nothing;return new;end$$;
create trigger provider_order_split after insert on public.order_items for each row execute function public.provider_create_fulfillment();
insert into public.provider_order_fulfillments(order_id,business_id) select distinct order_id,business_id from public.order_items on conflict do nothing;
create or replace function public.provider_order_list(p_business uuid,p_offset int default 0) returns jsonb language plpgsql stable security definer set search_path=public as $$begin
 if not provider_can(p_business,'orders') then raise exception 'Orders permission denied';end if;
 return coalesce((select jsonb_agg(to_jsonb(r)) from (select o.id,f.status,o.payment_status,o.created_at,o.delivery_method,o.delivery_address,(select sum(i.quantity::bigint*i.unit_price_minor) from order_items i where i.order_id=o.id and i.business_id=p_business) as own_total_minor,(select full_name from profiles where id=o.customer_id) as customer_name from orders o join provider_order_fulfillments f on f.order_id=o.id where f.business_id=p_business order by o.created_at desc limit 30 offset greatest(p_offset,0))r),'[]'::jsonb);
end$$;
create or replace function public.provider_order_action(p_order uuid,p_business uuid,p_status text,p_reason text default '') returns void language plpgsql security definer set search_path=public as $$declare f provider_order_fulfillments;o orders;stock_item record;header_status text;begin
 select * into o from orders where id=p_order for update;
 select * into f from provider_order_fulfillments where order_id=p_order and business_id=p_business for update;
 if f.order_id is null or not provider_can(p_business,'orders') then raise exception 'Order permission denied';end if;
 if f.status=p_status then return;end if;
 if not ((f.status='requested' and p_status='accepted') or (f.status='accepted' and p_status='processing') or (f.status='processing' and p_status='ready') or (f.status='ready' and p_status='completed') or (f.status in('requested','accepted','processing') and p_status='cancelled')) then raise exception 'Invalid order transition';end if;
 if p_status='completed' and o.payment_status<>'verified' then raise exception 'Verified payment required before fulfillment completion';end if;
 if p_status='cancelled' then
 if o.payment_status in('processing','verified','refunded') or length(trim(p_reason))<3 then raise exception 'Paid order cancellation requires authorized refund workflow';end if;
 if not f.stock_released then
 for stock_item in select product_id,quantity from order_items where order_id=p_order and business_id=p_business order by product_id loop perform set_config('app.inventory_reason','Cancelled reservation released',true);update products set stock_quantity=stock_quantity+stock_item.quantity where id=stock_item.product_id;end loop;
 end if;
 end if;
 update provider_order_fulfillments set status=p_status,stock_released=stock_released or p_status='cancelled',updated_at=now() where order_id=p_order and business_id=p_business;
 insert into provider_order_events(order_id,business_id,actor_id,status,reason) values(p_order,p_business,auth.uid(),p_status,p_reason);
 select case when bool_and(status='cancelled') then 'cancelled' when bool_and(status in('completed','cancelled')) then 'completed' when bool_and(status in('ready','completed','cancelled')) then 'ready' when bool_or(status='processing') then 'processing' when bool_or(status in('accepted','ready','completed')) then 'accepted' else 'requested' end into header_status from provider_order_fulfillments where order_id=p_order;
 update orders set status=header_status,subtotal_minor=(select coalesce(sum(i.quantity::bigint*i.unit_price_minor),0) from order_items i join provider_order_fulfillments ff on ff.order_id=i.order_id and ff.business_id=i.business_id where i.order_id=p_order and ff.status<>'cancelled'),total_minor=(select coalesce(sum(i.quantity::bigint*i.unit_price_minor),0)+case when header_status='cancelled' then 0 else o.delivery_minor end from order_items i join provider_order_fulfillments ff on ff.order_id=i.order_id and ff.business_id=i.business_id where i.order_id=p_order and ff.status<>'cancelled') where id=p_order;
 insert into order_status_events(order_id,actor_id,status) values(p_order,auth.uid(),header_status);
end$$;
create or replace function public.provider_staff_invite(p_business uuid,p_email text,p_role text,p_permissions text[]) returns uuid language plpgsql security definer set search_path=public as $$declare t uuid;begin
 if not provider_owner(p_business) or not provider_can(p_business,'staff') or p_email!~'^[^ @]+@[^ @]+\.[^ @]+$' or p_role not in('manager','staff') or not p_permissions<@array['view','bookings','services','products','inventory','orders','quotes','messages','finance','dispatch','staff']::text[] then raise exception 'Owner and valid invitation required';end if;
 insert into staff_invitations(business_id,email,member_role,permissions) values(p_business,lower(trim(p_email)),p_role,p_permissions) returning token into t;return t;
end$$;
create or replace function public.provider_accept_invite(p_token uuid) returns void language plpgsql security definer set search_path=public as $$declare i staff_invitations;e text;begin
 select * into i from staff_invitations where token=p_token for update;
 select lower(email) into e from auth.users where id=auth.uid();
 if i.id is null or i.email is distinct from e or i.expires_at<=now() or i.accepted_by is not null then raise exception 'Invitation expired or email mismatch';end if;
 if exists(select 1 from business_members where business_id=i.business_id and user_id=auth.uid() and member_role='owner') then raise exception 'Cannot replace owner membership';end if;
 insert into business_members values(i.business_id,auth.uid(),i.member_role) on conflict(business_id,user_id) do update set member_role=excluded.member_role;
 insert into business_staff_permissions values(i.business_id,auth.uid(),i.permissions,true) on conflict(business_id,user_id) do update set permissions=excluded.permissions;
 update staff_invitations set accepted_by=auth.uid() where id=i.id;
 insert into audit_events(actor_id,action,entity_id) values(auth.uid(),'accept_business_invite',i.business_id);
end$$;
create or replace function public.provider_manage_staff(p_business uuid,p_user uuid,p_available boolean,p_remove boolean) returns void language plpgsql security definer set search_path=public as $$begin
 if not provider_owner(p_business) or not provider_can(p_business,'staff') or not exists(select 1 from business_members where business_id=p_business and user_id=p_user and member_role<>'owner') then raise exception 'Owner and non-owner staff required';end if;
 if p_remove then delete from business_staff_permissions where business_id=p_business and user_id=p_user;delete from business_members where business_id=p_business and user_id=p_user;delete from worker_business_memberships where business_id=p_business and worker_id=p_user;
 else update business_staff_permissions set available=p_available where business_id=p_business and user_id=p_user;end if;
 insert into audit_events(actor_id,action,entity_id,detail) values(auth.uid(),'manage_business_staff',p_business,jsonb_build_object('user',p_user,'removed',p_remove));
end$$;
create or replace function public.provider_assign_staff(p_booking uuid,p_user uuid) returns void language plpgsql security definer set search_path=public as $$declare b bookings;begin select * into b from bookings where id=p_booking;
 if not provider_can(b.business_id,'dispatch') or not exists(select 1 from business_members where business_id=b.business_id and user_id=p_user) or exists(select 1 from business_staff_permissions where business_id=b.business_id and user_id=p_user and not available) then raise exception 'Staff assignment denied';end if;
 insert into staff_assignments values(p_booking,b.business_id,p_user,now()) on conflict(booking_id) do update set user_id=excluded.user_id;
end$$;
create or replace function public.provider_contact_thread(p_business uuid,p_customer uuid,p_kind text,p_target uuid) returns uuid language plpgsql security definer set search_path=public as $$declare c uuid;begin
 if not provider_can(p_business,'messages') then raise exception 'Messages permission denied';end if;
 if not ((p_kind='booking' and exists(select 1 from bookings where id=p_target and business_id=p_business and customer_id=p_customer)) or (p_kind='quote' and exists(select 1 from quotations where id=p_target and business_id=p_business and customer_id=p_customer)) or (p_kind='order' and exists(select 1 from orders o join order_items i on i.order_id=o.id where o.id=p_target and i.business_id=p_business and o.customer_id=p_customer))) then raise exception 'Conversation transaction mismatch';end if;
 insert into conversations(customer_id,business_id) values(p_customer,p_business) on conflict(customer_id,business_id) do update set updated_at=now() returning id into c;
 insert into conversation_links(conversation_id,booking_id,quotation_id,order_id) values(c,case when p_kind='booking' then p_target end,case when p_kind='quote' then p_target end,case when p_kind='order' then p_target end) on conflict(conversation_id) do update set booking_id=excluded.booking_id,quotation_id=excluded.quotation_id,order_id=excluded.order_id;
 return c;
end$$;
create or replace function public.provider_unread(p_conversation uuid,p_mark boolean default false) returns bigint language plpgsql security definer set search_path=public as $$declare n bigint;begin
 if not provider_conversation(p_conversation) then raise exception 'Conversation denied';end if;
 select count(*) into n from messages where conversation_id=p_conversation and sender_id<>auth.uid() and created_at>coalesce((select read_at from conversation_participants where conversation_id=p_conversation and user_id=auth.uid()),'-infinity'::timestamptz);
 if p_mark then insert into conversation_participants values(p_conversation,auth.uid(),now()) on conflict(conversation_id,user_id) do update set read_at=excluded.read_at;end if;return n;
end$$;
create or replace function public.provider_save_listing(p_id uuid,p_business uuid,p_kind text,p_title text,p_description text,p_city text,p_price bigint,p_publish boolean) returns uuid language plpgsql security definer set search_path=public as $$declare t text;cap text;begin
 t:=case p_kind when 'car' then 'car_listings' when 'rental' then 'rental_vehicles' when 'driver' then 'driver_offers' else null end;cap:=case p_kind when 'car' then 'dealer' when 'rental' then 'rental' when 'driver' then 'driver' end;
 if t is null or not provider_can(p_business,'products') or not provider_capability(p_business,cap) or length(trim(p_title))<2 or p_price not between 0 and 100000000000 then raise exception 'Listing unavailable';end if;
 if exists(select 1 from car_listings where id=p_id and business_id<>p_business) or exists(select 1 from rental_vehicles where id=p_id and business_id<>p_business) or exists(select 1 from driver_offers where id=p_id and business_id<>p_business) then raise exception 'Listing belongs to another business';end if;
 execute format('insert into %I(id,business_id,title,description,city,price_minor,status) values($1,$2,$3,$4,$5,$6,$7) on conflict(id) do update set title=excluded.title,description=excluded.description,city=excluded.city,price_minor=excluded.price_minor,status=excluded.status',t) using p_id,p_business,p_title,p_description,p_city,p_price,case when p_publish then 'published' else 'draft' end;return p_id;
end$$;
create policy provider_cars_read on public.car_listings for select to authenticated using(provider_can(business_id,'products'));
create policy provider_rentals_read on public.rental_vehicles for select to authenticated using(provider_can(business_id,'products'));
create policy provider_drivers_read on public.driver_offers for select to authenticated using(provider_can(business_id,'products'));
create policy provider_inquiries_read on public.marketplace_inquiries for select to authenticated using(exists(select 1 from car_listings l where l.id=listing_id and provider_can(l.business_id,'products')));
create policy provider_reservations_read on public.rental_reservations for select to authenticated using(exists(select 1 from rental_vehicles l where l.id=vehicle_id and provider_can(l.business_id,'bookings')));
create policy provider_driver_requests_read on public.driver_requests for select to authenticated using(exists(select 1 from driver_offers l where l.id=offer_id and provider_can(l.business_id,'bookings')));
create or replace function public.provider_market_action(p_target uuid,p_kind text,p_status text) returns void language plpgsql security definer set search_path=public as $$declare b uuid;s text;begin
 if p_kind='rental' then select l.business_id,r.status into b,s from rental_reservations r join rental_vehicles l on l.id=r.vehicle_id where r.id=p_target for update of r;
 elsif p_kind='driver' then select l.business_id,r.status into b,s from driver_requests r join driver_offers l on l.id=r.offer_id where r.id=p_target for update of r;else raise exception 'Invalid request';end if;
 if p_kind='rental' then perform 1 from rental_vehicles where id=(select vehicle_id from rental_reservations where id=p_target) for update;end if;
 if not provider_can(b,'bookings') or not ((s='requested' and p_status in('accepted','cancelled')) or (s='accepted' and p_status in('completed','cancelled'))) then raise exception 'Invalid reservation transition';end if;
 if p_kind='rental' and p_status='accepted' and exists(select 1 from rental_reservations a join rental_reservations n on n.vehicle_id=a.vehicle_id where n.id=p_target and a.id<>n.id and a.status='accepted' and a.starts_at<n.ends_at and a.ends_at>n.starts_at) then raise exception 'Vehicle already reserved';end if;
 if p_kind='rental' then update rental_reservations set status=p_status where id=p_target;else update driver_requests set status=p_status where id=p_target;end if;
 insert into provider_listing_events(business_id,target_id,kind,status,actor_id) values(b,p_target,p_kind,p_status,auth.uid());
end$$;
