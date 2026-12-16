# AutoCare Tanzania — Provider

React Native + Expo Router + TypeScript + Supabase. Provider branding uses **#0003C7**, blue gradients, white cards, readable controls, and the supplied 18-page design as the visual reference. This is a source project; it is not a signed APK or IPA.

## Use the SAME Supabase project

Copy `.env.example` to `.env` and set **exactly the same `EXPO_PUBLIC_SUPABASE_URL` and publishable key used by the AutoCare customer and driver apps**. Do not create another Supabase project. No live project credentials were supplied, so the shared schema has been implemented and tested locally but has not been deployed to your account.

All apps use the same Auth users, profiles, businesses, services, products, bookings, quotations, orders, conversations and payments. A person can be a customer, business member and field worker using one account. Mobile devices keep their own sign-in sessions. Never put a service-role key into an `EXPO_PUBLIC_` variable.

## Run

```bash
npm ci
cp .env.example .env
# Edit .env with the existing project's values.
npx expo start
npm run check
```

Use Node 22.13+ or the version required by Expo SDK 57. Scan the Expo QR code using a compatible development client, or run `npm run web`. Configure Supabase Auth confirmation/recovery redirect allowlists with `autocareprovider://reset` and your actual web recovery URL. Password recovery handles implicit links, token hashes and authorization codes. Configure email delivery in Supabase.

For signed native builds, configure your own Expo/EAS project and application identifiers, then run:

```bash
npx eas-cli@latest build --platform android --profile preview
npx eas-cli@latest build --platform ios --profile production
```

## Database installation order

First inspect the existing migration history. Run each file once, in filename order, in a transaction through the Supabase SQL editor or your migration pipeline.

| Existing database | Files to apply |
| --- | --- |
| Previous customer + driver schema already installed | Only the five files in `supabase/migrations/` |
| Previous customer schema only | Five files in `supabase/field/`, then five in `supabase/migrations/` |
| Empty development database | Three in `supabase/baseline/`, then five in `supabase/field/`, then five in `supabase/migrations/` |

The baseline and field files are exact copies from the previous delivered apps. **Do not reapply them to an existing database.** See `docs/SHARED_BACKEND.md` for preflight, administrative RPCs and compatibility notes. Existing approved businesses stay approved. Owner businesses receive onboarding metadata during migration; existing payments do not acquire fabricated earnings.

## Implemented workflows

- Welcome, sign-up, sign-in, password recovery, persisted sessions and multiple-business selection.
- Multi-capability business registration; private identity/license/address uploads; submission, approval state and rejection reasons. Only an administrator approves capabilities.
- Editable business profile, contact details, hours, service area/radius and in-app notification preference.
- Dashboard, live transaction lists, pagination, search/filter controls, error states and refresh.
- Services: category, pricing, duration, area, active/disabled state.
- Garage bookings: accept/decline/cancel, customer-approved rescheduling, start, customer-confirmed completion, timeline, customer/vehicle details, staff assignment and linked messaging.
- Quotations: customer requests, multiple labor/parts/tax/fee lines, validity, optional booking link, server-calculated totals and explicit customer acceptance.
- Parts: draft/published products, price, brand/part/OEM metadata, condition, initial stock, stock ledger adjustments, low-stock indicators, image uploads and one vehicle compatibility range per mobile edit. Claims remain unverified until an administrator checks them.
- Shared customer orders: atomic stock reservations, per-business fulfillment, delivery details, processing/ready/completion, unpaid cancellation with exactly-once stock release. Providers see their own seller subtotal and items.
- Customer conversations, attachments, read receipts, notifications and Realtime updates.
- Staff invitations bound to email, expiry, permission scopes, availability, removal and booking assignments. The native Share sheet lets the owner deliver an invitation.
- Dealer/rental/driver listings; rental/driver request transitions; overlap protection for accepted rentals.
- Field dispatch: booking selection, approved available worker selection, expiring offers, shared driver assignments. The existing driver app performs the job lifecycle.
- Integer minor-unit prices; verified-payment earnings, commission snapshots, payout history and service/rating analytics.

## Customer app integration

The existing customer app already shares orders, messages and quotation decisions. Install the included small integration so customers can accept proposed booking times and confirm garage completion:

```bash
node integration/customer/apply.mjs /absolute/path/to/autocare_customer_rn
```

The script saves a backup and adds `ProviderBookingActions` to Activity. If the customer project was changed after delivery, install the component manually inside each booking card with `bookingId`, `status` and `onDone={list.reload}`. Driver-job completion continues to use the existing field customer workflow. This integration does not change any Supabase URL or key.

## Operational setup still required

An administrator must be provisioned in `platform_admins` using a trusted SQL/service process. Payment verification and payout settlement require a real reconciled external transaction; the mobile client cannot verify money. Push delivery, SMS/phone OTP, payment webhooks, bank settlement, subscriptions, map/geocoding and distance/ETA services need your selected external services and credentials. Subscription records are visible to backend administrators but there is no subscription checkout in this app. Notification preference is stored; provider notifications are currently in-app, without push delivery. Dealer inquiry records are available through the shared backend; the mobile listings screen currently manages listings and rental/driver requests.

Core authentication/status strings have English/Kiswahili support. Provider form copy is primarily English; full translation remains a release task. Date entry uses YYYY-MM-DD HH:mm in Tanzania time; an explicit ISO offset is also accepted. No offline transaction queue is enabled: protected changes require a successful server response. These limits are not presented as paid, verified or live external services.

## Validation

`npm run check` runs strict TypeScript, Expo ESLint and actual PostgreSQL workflow/RLS tests using PGlite. The tests apply the complete customer → driver → provider schema, including role changes and private storage policy checks. Supabase Auth/Storage APIs are mocked in that harness; real device, real storage-upload, live Realtime and gateway tests must be performed against your configured staging project. See `docs/VALIDATION.md`.

The supplied requirements and visual PDF are included in `design/`. SQL is an extension of the previous shared backend, not a standalone replacement.

## Development fixtures

Run `npm run seed` only on an empty disposable staging project after migrations. Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_PUBLISHABLE_KEY`, `SEED_PASSWORD` (12+ characters) and `ALLOW_DEVELOPMENT_SEED=yes` in the shell. The script creates explicitly artificial provider/admin/customer/staff accounts and fake documents; this is test data, not real approval evidence. Existing accounts with the fixture emails cause a safe error.
