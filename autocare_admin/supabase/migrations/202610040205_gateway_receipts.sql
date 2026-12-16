-- Called only by a signature-validating webhook using a secret service-role credential.
create or replace function public.admin_ingest_payment(p_kind text,p_target uuid,p_amount bigint,p_currency text,p_status text,p_reference text) returns void language plpgsql security definer set search_path=public as $$declare due bigint;old_receipt admin_payment_receipts;begin
 if auth.role()<>'service_role' then raise exception 'Trusted webhook required';end if;if p_currency<>'TZS' or p_status not in('verified','refunded') or length(p_reference)<3 then raise exception 'Invalid receipt';end if;
 if p_kind='booking' then select agreed_minor into due from bookings where id=p_target and status='completed' for update;
 elsif p_kind='order' then select total_minor into due from orders where id=p_target and status in('ready','completed') for update;
 elsif p_kind='job' then select base_minor+approved_extra_minor into due from job_assignments where id=p_target and status in('customer_confirmed','closed') for update;else raise exception 'Invalid transaction';end if;
 if due is null or due<>p_amount then raise exception 'Receipt amount does not match confirmed invoice';end if;
 select * into old_receipt from admin_payment_receipts where reference=p_reference;if old_receipt.reference is not null then if old_receipt.kind<>p_kind or old_receipt.target_id<>p_target or old_receipt.amount_minor<>p_amount or old_receipt.status<>p_status then raise exception 'Receipt replay mismatch';end if;return;end if;
 insert into admin_payment_receipts values(p_reference,p_kind,p_target,p_amount,p_currency,p_status,now());
 if p_kind='job' then perform record_job_payment(p_target,p_status,p_reference);else perform provider_record_payment(p_kind,p_target,p_status,p_reference);end if;
 insert into audit_events(action,entity_id,detail) values('gateway_payment_receipt',p_target,jsonb_build_object('reference',p_reference,'amount_minor',p_amount,'status',p_status));
end$$;
create or replace function public.admin_ingest_settlement(p_kind text,p_payout uuid,p_amount bigint,p_currency text,p_reference text) returns void language plpgsql security definer set search_path=public as $$declare due bigint;old_receipt admin_settlement_receipts;begin
 if auth.role()<>'service_role' then raise exception 'Trusted webhook required';end if;if p_currency<>'TZS' or length(p_reference)<3 or not exists(select 1 from admin_payout_approvals where kind=p_kind and payout_id=p_payout) then raise exception 'Approved payout and valid receipt required';end if;
 if p_kind='business' then select amount_minor into due from business_payouts where id=p_payout for update;elsif p_kind='worker' then select amount_minor into due from payouts where id=p_payout for update;else raise exception 'Invalid payout kind';end if;if due is null or due<>p_amount then raise exception 'Settlement amount mismatch';end if;
 select * into old_receipt from admin_settlement_receipts where reference=p_reference;if old_receipt.reference is not null then if old_receipt.kind<>p_kind or old_receipt.payout_id<>p_payout or old_receipt.amount_minor<>p_amount then raise exception 'Receipt replay mismatch';end if;return;end if;
 insert into admin_settlement_receipts values(p_reference,p_kind,p_payout,p_amount,p_currency,now());
 if p_kind='business' then perform provider_settle_payout(p_payout,p_reference,true);else perform mark_worker_payout(p_payout,true,p_reference);end if;
 insert into audit_events(action,entity_id,detail) values('gateway_payout_settlement',p_payout,jsonb_build_object('reference',p_reference,'amount_minor',p_amount));
end$$;
revoke all on function admin_ingest_payment(text,uuid,bigint,text,text,text),admin_ingest_settlement(text,uuid,bigint,text,text) from public,anon,authenticated;
grant execute on function admin_ingest_payment(text,uuid,bigint,text,text,text),admin_ingest_settlement(text,uuid,bigint,text,text) to service_role;
do $$declare t text;begin if exists(select 1 from pg_publication where pubname='supabase_realtime') then foreach t in array array['admin_role_assignments','verification_decisions','listing_moderation_events','support_tickets','support_ticket_messages','support_internal_notes','reconciliation_exceptions','audit_events'] loop if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then execute format('alter publication supabase_realtime add table public.%I',t);end if;end loop;end if;end$$;
