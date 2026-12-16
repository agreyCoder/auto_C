# Push and maintenance reminders

In-app notifications work with the shared database without push credentials. Customers can check their own due maintenance reminders from Settings. For scheduled checks and delivery, deploy `customer-push-dispatch` and configure a scheduler POST using `Authorization: Bearer <CUSTOMER_DISPATCH_SECRET>`.

Keep `CUSTOMER_DISPATCH_SECRET` in server secrets. The dispatcher rejects customer JWTs and public keys. It uses Supabase's server credential internally. Its own secret authorization replaces the platform JWT check; the function section in `supabase/config.toml` sets `verify_jwt=false`.

```sh
supabase functions deploy customer-push-dispatch --project-ref YOUR_EXISTING_PROJECT_REF
```

Schedule it, for example every five minutes, using your existing scheduler/Vault setup. No scheduler is silently installed in the shared database. Claiming the outbox uses row locks and leases to prevent concurrent workers from taking the same pending row. Expired claims retry after ten minutes; failures stop after five attempts. External push delivery is at-least-once: a crash after sending but before saving a result can cause a repeated push. Notification UUIDs are supplied for client deduplication. Expo ticket acceptance does not prove a notification reached a physical device.

Build Android/iOS with your EAS project and APNs/FCM credentials. Enable push explicitly from Settings; the app requests permission and registers an Expo token. Web does not offer remote push. Optional `EXPO_PUSH_ACCESS_TOKEN` is server-only. The dispatcher respects `push_enabled`; no provider/admin tokens are registered by this customer UI. In-app records stay available if push is disabled or fails.

Reminders are generated for an incomplete schedule due within seven days or a mileage threshold already reached, once per schedule/due-day. Editing the due day allows a new reminder. Photos use private buckets; push payloads contain only notification ID/title/body, never signed photo URLs. Logging out attempts to remove this device's registered token; offline logout may leave a remote token until disabled or cleared from the account. Do not use shared physical phones for sensitive notifications without disabling push first.
