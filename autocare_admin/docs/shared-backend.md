# Shared backend and compatibility

Use the same project URL, Auth identities, profiles, businesses, bookings, orders, field assignments, payments and payout tables as all AutoCare mobile apps. Shared migrations are byte-for-byte reference copies of the earlier apps. Existing mobile clients keep their RPC signatures; admin migrations replace selected security-definer bodies to narrow privileges and block suspended actors.

The admin extends this database with role assignments, scoped permissions, invitations, settings, verification decisions, moderation history, support conversations, private notes/evidence, payout approvals, trusted receipts and reconciliation exceptions. AAL2 is required when `security.enforce_mfa` is enabled. Enabling it requires an already verified administrator to avoid locking out the first admin.

Participant support RPCs: `customer_support_ticket`, `support_reply` and `support_attach`. Inspect their SQL signatures before adding mobile UI. Internal notes have a separate table/policy and are never returned to participants. Evidence is private and authorized by registered ticket metadata. Private verification URLs expire after ninety seconds. Accounts are suspended rather than deleted, preserving transaction history.

Admin privileged actions use the manual-JWT-validating Edge Function, then user-scoped `admin_action`. Direct callers of the RPC still face the same per-action permission checks. Service-role keys are reserved for trusted gateway and Auth administration. No browser config may contain them. Admin audit rows cannot be changed through authenticated client writes.

Realtime invalidates cached data and own-role changes refresh access. Tab refocus also refreshes the admin session. Server permissions apply immediately even if the UI still shows previously cached content. On production deploy test password recovery, role revocation, MFA, signed evidence access, reconnects, webhook retries and mobile booking/dispatch/payment flows against a staging project.
