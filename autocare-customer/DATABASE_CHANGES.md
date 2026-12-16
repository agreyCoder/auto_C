# Shared database changes

Apply `sql/202610090002_customer_functionality.sql` to the existing shared database. Keep a normal backup and test in staging before production. This deliverable does not execute SQL against your live project.

| Area | Additive change | Other applications |
|---|---|---|
| Vehicles | Nullable `trim`, `fuel_type`, `notes` columns | Existing insert/read contracts remain valid |
| Service records | `recorded_parts` JSON array, default `[]` | Existing rows keep their data |
| Maintenance | Nullable `due_mileage_km` | Existing date-based schedules still work |
| Driver trips | `trip_type`, default `one_way` | Existing callers retain the default |
| Customer settings/cache support | `ac_customer_settings`, request keys, read markers, conversation contexts | Separate namespace; no replacement of shared conversations or context links |
| Private media | `ac_customer_media`, private `ac-customer-media` bucket, narrowly scoped policies | Related providers can read booking media; assigned workers/dispatch providers can read relevant roadside media. Vehicle photos remain owner-only |
| Payments | Customer intents and service-only receipt adapter | Uses the existing `admin_ingest_payment`, inventory/earnings/audit workflows; no client payment privilege |
| Notifications | Reminder deduplication, push tokens/outbox, push claim function, quote-change notification trigger | Existing notifications stay intact. A new outbox row is added for each new notification; delivery targets opted-in customer tokens |
| API privileges | Explicit SELECT on existing customer-readable tables; UPDATE only profile name/phone, vehicle archive, notification read marker; INSERT/DELETE favorites | Existing RLS still determines accessible rows. Fixes the previously reported table permission errors; adds no status/payment/verification/role write access |
| Realtime | New customer tables and customer transaction subscriptions added to existing publication | No existing publication entries removed |

All newly exposed tables enable RLS. Retry-key, reminder-log and push-outbox tables are not client-readable. Payment intents are owner-readable and server-writable. New RPCs are named `ac_customer_*`; authentication, suspension, ownership and current invoice/state are validated where required. The receipt and push-claim functions are service-only. Catalog search explicitly limits discovery to published listings and approved businesses.

The update does **not** drop tables, truncate rows, rename IDs, alter Auth users/role assignments, replace existing booking/order/provider/field/admin functions or weaken existing row policies. It creates only its own policies/triggers. Rerunning replaces only these new namespaced objects. Tests compare every pre-existing public function definition and policy with the original shared fixture, and preserve the original vehicle rows.

## Existing shared contracts reused

`request_booking`, `place_order`, `customer_decide_reschedule`, `customer_confirm_booking`, `decide_quotation`, `submit_review`, `request_rental`, cancellation functions, shared conversation creation, `provider_add_attachment`, and `admin_ingest_payment` retain their original signatures. Checkout calls the shared stock reservation routine while holding sorted product locks. Quotation acceptance compares a fresh snapshot before invoking the existing approval function. A pending gateway intent is reused for the same invoice to reduce duplicate checkout initiation.

## Deployment order

1. Ensure the existing full shared installation is present (core + field + provider through `202610040104` + admin). The first migration guard is a minimum check; later SQL references also require the field/admin objects. Missing prerequisites roll back the transaction.
2. Execute this **one upgrade file** in the SQL editor. Do not use a reset/fresh-install script.
3. Ship the updated customer app with the same URL/public key. New features require the migration; deploy SQL before this app version.
4. Optionally deploy the payment/push functions. Existing apps need no API changes. To show new customer booking/emergency photos in their interfaces, add a viewer using `ac_customer_media` and signed URLs for `ac-customer-media`.

Final rental acceptance remains the provider's shared workflow. This update checks existing confirmed overlaps before a customer request and never auto-confirms; it does not redefine provider reservation rules. Gateway/push credentials, physical device behavior, the exact schema of your live project and any migrations not available in this workspace must be checked in staging. A fixture-based compatibility test cannot guarantee zero impact on an unseen deployment.
