# Payment adapter setup

Default `.env`: `EXPO_PUBLIC_PAYMENT_MODE=development`. It creates an owner-readable `created` intent and never records a verified payment or charges money. Eligible invoices: completed bookings with an agreed amount, and ready/completed unpaid parts orders. Client estimates never become invoice amounts.

For real payments, connect a Tanzania-compatible gateway to the included provider-neutral HTTPS adapter. No provider or credentials have been selected. This is an integration boundary, not a ready-made Stripe/mobile-money contract.

## Server secrets (Supabase Edge Functions only)

- `PAYMENT_GATEWAY_URL`: initiation endpoint implementing the contract below.
- `PAYMENT_GATEWAY_TOKEN`: server authorization token.
- `PAYMENT_CHECKOUT_HOSTS`: comma-separated exact checkout hostnames.
- `PAYMENT_WEBHOOK_SECRET`: long random HMAC secret agreed with your adapter.
- Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`; these are used on the server only.

Deploy `customer-payment` with JWT verification on. The handler also validates the caller using `auth.getUser()` and invokes the intent RPC using that customer's JWT. Deploy `customer-payment-webhook` with JWT verification off because the gateway uses its own signed webhook. `supabase/config.toml` configures these names; when using an existing Supabase workspace, merge only its function sections. Do not deploy unrelated existing functions or push historical SQL.

```sh
supabase functions deploy customer-payment --project-ref YOUR_EXISTING_PROJECT_REF
supabase functions deploy customer-payment-webhook --project-ref YOUR_EXISTING_PROJECT_REF
```

After server configuration and a gateway sandbox test, set the mobile public mode to `gateway` and rebuild. No private secrets go in the app.

## Initiation contract

The adapter POSTs JSON `{intent_id, amount_minor, currency:"TZS", callback_url}` with `Authorization: Bearer <gateway token>` and `Idempotency-Key: <intent UUID>`. Your gateway adapter must return `{reference, checkout_url}`. Only HTTPS checkout URLs on the configured host allowlist are accepted. Repeating the same idempotency key must return the same gateway transaction, not charge twice. Do not let checkout initiate a second transaction with an arbitrary amount.

A gateway callback can arrive before reference persistence; the webhook returns 409 until the reference/invoice is ready. Configure durable callback retries. A database lock protects receipt application; callbacks must be retried after transient failures. The customer can safely retry initiation after an unknown response using the retained key. A verified failure permits a new intent; a pending/verified invoice checkout is reused.

## Signed webhook contract

Raw JSON body: `{intent_id, amount_minor, currency:"TZS", reference, status}`. Status: `verified`, `failed` or `refunded`. Use integer minor units matching the saved server invoice.

Headers: `x-autocare-timestamp` (10-digit Unix seconds) and `x-autocare-signature` (lowercase hex HMAC-SHA256 of `<timestamp>.<exact raw body>`). Requests older/newer than five minutes fail. The receipt function matches intent mode, reference, amount/currency and invoice, then calls the existing admin ingestion function in one database transaction for verified/refunded receipts. Repeated callbacks are idempotent. Failed callbacks only update the intent; they do not fabricate a payment.

Refund initiation, commissions and payouts remain in the existing trusted admin/provider system. The customer app cannot request a direct verified/refunded status. Refund receipts use a distinct derived audit receipt reference, preserving the original shared replay rules. Verify your gateway's signature scheme and adapt this adapter before going live; native gateway payloads usually differ.
