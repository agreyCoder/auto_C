# Validation report — PDF UI update

- TypeScript strict check: passed.
- Expo ESLint: passed without warnings.
- Existing local PostgreSQL / PGlite workflow, RLS and exact-money tests: 13 passed.
- Final Metro export: Android, iOS and web passed. These are JavaScript/Hermes bundles, not signed APK/IPA files.
- Supabase migrations and `src/lib/` compared byte-for-byte with the supplied ZIP: unchanged.
- The UI requires no new SQL or changes to the shared database.

## UI checks

- 21 mobile screenshots covering all 18 PDF screen concepts and extra review/item/small-screen states: captured and reviewed.
- Browser smoke checks at 390×844 and a 320×700 profile: no uncaught runtime errors or horizontal overflow.
- Password visibility, availability RPC, notification toggle without navigation, charge quantity/total and valid completion-summary gating: passed with isolated API fixtures.

Mobile web screenshots use isolated, intercepted API responses, including test names and financial values. They are examples for visual review; no fixture data is embedded in the app or sent to live Supabase. See `docs/ui-preview/` and `docs/UI_DESIGN_UPDATE.md`.

## Remaining device / integration checks

Live Supabase Auth, Realtime delivery, private Storage, email recovery and multi-connection acceptance were not exercised against a live project during this UI update. Existing queries/RPCs and SQL contracts are preserved.

Physical Android/iOS GPS, camera, file picker, accessibility scaling, native safe areas and keyboard behavior still require device verification using `docs/DEVICE_CHECKLIST.md`.

The app retains external Google Maps navigation and the original payment/dispatch integrations. It does not add embedded map routing, Google OAuth, a signature backend, a payment gateway or OS push service. See `docs/UI_DESIGN_UPDATE.md` for the design adaptations.
