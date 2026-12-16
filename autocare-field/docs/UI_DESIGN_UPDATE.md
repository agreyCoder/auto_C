# Driver / technician PDF UI update

Reference: AutoCare_Tanzania_Driver_Technician_App_Designs(2).pdf, 18 pages.

## Screen mapping

| PDF | App screen / state | UI changes |
| --- | --- | --- |
| 1 Splash | `/`, startup | Brand, rescue scene extracted from the supplied PDF, tagline |
| 2 Onboarding | `/`, first visit | Burgundy heading, three blush feature cards, Get Started |
| 3 Sign in | `/auth` | Centered brand, white form, burgundy action and text links |
| 4 Registration | `/register` | Three selectable role tiles, compact form |
| 5 Documents | `/documents` | Document icon cards, upload and private document links |
| 6 Approval | `/approval` | Review illustration, numbered verification stages |
| 7 Home | `/home` | Compact brand, greeting, availability switch, stats, incoming request cards |
| 8 Incoming job | `/offer/[id]` | Real expiry countdown, vehicle/location rows, accept / decline |
| 9 Job details | `/job/[id]`, accepted | Customer, vehicle, location, agreed total, instructions, navigation |
| 10 Navigation | `/job/[id]`, en_route | Destination panel, external maps action, arrival action |
| 11 Check-in | `/job/[id]`, arrived | Green arrival banner, photo evidence, Start Job |
| 12 Active job | `/job/[id]`, in_progress | Elapsed timer, real checklist, notes, photos, extra charges |
| 13 Charges | `/charges/[id]` | Burgundy header, item rows, quantity controls, totals, approval action |
| 14 Completion | Review Job Completion / work_completed | Paired evidence, checklist, summary and customer confirmation state |
| 15 Payment | Payment Status action / completion tab | Agreed total, real payment state and earnings |
| 16 History | `/history` | Burgundy header, segmented filters, compact job rows |
| 17 Earnings | `/earnings` | Segments, blue total card, seven-day bars, stats and payout rows |
| 18 Profile | `/profile` | Initials avatar, verification, grouped settings and sign-out |

Messaging, notifications, recovery and signup use the same shared controls.

## Backend and installation

Reuse the current `.env` from your existing field app. The Supabase URL and public key must point to the SAME shared customer/provider/admin project. Never use a service-role key in the mobile app. No SQL needs to be run for this update. Original SQL migrations, Supabase calls, tables, storage buckets and authentication configuration are preserved.

Run `npm ci`, then `npm start` (or `npm run web`). Restart Expo after replacing source or environment configuration. If Metro retains old assets, run `npm start -- --clear`.

## Design adaptations

The PDF contains static examples. Names, counts, fees, expiry times, approval, payment and photos now come from existing data. No sample money, rating, payout target, customer signature or fake ETA is stored or presented as a real record.

The generic brand mark and home illustration use native icons; profile uses account initials. The scenic splash artwork comes from the PDF. Phone frames, notches and example system times are omitted because the device provides them.

The existing email/password authentication is retained. Google OAuth is not added solely to reproduce a button in the PDF. Navigation still opens Google Maps with the real job destination; an embedded route / live ETA is not provided by the existing integration. Customer confirmation uses the original audited backend flow, rather than an unpersisted drawn signature. Materials and labour share the original charge-item contract. The seven-day earnings bars summarize loaded records; authoritative totals still use the existing server aggregate.

## Verification

See `VALIDATION.md` for checks and device limitations.
