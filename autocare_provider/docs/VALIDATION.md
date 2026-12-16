# Validation and release checks

Automated validation commands:

```bash
npm run check
npx expo install --check
npx expo export --platform all --output-dir dist
```

The backend tests use actual PostgreSQL functions and RLS in PGlite, with mock Auth identities and a mock storage catalog. Covered: business approval controls, private verification files, service ownership, booking transitions, pending reschedules, customer-only confirmation, quote totals and acceptance, exact stock reservation/retry, multi-seller order isolation, negative inventory protection, cancellation release, verified-payment finance, invitation email binding, staff revocation, messages/read receipts, unique payout allocation and accepted-rental overlap protection. Driver regression tests run against the same complete schema. These are not live Supabase/network or multi-device tests.

Before production, test on your staging Supabase project with two providers, a customer, a staff member and two drivers. Use two native devices to verify offer/booking races, offline recovery, auth recovery links, private document/image uploads, role revocation, Realtime reconnect, customer reschedule decisions and garage completion. Verify payment webhook signatures and amounts using gateway sandbox transactions. Confirm failed and paid payout retries with bank reconciliation. Inspect the UI on small phones, keyboard-open forms and screen readers. Native signed builds, real-device interactions and live web browser rendering were not verified in this environment.

Developer seed data is explicitly marked as artificial and creates no verified payments. Never present it as real identity evidence or revenue.

## Results from this implementation

- Strict TypeScript: passed.
- Expo ESLint: passed without warnings.
- 24 automated tests: passed (11 driver regressions, 9 provider workflow/security cases, 4 currency/date tests).
- Expo exports for Android, iOS and web: passed. These are bundles, not signed/installable binaries.
- Included customer integration: installed into a scratch copy of the previous customer source and TypeScript checked successfully.
- Online Expo dependency validation: proxy request timed out. Offline validation reported dependencies up to date; this has lower assurance than online validation.
- Live Supabase deployment, native device interactions, external gateways and full visual/browser QA: not performed.
