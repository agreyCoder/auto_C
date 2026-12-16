# Gateway contract

The included gateway-webhook is a normalized HMAC adapter, not a claim of native integration with a particular payment provider. Configure a trusted server adapter to verify the real provider's signature/event, then map it to this contract, or replace the verification block with the real provider's documented contract.

POST JSON to `/functions/v1/gateway-webhook`. `X-AutoCare-Timestamp` is UNIX seconds within five minutes; `X-AutoCare-Signature` is lowercase hex HMAC-SHA256 with server-only `GATEWAY_WEBHOOK_SECRET` over `timestamp + '.' + exactRawJSON`.

Fields: `event` (`payment_verified`, `payment_refunded`, `payout_settled`), `kind` (`booking`, `order`, `job` for payments; `business`, `worker` for payouts), `target_id` UUID, `amount_minor` integer, `currency` exactly `TZS`, `reference` unique gateway reference. Amounts are integer minor units: TZS 10,000 is 1,000,000 minor units.

Database RPCs accept only service-role delivery, compare exact invoiced/payout amounts and transaction states, and reject reference reuse with mismatched details. Same reference re-delivery is idempotent. Settlement requires prior admin payout approval. The UI never invents a successful receipt. Secure webhook secrets, rotate them using your operational policy, and verify real provider retries and refunds in staging. This adapter receives settlements; a separate trusted gateway integration must initiate transfers.
