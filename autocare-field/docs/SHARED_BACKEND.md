# Shared AutoCare integration

All clients use the same Supabase project and existing `profiles` IDs. The field app is additive to the supplied customer schema; there is no duplicate customer authentication system.

## Customer client additions

Read `job_assignments` through RLS using `customer_id = auth.uid()`. RLS exposes only the customer's own jobs. Read related `job_status_events`, checklists, notes, photos, extra charge requests/items, messages and payment records. The worker's exact location is available only during an active assignment and only if updated in the last ten minutes.

- Approve/reject charges: `decide_job_charge({p_request, p_approve})`.
- Confirm finished work: `transition_field_job({p_job, p_status:'customer_confirmed'})`.
- Raise a post-completion dispute: `transition_field_job({p_job, p_status:'disputed', p_reason})`; at least five characters.
- Review a confirmed job: `review_field_job({p_job,p_rating,p_body})`.
- Cancel eligible requests: the existing `cancel_emergency` / `cancel_booking` calls now also cancel any linked field assignment.
- Read authorized `conversations` where `job_id` equals the assignment; send shared `messages` with the customer's own `sender_id`.

## Provider/admin calls

Provider owners/managers can create field jobs from their own bookings and dispatch workers who meet the approved eligibility checks. Emergency jobs require a platform administrator to create. Dispatch is explicit; going online does not create an offer automatically.

- `review_worker({p_worker,p_approve,p_reason,p_independent})`: platform admin only; validate private documents before approval.
- `link_worker_business({p_worker,p_business})`: platform admin only; requires existing approved business membership.
- `create_field_job({p_source,p_kind:'booking'|'emergency',p_city,p_role,p_fee,p_share_bps,p_business?})`: source request must exist, with fee in minor units and worker share in basis points. Confirm the proposed initial fee with the customer through your provider process before dispatch.
- `offer_field_job({p_job,p_worker,p_minutes:5})`: admin/authorized provider manager; worker must be online, approved, correctly skilled and in the service city.
- `transition_field_job({p_job,p_status:'cancelled'|'expired',p_reason})`: authorized manager/admin, within allowed states.
- `transition_field_job({p_job,p_status:'customer_confirmed',p_reason})`: admin exception only after work completion, with a reason of at least ten characters.
- `record_job_payment({p_job,p_status:'processing'|'verified'|'failed'|'refunded',p_reference})`: platform admin or trusted service-role backend. Verify the payment independently; do not forward an untrusted mobile result. `verified` requires customer confirmation and creates immutable earnings.
- `create_worker_payout({p_worker,p_reference})`: allocates unpaid verified earnings once.
- `mark_worker_payout({p_payout,p_paid,p_reference})`: admin; call after independently confirmed settlement.
- `purge_field_locations()`: trusted backend/admin; schedule every five minutes.

`field_summary({p_period:'today'|'week'|'month'})` always summarizes the authenticated worker; there is no caller-supplied worker ID. Gross price and net worker earnings are distinct. The week period is a rolling seven Tanzania calendar days.

## Tables and Realtime

Subscribers still require RLS authorization. Subscribe to `job_offers`, `job_assignments`, `job_status_events`, `extra_charge_requests`, `messages`, and `notifications`. Re-fetch authoritative rows on `SUBSCRIBED` and app foreground; do not treat a cached event as permission to perform a transition. New field SQL grants no direct client write privileges for protected tables.

Existing customer cancellation updates are synchronized with field assignments. A field job's arrival and confirmation update the original emergency status; booking start and confirmation update the original booking status and timeline. The richer lifecycle resides in `job_assignments`, because the existing customer status enums do not represent every field stage.

Both account types can participate in job-scoped messages. Private attachments use `job-attachments/<job_uuid>/<sender_uuid>/...`; documents use `worker-documents/<worker_uuid>/...`; photos use `job-photos/<job_uuid>/<worker_uuid>/...`. Use short-lived signed URLs, never public buckets.
