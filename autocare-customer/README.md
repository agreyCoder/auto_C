# AutoCare Tanzania customer app

React Native / Expo SDK 57, TypeScript, Expo Router and the **same shared Supabase project** as the customer/provider/technician/admin ecosystem. The orange PDF layouts and assets remain in `design/`; new forms and detail views use the same styling. The attached functionality document is included at `design/customer_app_requirements.txt`. Its Flutter wording is superseded by the requested React Native stack.

## Update your existing installation

1. Keep your current Supabase project, Auth users, provider migrations and local `.env`.
2. Apply **only** `sql/202610090002_customer_functionality.sql` once in the existing project's SQL editor. It is transactional and rerunnable. Read `DATABASE_CHANGES.md` first.
3. Replace the customer app source with this version. Run `npm ci`, then `npx expo start -c`.
4. Create a development build for Android/iOS after adding the photo and push native modules. Web preview supports the same forms; remote push is native-only.

**Do not reset the database, run the legacy fresh schema or blindly run `supabase db push`.** `supabase/migrations/` is historical customer source, not the consolidated shared installer. `tests/fixtures/shared-schema.sql` is an isolated test fixture, never an upgrade script. The update depends on the existing core, field, provider migrations through `202610040104`, and admin payment ingestion functions. It aborts if provider prerequisites are missing.

## Configuration and run

Node 22.13+:

```sh
npm ci
cp .env.example .env
# Enter your EXISTING Supabase URL and PUBLIC publishable key.
npm start
npm run web
```

Keep an existing `.env` instead of copying over it. No service-role key, gateway secret, SMTP password or push scheduler secret belongs in the mobile app. Authentication uses existing email/password and recovery flows; phone sign-in is not advertised without an SMS Auth integration. Supabase Auth redirect URL: `autocare://reset-password`.

Use your own EAS project ID/owner in `app.json` if you are building under a different Expo account. Configure restricted native map keys through `app.config.js`. See `PAYMENT_ADAPTER.md` and `PUSH_SETUP.md` for optional server deployments. Development payment mode is the default and creates no real charge or verified payment.

## Customer workflows

- Persistent per-account cart, active vehicle and language preference; profile editing, password recovery and sign-out.
- Vehicles with trim/fuel/mileage/VIN/notes and private photos; editable service records with parts/cost, maintenance dates/mileage, completion and deduplicated reminders; total recorded expenses across all pages.
- Approved provider discovery, server catalog search, manual city/pin or permission-based distance, map/list, opening hours, rating and indicative price. Opening hours do not promise a free appointment slot.
- Notes/photos with booking requests, server retry keys, status history, accept/decline a proposed reschedule, completion confirmation, quotations with line items and stale-price acceptance protection, completed-booking-only reviews.
- Roadside requests with optional photos, cancellation, assignment/contact details and actual worker location timestamps. Pending requests never claim dispatch or an invented ETA.
- Parts by name/brand/OEM/part number, verified saved-vehicle compatibility, seller information, photo inquiry, favorites, persistent cart, live price checks and the shared atomic stock reservation workflow. Delivery fees remain supplier-confirmed until fulfillment.
- Car inquiries, dated rental availability/request flow, and driver pickup/destination/time/trip type. Reservations remain requested until provider confirmation.
- Contextual conversations, unread markers, paginated messages/inbox, private attachments compatible with the provider app; existing in-app notifications plus reminders and quote-change alerts.
- English/Swahili navigation, screen headings and common controls. Provider-authored content and raw server error messages retain their original language.

Catalog pages contain up to 50 rows; load-more controls request additional pages. Distance/rating/price sorting applies to loaded results. Realtime refresh and manual retry are available. Failed reads can show a dated per-account offline cache; **writes require connectivity and a server response**. Local AsyncStorage is not encrypted; use normal device security for shared phones.

## Validation

```sh
npm run typecheck
npm run lint
npm test
```

Database tests run entirely inside PGlite with isolated Auth/Storage fixtures and customer A, customer B, related and unrelated providers. They do not contact Supabase. Edge tests execute the actual adapter handlers with mocked external transport. See `VALIDATION.md` for tested behavior and limits.

Provider/admin/technician applications keep their existing IDs, tables, RPC signatures and row policies. Existing provider message attachments are reused. New customer booking/roadside media can be read by the related provider/assigned worker through the new protected metadata/bucket; their existing UI needs an optional media viewer to display those new uploads.
