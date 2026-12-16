# Functionality document coverage

| Requirement | Implementation / contract |
|---|---|
| Shared RN project, persistent sessions | Expo Router + existing Supabase Auth; per-account cart/active vehicle/language storage |
| Profile and reset | Existing profile ownership policy, limited name/phone updates, email recovery and deep link |
| Vehicle metadata/photos | Vehicle editor, validated owner RPC, private photo registration; archive retained |
| Service records/parts/expenses | Owner-only record editor; exact integer money; full aggregate expense RPC |
| Maintenance/reminders | Due date/mileage, complete/reopen; reminder deduplication + optional scheduler |
| Discovery/search/maps | Parameterized server catalog search; published/approved businesses; manual city/pin or permission-based distance; ratings, prices and opening hours from database |
| Booking lifecycle | Shared request/cancel/reschedule/completion RPCs, durable UUID retries, notes/photo attachments, status history and realtime refresh |
| Quotes | Request, line items/validity, fresh snapshot acceptance, stale quote rejection, update notifications |
| Emergency | Seven types; own vehicle, landmark/coordinates, notes/photo, retry keys, actual assignment and location timestamps, honest pending fallback |
| Parts compatibility | Saved-vehicle/VIN lookup uses `verified=true` records; unverified compatibility is labelled |
| Photo assistance | Actual seller inquiry with attachment; no artificial image recognition result |
| Cart/order | Persistent quantities; refresh current stock/price; server exact subtotal comparison; shared row-locked reservation; fulfillment and payment histories |
| Car sales | Published listing search, details, favorites, dealer conversation and inquiry |
| Rentals | City/date search, confirmed-overlap availability flag; validated request remains requested until provider confirmation |
| Drivers | Published company/offer discovery, pickup/destination/time, one-way/return/hourly trip requests |
| Messaging | Existing shared threads and provider attachment bucket; protected contextual links, idempotent sending, unread markers, inbox/message pagination |
| Notifications | Existing shared events plus due reminders and quote updates; opted-in token registration and private push dispatcher |
| Payment abstraction | Default harmless development intent; authenticated gateway initiation, signed callbacks, server-only receipt and existing admin earnings/refund paths |
| Row isolation | Every new exposed table has RLS; test customer A/B and unrelated providers; no client status/payment/role escalation |
| Runnable delivery | App/config/assets, one upgrade SQL, server adapter source, local seed fixture, repeatable database/adapter tests and deployment notes |

English/Swahili support translates navigation, headings, form labels and common controls; user/provider-written content is not translated. Some explanatory copy and server messages remain English. Date pickers use platform-native controls. Additional provider workflows (dispatch, accepted schedules, invoices, quote replies, fulfillment) still depend on real provider/admin actions; no demo approvals are inserted into a live project.

The private media permission is implemented for related businesses/assigned workers; their separate applications must add a viewer if they need to display customer booking/roadside photos. The existing shared message-photo viewer already uses the reused attachment contract.

Gateway initiation/webhook handlers are an adapter interface, not a provider-specific deployment. Real payments, push delivery and maps need account-specific configuration and staging/device checks. Rentals do not claim a reservation is confirmed until the existing provider workflow confirms it.
