# Validation — 2026-10-09

- TypeScript strict typecheck: passed.
- Expo ESLint: passed without errors or warnings.
- 57 isolated PostgreSQL checks: passed, including migration reapplication, preserved existing function definitions/policies/vehicle rows, customer A/B and provider isolation, stale quote rejection/acceptance, existing reschedule/completion workflow, private media/messages, duplicate-safe requests and checkout, live price/stock rejection, reminder deduplication, full expense aggregate, date-based rental availability, server-only payment verification/refund, reused invoice checkout and exclusive push claims.
- 12 adapter handler checks: passed for session checks, server-priced checkout, host allowlist, missing credentials, forged/stale/valid HMAC receipts and scheduler authorization. Transport is mocked; the real handlers execute.
- Expo Android, iOS and web exports: passed. These are bundle checks, not signed native-device installations.
- Browser checks use intercepted Supabase responses and a fixture session; they make no live writes. Tested PDF screen navigation, selected vehicle and service-record edit hydration, booking request payload, persistent cart after reload, two-item server checkout, order/emergency detail, roadside validation and request, English/Swahili switch, 390px and 320px layouts, initial splash/onboarding/login. Browser error count: zero.

## Reproduce

`npm ci`, `npm run typecheck`, `npm run lint`, `npm test`.

`EXPO_OFFLINE=1 npx expo export --platform all --output-dir dist-check` performs the bundle check. Set the existing public client config for normal development. Database tests are isolated PGlite; the fixture includes mocked Supabase Auth/Storage schemas and SQL privilege setup, with the pgcrypto extension skipped because PGlite already supplies the UUID function. It does not emulate the hosted API, bucket service, Auth delivery or Realtime transport.

The browser captures in `design/verification/functionality/` use test data only. Earlier PDF recreation captures remain in `design/verification/`; the PDF is included for visual review.

## Not executed here

No SQL or Edge Functions were deployed to the live shared Supabase project. No real charges, provider dispatches, messages or notifications were sent through live accounts. Gateway sandbox callbacks, APNs/FCM delivery, physical device photo permission/media uploads, native map keys and email delivery require your project's credentials and staging/device testing. Fixture preservation tests cover the shared schema available in this workspace; unseen live migrations must be reviewed before applying the update.
