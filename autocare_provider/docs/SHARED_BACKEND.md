# Shared backend contract

Use one existing Supabase project and one migration history across customer, provider, driver and future admin apps. New apps must reference these entities and RPCs rather than inventing parallel user/order/payment tables.

## Preflight

1. Back up the existing database and inspect migration history. Compare the baseline and field files against the installed versions.
2. Check existing data for duplicate `payments.booking_id` and `payments.order_id`. The provider migration adds partial unique indexes. Reconcile real duplicate transactions before deployment; do not delete payment evidence merely to satisfy an index.
3. Existing product prices must fit `0..100000000000` minor units. Resolve out-of-range rows before applying the new constraint.
4. Apply only missing migrations, in order, inside transactions. Keep one shared repository migration history. Do not execute the included development seed against production.
5. Confirm new public tables use RLS, function grants and storage policies. Keep service-role credentials server-side. The provider extension explicitly revokes direct writes to protected tables and uses authorized RPCs.
6. Add the provider recovery scheme to Auth redirects. Test each app with separate accounts on staging.

## Entity mapping

| Shared entity | Customer | Provider | Driver |
| --- | --- | --- | --- |
| `auth.users`, `profiles` | Account | Same account + memberships | Same account + worker verification |
| `businesses`, `business_capabilities` | Approved marketplace | Profile and approved capabilities | Approved worker affiliation |
| `services`, `bookings` | Request and confirm | Garage service lifecycle | Optional dispatched job source |
| `products`, `orders`, `order_items` | Atomic checkout | Catalog and own fulfillment | No stock mutation |
| `quotation_requests`, `quotations` | Request and accept | Prepare server-calculated offer | Separate extra-charge approval |
| `conversations`, `messages` | Own customer threads | Scoped business threads | Job threads via `job_id` |
| `payments` | Own payment state | Read derived earnings | Field settlement uses `field_job_id` |
| `business_earnings`, `business_payouts` | — | Verified business finance | Worker finance remains `worker_earnings`, `payouts` |

## Administrative RPCs

Provision the administrator outside the mobile app:

```sql
insert into public.platform_admins(user_id) values ('AUTH_USER_UUID') on conflict do nothing;
```

Use an authenticated administrator or trusted backend to call these exact functions:

- `provider_review(p_business,p_approve,p_reason,p_capabilities)` verifies documents and grants only requested capabilities.
- `provider_set_commission(p_business,p_bps)` updates future commission snapshots (1000 = 10%).
- `provider_record_payment(p_kind,p_target,p_status,p_reference)` records a reconciled booking/order payment. Only platform admin or a service-role backend; `verified` creates business earnings once. Booking must be customer-confirmed, order ready/completed. Field-linked booking settlement stays in the field workflow.
- `provider_create_payout(p_business,p_reference)` allocates unallocated verified earnings once.
- `provider_settle_payout(p_payout,p_reference,p_paid)` marks a reconciled external settlement paid/failed; it does not transfer money.

Use the original field RPCs for worker approval, affiliation and settlement. Future admin web clients should use these same contracts. Payment webhooks must verify the provider signature, compare transaction/currency/amount to the server invoice, and only then call the trusted payment RPC. Do not accept a mobile client's `verified` flag as payment evidence.

Refunds may apply only to verified, unallocated earnings. Payout-allocated refunds are blocked until an administrator implements/reconciles recovery; no automatic bank reversal is claimed. Failed payout allocations remain assigned to their payout so administrators can safely retry settlement. Delivery fees currently follow the original zero-fee checkout policy and are not credited as product revenue.

## Customer actions added

`customer_decide_reschedule(p_proposal,p_accept)` and `customer_confirm_booking(p_booking)` authorize the actual booking customer. Neither verifies payment. Install `integration/customer/ProviderBookingActions.tsx` through the included installer. Existing `decide_quotation` retains its signature and updates an eligible linked booking's agreed amount only after acceptance.

## Permissions and compatibility

Provider `owner` and `manager` receive operational rights after approval. Scoped `staff` permissions include view, bookings, services, products, inventory, orders, quotes, messages, staff, dispatch and finance. Only owners invite or remove people and change business details. The legacy field dispatch functions still require owner/manager, even if a staff permission includes dispatch. Available staff is a planning status, not GPS presence.

Pending businesses can read their registration and verification status but cannot publish or execute marketplace transactions. A user may see another business's published public catalog; they cannot edit its rows or see private documents, bookings, staff, inventory movements or finance. Multi-seller order headers remain customer-only; providers use `provider_order_list` plus their own `order_items` and fulfillment records.

Original field migrations and customer baseline are unchanged. The provider extension adjusts business-thread message policies while retaining job-thread policies. A supplied 11-test driver regression suite runs against the complete extended database.
