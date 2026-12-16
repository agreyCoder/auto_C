-- Customers can create notifications only for their own account (used for sign-in events).
create policy notifications_insert_self
  on public.notifications
  for insert
  to authenticated
  with check (recipient_id = (select auth.uid()));

grant insert (recipient_id, title, body) on public.notifications to authenticated;

create or replace function public.notify_customer_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text;
  v_body text;
begin
  if tg_table_name = 'orders' then
    if old.status is distinct from new.status then
      v_title := 'Order update';
      v_body := 'Your order status is now ' || replace(new.status, '_', ' ') || '.';
    elsif old.payment_status is distinct from new.payment_status then
      v_title := 'Payment update';
      v_body := 'Your payment status is now ' || replace(new.payment_status, '_', ' ') || '.';
    end if;
  elsif tg_table_name = 'bookings' then
    v_title := 'Booking update';
    v_body := 'Your booking status is now ' || replace(new.status, '_', ' ') || '.';
  elsif tg_table_name = 'quotations' then
    if new.status <> 'sent' then
      return new;
    end if;
    v_title := 'New quotation';
    v_body := 'A provider sent you a quotation. Review it in Quotes.';
  elsif tg_table_name = 'emergency_requests' then
    v_title := 'Roadside assistance update';
    v_body := 'Your assistance request is now ' || replace(new.status, '_', ' ') || '.';
  elsif tg_table_name = 'rental_reservations' then
    v_title := 'Rental request update';
    v_body := 'Your rental request is now ' || replace(new.status, '_', ' ') || '.';
  elsif tg_table_name = 'driver_requests' then
    v_title := 'Driver request update';
    v_body := 'Your driver request is now ' || replace(new.status, '_', ' ') || '.';
  end if;

  if v_title is not null then
    insert into public.notifications (recipient_id, title, body)
    values (new.customer_id, v_title, v_body);
  end if;

  return new;
end;
$$;

create trigger notify_order_status_change
  after update of status, payment_status on public.orders
  for each row
  when (old.status is distinct from new.status or old.payment_status is distinct from new.payment_status)
  execute function public.notify_customer_status_change();

create trigger notify_booking_status_change
  after update of status on public.bookings
  for each row
  when (old.status is distinct from new.status)
  execute function public.notify_customer_status_change();

create trigger notify_quotation_status_change
  after update of status on public.quotations
  for each row
  when (old.status is distinct from new.status and new.status = 'sent')
  execute function public.notify_customer_status_change();

create trigger notify_emergency_status_change
  after update of status on public.emergency_requests
  for each row
  when (old.status is distinct from new.status)
  execute function public.notify_customer_status_change();

create trigger notify_rental_status_change
  after update of status on public.rental_reservations
  for each row
  when (old.status is distinct from new.status)
  execute function public.notify_customer_status_change();

create trigger notify_driver_request_status_change
  after update of status on public.driver_requests
  for each row
  when (old.status is distinct from new.status)
  execute function public.notify_customer_status_change();

alter publication supabase_realtime add table public.notifications;
