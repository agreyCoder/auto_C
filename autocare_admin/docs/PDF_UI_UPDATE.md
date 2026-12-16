# PDF UI and responsive update

The React administration project follows the supplied 12-page AutoCare PDF: orange accents, dark navigation, compact white cards, soft table headers, colored status badges and the same page hierarchy. PDF framing, page numbers and example records are not application UI.

## Screen mapping

| PDF                    | App                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------- |
| Admin Sign In          | `/sign-in`: centered brand, city backdrop, sign-in/recovery card                      |
| Overview               | `/overview`: four primary metrics, booking chart and recent activity                  |
| Provider Verification  | `/verification`: provider/worker selection, status filters and review table           |
| Verification Detail    | Review action: application summary, documents, business information and decisions     |
| Users & Roles          | `/users`: summaries, record filters, user details and administrator invitations       |
| Bookings               | `/bookings`: status cards, booking/order tables and right-side detail drawer          |
| Emergency Dispatch     | `/dispatch`: operations map and emergency queue, assignment/worker actions            |
| Marketplace Moderation | `/marketplace`: listings table and existing moderation review                         |
| Finance & Payouts      | `/finance`: four primary totals, transaction/payout tabs and additional ledger totals |
| Support & Disputes     | `/support`: ticket list beside conversation/evidence/internal-note panel              |
| Reports & Analytics    | `/reports`: summary cards, charts, category donut and performance tables              |
| Settings & Audit Logs  | `/settings`: configuration cards, commissions, access management and audit logs       |

The reference uses different menus on different pages; one consistent menu covers the existing modules. Production records, server-supported statuses and permissions are retained instead of copying fictional example amounts, user counts, verification marks or growth percentages. Report charts use the existing report aggregates; monthly revenue/booking series are not returned by the current RPC, so status/category aggregates remain accurately labeled. The dashboard does not invent document previews, live routing, ETA or new unsupported payment actions.

## Responsive behavior

Fluid desktop frame; sidebar becomes a keyboard-accessible drawer at 900px and below. Cards move to two columns on tablets and one/two columns on phones. Below 600px, tables become labeled record cards, forms stack, dialogs fit the viewport and booking details use the full screen. Ticket details stack under the queue on narrow screens. Tested widths: 320, 390, 768, 1024, 1440 and 1920px. These cover common phone, tablet and desktop layouts; physical-device testing is still recommended.

## Shared backend

No migrations, RLS policies, Edge Functions or database structures were changed for this UI update. Keep the same Supabase project and public key. Existing MFA, role permissions, secure actions and payment verification remain in place. Realtime channel names are unique per subscription to avoid React Strict Mode channel reuse.

Keep your existing local `.env`. The distributed `.env.example` and prebuilt `dist` use placeholders. Rebuild after configuring your actual existing public URL/key. Never use a service-role key in the browser.

The optional map remains controlled by `VITE_MAP_EMBED_URL`. Without it, the map panel clearly shows its configuration state alongside the usable request queue. Native browser UI and font rendering can vary slightly between devices.

## Validation

`npm run check`: TypeScript, ESLint and the 12 supplied database/security regression tests.

`scripts/verify-responsive.mjs`: isolated browser fixtures covering all ten admin routes, verification detail, booking drawer, support messages, mobile navigation and sign-in. It mocks the `admin-fixture.supabase.co` endpoint; do not run it against a build containing your live project URL. Build with test placeholders, then point `ADMIN_UI_BUILD` at that output. Test records are never included in the production app.
