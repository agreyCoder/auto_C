# AutoCare Admin — responsive PDF design update

The UI has been updated from the supplied 12-page admin PDF while keeping the existing React + shared Supabase backend. See `docs/PDF_UI_UPDATE.md` for screen mapping, responsive behavior and validation.

**No new database SQL is required for this UI update.** Keep your existing Supabase project and `.env`. The included `dist` uses public configuration placeholders; rebuild with your existing `.env` before deploying. The original installation files below remain reference material and should not be rerun over your shared database for this update.

```sh
npm ci
# Retain your existing .env, or copy .env.example and enter the same public project URL/key
npm run dev
npm run build
```

---

# AutoCare Tanzania Admin

React + TypeScript + Vite admin application for the **existing shared Customer / Driver / Provider Supabase project**. Uses the supplied 12-page dashboard design, dark sidebar and orange accent. This source is implemented and locally validated; it has not been deployed to your Supabase account.

## Run

Use Node 24 LTS. Run `npm ci`, copy `.env.example` to `.env`, supply the SAME Supabase URL and public/publishable key used by the other AutoCare apps, then `npm run dev`. Never expose the service-role key through a VITE variable. `npm run build` creates `dist/`; host with a fallback to `index.html` for React Router deep links.

## Install on your existing shared backend

1. Confirm the Customer, Driver and Provider migrations already exist. `supabase/shared/` contains their twelve original migrations as a reference, **not migrations to rerun on an existing database**. If an earlier app schema is missing, apply only its missing migrations in timestamp order first. Back up the database before extending production.
2. Apply the six files in `supabase/migrations/` in filename order using the SQL editor or your existing Supabase migration pipeline. They extend the same tables and functions, rather than creating a separate customer database.
3. Link this folder with `supabase link --project-ref YOUR_EXISTING_PROJECT_REF`. Set `ADMIN_ALLOWED_ORIGINS` to comma-separated exact frontend origins (including local dev if needed), then deploy `admin-action` and `gateway-webhook`. For example: `supabase secrets set ADMIN_ALLOWED_ORIGINS="https://admin.example.com,http://localhost:5173" --project-ref YOUR_EXISTING_PROJECT_REF`. Use origins only (no path or trailing slash); spaces around comma-separated entries are ignored. A browser error saying it could not send a request to the Edge Function usually means the function is not deployed or the current frontend origin is missing from this allowlist. See `docs/gateway.md` for receipt integration. The platform-provided Supabase URL, anon key and service-role secrets stay in Edge Functions.
4. Create the first administrator through Supabase Auth, then run `scripts/bootstrap-admin.sql` with their actual UUID from a trusted SQL session. Existing platform administrators are migrated to Super Admin. Ordinary customers/providers/drivers cannot grant themselves admin access.
5. Configure Auth redirect allowlists for `/reset` and `/invite` on the frontend origin. The invite workflow creates a seven-day email-bound token; it does not send email or create an Auth identity. Create/invite that identity through trusted Supabase Auth administration and deliver the token through your approved channel.

For a **fresh development database only**, apply `supabase/shared/` in order, followed by the admin migrations. `scripts/seed-dev.mjs` creates three Auth fixtures and a pending provider. It requires explicit development confirmation and a server-only key. Never run it against production. The final migration grants `service_role` permission to insert the initial administrator into `platform_admins`; the combined fresh-install SQL must include the same grant.

## Included functionality

- Sign-in, recovery, administrator invitation acceptance and TOTP MFA setup/verification.
- Live overview and reports, dates, pagination, search, scope-aware navigation and CSV summary exports.
- Provider and worker review with private signed documents, history and decision notifications.
- User suspension, admin roles, email-bound invitation tokens and immutable operation audits.
- Booking/order detail and reasoned eligible booking overrides.
- Emergency job creation, eligible worker selection, exclusive offers and pre-work reassignment.
- Product/service/vehicle marketplace moderation with published seller capability checks.
- Verified payment ledgers, payout creation/approval, reconciliation exceptions and trusted settlement receipts.
- Support queues, public replies, private internal notes, evidence and resolution history.
- Settings, future commission rates, categories and notification template storage.

Six admin role templates are stored in the database. Every privileged mutation passes through the authenticated `admin-action` Edge Function and caller-scoped database RPC. RLS, scoped RPC permissions, suspension checks and optional MFA remain the final security boundary. No sensitive operation uses a browser service key. Existing broad mobile admin functions are narrowed to the relevant admin permission.

## Integrations and limits

Payment and payout gateways are adapters requiring your actual provider credentials and signature contract. No payout is marked paid by a browser button; a trusted receipt is required. Payout creation/approval does not initiate a bank transfer. Support adjustments record approval/history; actual refunds require a gateway receipt. An optional `VITE_MAP_EMBED_URL` displays your configured map; without it, dispatch works from recorded locations with no fabricated route or ETA. Legacy notification messages remain supported; stored templates are available for a future delivery adapter. Analytics report recorded data, not modeled results. Customer/driver/provider support interfaces can use the new participant RPCs documented in `docs/shared-backend.md`.

## Validation

`npm run check` runs strict TypeScript, ESLint and eleven PostgreSQL/PGlite integration tests. They apply all shared and admin migrations and test role boundaries, verification, dispatch exclusivity, private support notes, money receipts/idempotency, suspension, MFA and invitation binding. `npm run build` compiles the production frontend. PGlite supplies mocked Auth/Storage schemas: real Supabase Auth, Storage URLs, Realtime, email and deployed Edge Functions still require a staging smoke test. Browser screenshot automation was unavailable in this execution environment; no visual browser verification is claimed.

See `design/` for the supplied PDF and requirements. See `docs/` for backend integration and gateway contracts.
