-- Browser/mobile access is restricted to approved public data and owned transactions.
create or replace function public.is_business_member(p_business uuid) returns boolean
language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.business_members where business_id=p_business and user_id=(select auth.uid()))
$$;
revoke all on function public.is_business_member(uuid) from public;
grant execute on function public.is_business_member(uuid) to authenticated;

-- All application tables explicitly enable RLS; no permissive default.
do $$ declare t text; begin
 foreach t in array array['profiles','businesses','business_members','business_capabilities','customer_vehicles','services','products','product_vehicle_compatibility','bookings','booking_status_events','quotation_requests','quotations','quotation_items','orders','order_items','order_status_events','emergency_requests','conversations','messages','notifications','vehicle_service_records','maintenance_schedules','favorites','reviews','payments','car_listings','rental_vehicles','driver_offers','marketplace_inquiries','rental_reservations','driver_requests'] loop
 execute format('alter table public.%I enable row level security',t);
 end loop;
end $$;
create policy profiles_read on public.profiles for select to authenticated using(id=(select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy businesses_public on public.businesses for select to authenticated using((verification_status='approved' and is_published) or public.is_business_member(id));
create policy members_read on public.business_members for select to authenticated using(user_id=(select auth.uid()) or public.is_business_member(business_id));
grant select on public.business_members to authenticated;
create policy capabilities_read on public.business_capabilities for select to authenticated using(exists(select 1 from public.businesses b where b.id=business_id and b.verification_status='approved' and b.is_published) or public.is_business_member(business_id));
create policy vehicles_select on public.customer_vehicles for select to authenticated using(owner_id=(select auth.uid()));
create policy vehicles_insert on public.customer_vehicles for insert to authenticated with check(owner_id=(select auth.uid()));
create policy vehicles_update on public.customer_vehicles for update to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy services_read on public.services for select to authenticated using((active and exists(select 1 from public.businesses b where b.id=business_id and b.verification_status='approved' and b.is_published)) or public.is_business_member(business_id));
create policy products_read on public.products for select to authenticated using((status='published' and exists(select 1 from public.businesses b where b.id=business_id and b.verification_status='approved' and b.is_published)) or public.is_business_member(business_id));
create policy compatibility_read on public.product_vehicle_compatibility for select to authenticated using(exists(select 1 from public.products p where p.id=product_id and p.status='published'));
create policy bookings_read on public.bookings for select to authenticated using(customer_id=(select auth.uid()) or public.is_business_member(business_id));
create policy booking_events_read on public.booking_status_events for select to authenticated using(exists(select 1 from public.bookings b where b.id=booking_id and (b.customer_id=(select auth.uid()) or public.is_business_member(b.business_id))));
create policy quote_requests_read on public.quotation_requests for select to authenticated using(customer_id=(select auth.uid()) or public.is_business_member(business_id));
create policy quote_requests_insert on public.quotation_requests for insert to authenticated with check(customer_id=(select auth.uid()) and exists(select 1 from public.customer_vehicles v where v.id=vehicle_id and v.owner_id=(select auth.uid())) and exists(select 1 from public.businesses b where b.id=business_id and b.verification_status='approved' and b.is_published));
create policy quotes_read on public.quotations for select to authenticated using(customer_id=(select auth.uid()) or public.is_business_member(business_id));
create policy quote_items_read on public.quotation_items for select to authenticated using(exists(select 1 from public.quotations q where q.id=quotation_id and (q.customer_id=(select auth.uid()) or public.is_business_member(q.business_id))));
create policy orders_read on public.orders for select to authenticated using(customer_id=(select auth.uid()));
create policy order_items_read on public.order_items for select to authenticated using(exists(select 1 from public.orders o where o.id=order_id and o.customer_id=(select auth.uid())) or public.is_business_member(business_id));
create policy order_events_read on public.order_status_events for select to authenticated using(exists(select 1 from public.orders o where o.id=order_id and o.customer_id=(select auth.uid())));
create policy emergency_read on public.emergency_requests for select to authenticated using(customer_id=(select auth.uid()) or assigned_worker_id=(select auth.uid()));
create policy emergency_insert on public.emergency_requests for insert to authenticated with check(customer_id=(select auth.uid()) and status='requested' and assigned_worker_id is null and exists(select 1 from public.customer_vehicles v where v.id=vehicle_id and v.owner_id=(select auth.uid())));
create policy conversations_read on public.conversations for select to authenticated using(customer_id=(select auth.uid()) or public.is_business_member(business_id));
create policy messages_read on public.messages for select to authenticated using(exists(select 1 from public.conversations c where c.id=conversation_id and (c.customer_id=(select auth.uid()) or public.is_business_member(c.business_id))));
create policy messages_insert on public.messages for insert to authenticated with check(sender_id=(select auth.uid()) and exists(select 1 from public.conversations c where c.id=conversation_id and (c.customer_id=(select auth.uid()) or public.is_business_member(c.business_id))));
create policy notifications_read on public.notifications for select to authenticated using(recipient_id=(select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated using(recipient_id=(select auth.uid())) with check(recipient_id=(select auth.uid()));
create policy records_read on public.vehicle_service_records for select to authenticated using(exists(select 1 from public.customer_vehicles v where v.id=vehicle_id and v.owner_id=(select auth.uid())));
create policy schedules_read on public.maintenance_schedules for select to authenticated using(exists(select 1 from public.customer_vehicles v where v.id=vehicle_id and v.owner_id=(select auth.uid())));
create policy favorites_select on public.favorites for select to authenticated using(customer_id=(select auth.uid()));
create policy favorites_insert on public.favorites for insert to authenticated with check(customer_id=(select auth.uid()));
create policy favorites_delete on public.favorites for delete to authenticated using(customer_id=(select auth.uid()));
create policy reviews_read on public.reviews for select to authenticated using(true);
create policy payments_read on public.payments for select to authenticated using(exists(select 1 from public.orders o where o.id=order_id and o.customer_id=(select auth.uid())) or exists(select 1 from public.bookings b where b.id=booking_id and b.customer_id=(select auth.uid())));
create policy cars_read on public.car_listings for select to authenticated using(status='published' and exists(select 1 from public.businesses b where b.id=business_id and b.verification_status='approved' and b.is_published));
create policy rentals_read on public.rental_vehicles for select to authenticated using(status='published' and exists(select 1 from public.businesses b where b.id=business_id and b.verification_status='approved' and b.is_published));
create policy drivers_read on public.driver_offers for select to authenticated using(status='published' and exists(select 1 from public.businesses b where b.id=business_id and b.verification_status='approved' and b.is_published));
create policy inquiries_read on public.marketplace_inquiries for select to authenticated using(customer_id=(select auth.uid()));
create policy inquiries_insert on public.marketplace_inquiries for insert to authenticated with check(customer_id=(select auth.uid()) and kind='car' and exists(select 1 from public.car_listings l join public.businesses b on b.id=l.business_id where l.id=listing_id and l.status='published' and b.verification_status='approved' and b.is_published));
create policy reservations_read on public.rental_reservations for select to authenticated using(customer_id=(select auth.uid()));
create policy driver_requests_read on public.driver_requests for select to authenticated using(customer_id=(select auth.uid()));
create policy driver_requests_insert on public.driver_requests for insert to authenticated with check(customer_id=(select auth.uid()) and status='requested' and exists(select 1 from public.driver_offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='published' and b.verification_status='approved' and b.is_published));
-- No client INSERT/UPDATE policies for prices, orders, payments, reviews, booking statuses, or verification flags.
-- Service role / audited backend may maintain provider/admin data. Never place a secret key in the app.

-- Restrict mutable notification fields even though customers may acknowledge a notification.
revoke update on public.notifications from anon,authenticated;
grant update(read_at) on public.notifications to authenticated;
