# Field functionality update

The existing React Native PDF design remains in place. This update changes behavior and data access, without changing shared customer/provider/admin source or applying changes to a live database.

## What works

Existing email accounts, reset, persistent sessions, registration, private documents, approval, provider staff links, availability, atomic offers, job transitions, checklists, evidence, approval of extra charges, completion/customer confirmation, trusted payments, exact currency arithmetic, earnings, payouts, history, unread messages, notifications and saved settings are retained.

This update adds fresh Realtime channels for every subscription, authorized reconnect/foreground refresh, scope isolation when switching accounts, stable pagination, retry-safe offline work notes, atomic retry-safe chat and private attachments for all loaded messages, refund-filtered earnings, PKCE recovery, approved role configuration, and timestamped manual/GPS arrival evidence. Late location watchers are removed after backgrounding or leaving the job.

## Shared database changes — apply last

Run `AutoCare_Field_Functionality_Upgrade.sql` once as the SQL editor owner in the SAME project used by all apps. It can be rerun safely. It adds:

- `field_role_catalog`: authenticated read, administrator settings RPC for writes. Driver, Mechanic and Tow Operator remain the defaults. Custom roles use the existing registration controls.
- `job_arrival_evidence`: authorized participant reads; recorded atomically on arrival. Manual arrival stays unverified until customer/provider confirmation.
- `set_field_role`, `verify_field_arrival`, `send_field_message`, `field_message_attachments`, `field_earnings_page`, `expire_field_offers`.
- Catalog foreign keys replacing only fixed role checks; document/eligibility validation added to installed worker RPCs, preserving their shared admin and suspension guards.
- Missing field tables added to the existing Realtime publication. Existing policies remain in effect.

No existing table/data is dropped. No payment gateway, admin MFA or suspension controls are replaced. Ordinary customer/provider conversations remain untouched. SQL examples:

```sql
-- Administrator with settings permission:
select public.set_field_role('Electrician',array['identity','qualification'],false,true);
-- Customer or authorized provider, after actual verification:
select public.verify_field_arrival('JOB_UUID','Arrival confirmed with customer');
```

Customer/provider apps can call `verify_field_arrival`; their screens are outside this package. Enabling a custom role does not add dispatch controls to their existing interfaces automatically.

## Scheduled maintenance

A trusted backend must invoke `expire_field_offers()` every minute and existing `purge_field_locations()` every five minutes. Do this through service-role server execution, or schedule owner SQL with the service-role JWT claim explicitly set. Do not put that key in a mobile app. Offer acceptance already validates deadlines even before scheduled cleanup runs.

## Configuration and limits

Use the existing Supabase public URL/key. Configure email redirect URLs and private storage from the existing installation. External Google Maps is the default; the optional HTTPS navigation URL template allows another external provider. No embedded route or live ETA is fabricated. Tracking is foreground-only. Existing English/Swahili settings and translations remain; some PDF-specific labels retain their original English copy.

Payment verification and push delivery require your trusted backend/provider configuration. There are no gateway secrets in this package. Development fixtures must use a disposable project. Native device permissions, Auth email delivery, actual Realtime transport, map handoff and live gateways require integration testing on your project/device; local SQL tests do not establish those services work in production.

## Validation

`npm run check` runs TypeScript, lint and backend tests. The shared regression fixture installs the combined customer/provider/field/admin schema and applies this migration twice, testing scoped admin permissions, exact gateway receipts, MFA, suspension and shared dispatch. Field tests cover job access, transitions, evidence verification, idempotent messages/notes, documents, payouts, location privacy and role management. Offline outbox tests check failed retries, independent jobs, account isolation and concurrent acknowledgements.

`tests/fixtures/shared_install.sql` is a LOCAL TEST FIXTURE. Do not run it over an existing database.
