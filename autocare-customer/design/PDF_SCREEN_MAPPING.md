# Customer PDF implementation

The 13 pages in AutoCare_Tanzania_Customer_App_Screen_Designs(2).pdf are mapped to working React Native screens.

| PDF page | Screen | Route / step |
| --- | --- | --- |
| 01 | Splash | `/`, first 2.8 seconds |
| 02 | Onboarding | `/`, first launch, four slides and Skip |
| 03 | Login | `/`, after onboarding; includes signup and password reset |
| 04 | Home | `/home` |
| 05 | My Vehicles | `/vehicles`; forms at `/vehicle-edit` |
| 06 | Find Services | `/services`, categories |
| 07 | Service Listings / Map | `/services`, selected category |
| 08 | Provider Details | `/services`, selected provider; also linked from Home |
| 09 | Book Service | `/services`, Book Service |
| 10 | Emergency Assistance | `/emergency` |
| 11 | Spare Parts | `/parts` |
| 12 | Parts Listing | `/parts`, category / See All |
| 13 | Cart / Checkout | `/cart` |

The implementation uses the PDF's orange/white palette, header hierarchy, automotive artwork, compact rounded cards, category grids, provider tabs, primary buttons and five-item bottom navigation. Native icons and text remain interactive and scale with the device. The frame is at most 480px wide on web; mobile uses the full screen with safe areas. Other existing customer routes use the same shared styling.

## Shared Supabase

Keep the existing `.env` from your customer project, pointing at the same Supabase project used by provider, worker and admin apps. The visual-only update originally needed no SQL. This functionality release requires the additive migration in `sql/202610090002_customer_functionality.sql`; follow the current README and DATABASE_CHANGES.md. Existing shared provider migrations supply optional `business_hours` and `product_images`; the customer UI uses them when available. Do not reinstall the database to apply this update.

The existing `request_booking`, `place_order`, `cancel_emergency` and `get_or_create_conversation` functions are retained. Vehicle forms, maintenance/history, notifications, profile, favorites, messaging, rentals, sales and driver requests remain connected to the original backend. Expenses reads existing vehicle service records. Cart quantity changes and order request keys are preserved.

The map displays actual published provider coordinates on OpenStreetMap tiles. Distance sorting requests location permission. Opening hours use Africa/Dar_es_Salaam time. Ratings come from actual reviews; mock ratings/distances/prices are not inserted into production. Product photos use signed URLs from the existing `provider-products` bucket where uploaded photos exist.

## Integration details and design limits

- PDF artwork is only about 200–288 pixels wide. Extracted photos are faithful to the supplied source but cannot recover detail missing from that source. Native text/icons are sharper than the raster reference.
- Real names, vehicles, prices, availability, reviews and service times vary with the database, unlike the static example data in the PDF. Provider reference photos are explicitly labelled and should be replaced with real provider imagery when a supported image URL is available. Product fallback photos are illustrative, not a compatibility guarantee.
- Google and Apple buttons start Supabase OAuth. Enable these providers and allow the app's `autocare://auth-callback` and web callback URLs in Supabase Auth; configure the providers' own credentials. Test native OAuth in a development/production build with a stable scheme. Email/password sign-in remains available.
- The login field uses email because the existing password login uses email authentication. Phone login is not silently added.
- VIN/Chassis searches match saved customer vehicles to existing catalogue compatibility records; they do not call an external VIN decoder.
- Photo search opens a supplier-contact explanation and links to Messages. Automatic image recognition is not configured in the shared backend.
- Checkout submits an order to the existing server workflow. Delivery charges and verified payments remain supplier-confirmed; the UI does not invent fees or claim a payment was captured.
- The original neon-orange splash video remains an asset; the displayed splash now follows the PDF's static artwork.

## Run

1. Keep your existing `.env` beside `package.json`, or copy `.env.example` and set your existing public Supabase configuration. No service-role key belongs in this app.
2. Run `npm ci`.
3. Run `npx expo start -c` and open the customer app.
4. For a native development build, retain the original Maps API configuration described in the README. Web maps use OpenStreetMap tiles.

See `VALIDATION.md` and `design/verification/` for the validation results and rendered screenshots.
