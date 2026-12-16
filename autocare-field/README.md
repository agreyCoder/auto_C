# AutoCare Field — React Native + Supabase

A driver, mechanic and towing worker app for AutoCare Tanzania. This implementation uses **React Native, Expo SDK 57, TypeScript and Expo Router** in place of the Flutter stack in the supplied text document. Supabase provides authentication, PostgreSQL, private storage and Realtime. The original 18-page PDF and requirements are included in `design/`.

The interface uses `#7f1d1d`, subtle burgundy gradients, warm white cards, large controls, and English/Swahili localization. Screens cover onboarding, sign-in/reset, registration, verification, approval, availability, incoming offers, job execution, charges, completion, payment status, history, earnings, messages and settings. The job route renders a separate layout for each server stage; completion has a review step and payment has its own view. See `docs/UI_DESIGN_UPDATE.md` for the 18-page PDF mapping and this update’s scope.

## Start the app

Use Node **24 LTS** (or Node 22.18+) and npm.

```sh
npm ci
cp .env.example .env
# Copy the SAME existing Supabase URL and public publishable key from your current app
npm start
```

On Windows, copy `.env.example` to `.env` in your editor or use `Copy-Item .env.example .env` in PowerShell. Run `npm run android`, `npm run ios`, or `npm run web`. Expo Go must support SDK 57; use an EAS development build when needed. The app requires real Supabase configuration to authenticate; it does not fabricate jobs or payments when configuration is missing.

Never put a service-role key in `.env` or a variable beginning with `EXPO_PUBLIC_`. The service-role key used by the optional seed script stays in a separate shell environment.

## Set up Supabase

**For this functionality update, keep the same shared Supabase project and existing `.env`. Apply ONLY `supabase/migrations/202610100001_field_functionality.sql` after your current combined AutoCare database installation.** A standalone copy is included as `AutoCare_Field_Functionality_Upgrade.sql`. Do not reset the database or rerun the original schema.

The upgrade is transactional and repeatable. It adds a configurable approved-role catalog and structured arrival evidence, plus protected RPCs for message retries/attachments, verified earnings and expired offers. Existing customer/provider/admin data and public RPC signatures remain in place. Its regression suite installs the supplied combined database and applies the upgrade twice. If an installed function differs from the supported contract, the migration aborts instead of replacing it silently.

For a completely new installation, use the combined AutoCare database package, then apply this upgrade last. `supabase/shared/` and earlier field migrations remain historical reference files.

The field extension adds worker records, offers, assignments, checklists, work notes, photo metadata, charges, short-lived location, earnings, payouts, audit events, preferences and reviews. It extends shared `conversations` with `job_id` and shared `payments` with `field_job_id`; it preserves customer booking/emergency cancellation RPC names and synchronizes their field assignments. Existing customer/provider apps need the integration calls in `docs/SHARED_BACKEND.md` to expose extra-charge approval and completion confirmation. Their UI source is not changed by this package.

After creating an admin account through Supabase Auth, bootstrap that account once using an owner SQL session:

```sql
insert into public.platform_admins(user_id) values ('YOUR_EXISTING_AUTH_USER_UUID');
```

Clients cannot write this table. Admin approval is performed through `review_worker`. Provider staff links require an existing `business_members` record and approval through `link_worker_business`.

### Email authentication and recovery

Enable email/password Auth, configure confirmation emails, and allow `autocarefield://reset` in Auth redirect URLs. The mobile recovery handler accepts Supabase implicit access/refresh tokens and recovery `token_hash` links. In the recovery email template, the token-hash form can be `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=recovery`. Use a custom development/production build for the stable app scheme; Expo Go uses its own scheme and requires a matching redirect URL. For web, set `EXPO_PUBLIC_AUTH_REDIRECT_URL` to your hosted `/reset` page. PKCE code exchange, implicit tokens and recovery token hashes are supported.

### Storage and permissions

Migrations create private `worker-documents`, `job-photos`, and `job-attachments` buckets, limited to 10 MB and PNG/JPEG/PDF as applicable. Identity files are visible only to their owner and administrators. Job files require authorized participation. Signed links expire after 60 seconds.

The app requests foreground location only when starting navigation, sharing location or recording arrival. Sharing stops when leaving the job screen or when the app enters the background; no background tracking is implemented. The database keeps one current location per job, filters it after ten minutes, and removes it on completion/cancellation. Schedule `purge_field_locations()` every five minutes through a trusted backend. Manual arrival requires a reason if GPS is unavailable. External Google Maps navigation works without map credentials; no embedded route or live ETA is claimed.

## Development fixtures

Use a **disposable Supabase project**. After migrations:

```sh
# Set these in a private shell, not the app .env:
# SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SEED_PASSWORD (12+ chars)
# ALLOW_DEVELOPMENT_SEED=yes
node scripts/seed.mjs
```

The script creates one admin, one customer and two approved mechanics, private files explicitly labeled as development fixtures, a vehicle, an emergency request, and competing offers. It prints account emails, IDs, the job and offer IDs. All accounts use the password you supply. The script does not verify payments. It intentionally refuses to overwrite existing fixture accounts; rerun against a fresh development project or delete the fixtures yourself.

An optional real-network race check is included:

```sh
# Set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SEED_PASSWORD,
# OFFER_A and OFFER_B to two unaccepted, unexpired offers for the same job.
node scripts/live-race.mjs
```

## Job workflow

1. Register, upload the role-specific documents, and submit for administrator review.
2. An approved worker goes online. An administrator or authorized provider dispatches an eligible offer through the server RPCs.
3. Acceptance locks the job and worker, validates role/area/approval/membership/availability/deadline, and expires competing offers. A unique index prevents simultaneous active assignments to one worker.
4. The worker travels, records arrival, starts work, completes the checklist, saves notes and uploads photos.
5. Extra charges are proposed without changing the agreed total. Only the customer can approve or reject them; approved item totals are calculated by PostgreSQL and the item history remains immutable.
6. Work completion requires a finished checklist and summary. It does not verify payment. The customer confirms work, or an administrator records a documented confirmation exception.
7. Only a trusted verified gateway handler or administrator can update payment status. Verification closes the job and calculates the worker share in integer minor units, rounded down. Payouts allocate each earning once and require separate settlement confirmation.

Notes are saved locally as drafts and queued with stable UUIDs. Retrying a saved note is idempotent. The queue retries on foreground/realtime reconnection and can be retried manually. Other job transitions always require a server response; they are not silently replayed offline. Photos and attachments require connectivity.

Earnings summaries use server-side aggregates and Tanzania time boundaries, so totals do not depend on pagination. Searches filter the currently loaded history; load more pages to search older records. Messages, history, notes and event lists are paginated.

## Payments, notifications and dispatch boundaries

The app labels its payment section as **development mode**. There is no payment gateway, payout bank/mobile-money connector, automatic dispatch optimizer, or OS push delivery in this package. Backend RPCs support authenticated dispatch and audited manual administrator settlement; a real gateway integration must verify its webhook before calling `record_job_payment`. Worker clients cannot claim payment success.

Notifications are persisted in the shared table and updated in-app through Realtime. Workers can disable notification generation in settings. Add a server push adapter and native push-token registration to deliver background OS notifications. Support opens the configured support email.

Refunds preserve the original immutable earning record and exclude refunded jobs from verified summary totals and new payout allocations. Refunds affecting an already paid or allocated payout require administrator reconciliation; this app does not automate clawbacks or tax accounting.

## Checks and builds

```sh
npm run check
npx expo export --platform android
npx expo export --platform ios
npx expo export --platform web
```

`npm test` runs PostgreSQL migrations and PL/pgSQL RPCs in PGlite with Supabase Auth/Storage API schemas mocked, plus exact money tests. There are 13 checks in the included suite. It checks approval restrictions, RLS across workers and businesses, offer exclusivity, allowed transitions, customer charge decisions, note idempotency, location visibility, payment authority, payouts and summaries. This is real local SQL execution, not a substitute for live Supabase, concurrent multi-connection or device testing. The optional network race script and manual device checklist cover those remaining checks.

For EAS builds, use `npx eas-cli@latest build --profile preview`. Configure the application identifiers for your organization. Install `expo-dev-client` with `npx expo install expo-dev-client` before a development build. No Android/iOS native binaries or production credentials are included.

## Project layout

- `src/app/`: Expo Router routes and tabs.
- `src/features/auth/`, `worker/`, `jobs/`: functional screens.
- `src/lib/`: typed contracts, Supabase repository helpers, session, query hooks, money and draft synchronization.
- `src/components/`: shared accessible controls and visual theme.
- `src/locales/`: English and Swahili interface labels; server validation messages remain English.
- `supabase/`: compatible shared baseline and additive field migrations.
- `tests/`: local PostgreSQL security/workflow and money checks.
- `scripts/`: disposable development seed and optional live acceptance race.
- `docs/`: shared integration contract, state transitions and device checks.

## Functionality update

See `docs/FUNCTIONALITY_UPDATE.md` for the database additions, scheduling, integration calls, requirements mapping and validation limits. UI components, PDF layouts, colors and assets are preserved.
