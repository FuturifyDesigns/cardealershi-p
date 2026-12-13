# Motorhouse dealership management system

Motorhouse is temporary branding. The React and GSAP showroom takes enquiries, test-drive requests, reservation requests, valuations and consignments. The staff portal and public catalogue are served by the same Node.js process and database. Changes to vehicle availability propagate to open showroom pages through Server-Sent Events, with a periodic refresh for reconnects.

## Local demo

Install Node.js 24 or later, then run:

    npm ci
    npm run build
    npm run demo

Open [the showroom](http://127.0.0.1:4173/) or [Sign in](http://127.0.0.1:4173/staff) from the site navigation. The demo uses its own local database and binds to localhost. Use fictional contacts only. It seeds three sample vehicles and four staff roles on first run.

| Role | Demo address | Demo password | Responsibility |
| --- | --- | --- | --- |
| Owner / Administrator | owner@motorhouse.demo | Motorhouse!Demo-Owner27 | Branding, full operations, showroom stock, and showroom submission review |
| Manager | manager@motorhouse.demo | Motorhouse!Demo-Manager27 | Showroom stock, showroom submissions, purchase orders, sales coordination, staff accounts |
| Accountant | accountant@motorhouse.demo | Motorhouse!Demo-Accounts27 | Payments, instalments, expenses and reports |
| Salesperson | sales@motorhouse.demo | Motorhouse!Demo-Sales27 | Assigned buyer leads, customers and deals |

There is no separate Sell Your Car page. Public visitors submit a car from Showroom → Submit a vehicle. Owner or Manager opens Showroom submissions, reviews the private photos, enters listing details, and chooses Approve & publish. The vehicle appears in the public showroom immediately over the live catalogue feed. Owner or Manager also have full showroom CRUD under Staff → Showroom (add, edit, hide/status changes, and delete when the vehicle is not reserved or sold). Photos must be uploaded as image files; image URLs/links are rejected. Live updates use server-sent events, with a slow fallback poll only if the live connection drops, to stay within free-plan bandwidth limits.

In Staff accounts, Managers create Accountant and Salesperson accounts, assign either role, and disable access. Owner and Manager credentials are provisioned by the deployment operator. New users can change their temporary passwords under Settings.

## Dealership workflow

1. Add a supplier, create an incoming vehicle and link it to a purchase order. Receiving the order copies its acquisition cost and supplier to the vehicle and makes incoming stock available.
2. Record transport, repairs and preparation as vehicle expenses. Operating expenses can be entered without a vehicle. Actual vehicle profit is the final sale price less purchase cost and the vehicle's recorded expenses.
3. Assign website requests to a salesperson. Open a lead to create or link a customer, schedule a follow-up and log contacts. Valuation and consignment photos stay within the staff portal. Visitors submit a car using Submit a vehicle on the public Showroom page. The Owner or Manager opens Showroom submissions, reviews the private submission, enters the listing details, and chooses Approve & publish. The approved vehicle appears in the public showroom automatically. They can also add vehicles directly from Staff → Showroom. Declining a request leaves it private.
4. Create a quote, record negotiation terms and reserve or finalise the deal. A confirmed reservation changes public availability immediately. A final sale removes the vehicle from public stock.
5. Record deposits and subsequent payments against the deal. Instalment schedule amounts represent the agreed total and payments are applied oldest-first. A deposit therefore reduces the earliest scheduled amount. To show the customer's deposit separately on a schedule, enter a first instalment in the amount of the deposit.
6. Download branded quotations, contracts, receipts, customer statements or purchase orders from their corresponding records. Review the agreed terms before printing a sales contract. Reports support date, vehicle, salesperson and supplier filters and Excel/PDF exports.

## Live hosting and handover

GitHub Pages is a static host. Run the app on a Node.js host with HTTPS and a persistent disk, or use the included Dockerfile. Run a single application instance when using SQLite. Store the configuration in the hosting provider's private environment variables. See .env.example. Create a separate live data volume. Supply OWNER_EMAIL, OWNER_PASSWORD, MANAGER_EMAIL and MANAGER_PASSWORD privately to provision the first Owner and Manager. Each password must have at least 16 characters. Use your real hostname for PUBLIC_ORIGIN and set TRUST_PROXY only to match the actual proxy layout. Keep the demo isolated from live contacts and never share its passwords as production credentials.

The app makes online database backups with photo files into BACKUP_DIR, keeping up to 14 dated snapshots. Put that directory on a separately backed-up volume. Restore during maintenance with the app stopped by copying the snapshot's dealership.sqlite and uploads folder into a fresh data directory. Point DATA_DIR at the restored directory, then restart and verify accounts, records and media.

A domain and provisioned mailboxes are required for branded mail. Configure MX, SPF, DKIM and DMARC using the selected provider's settings. Then set the SMTP environment variables for personalised outbound email and customer instalment reminders. Dashboard reminders work with the database alone. Email reminders attempt delivery when an unpaid instalment is within three days and the customer has an email address. Customer payment information stays in staff views and authorised PDF exports. Ownership handover includes the repo, server environment access, live database and media backup, domain/mail provider access, and production owner credentials delivered privately.

The GitHub Pages workflow publishes a static showroom preview from main using VITE_STATIC_PREVIEW=1 at https://futurifydesigns.github.io/cardealershi-p/ with clean paths (no hash URLs). Sign in is available in-site at /staff on the live Node.js app. The preview uses sample listings. Staff login and enquiry submissions require the hosted Node.js app. A temporary HTTPS demo can use separate sample data with DEMO_MODE=1 and a unique DEMO_ACCESS_SECRET. Set POLL_UPDATES=1 when the tunnel does not support server-sent events.

## Verification

Run npm run build, npm test and npm audit. The automated suite uses an isolated demo database and Chrome, with desktop and narrow mobile viewports. Set PLAYWRIGHT_CHANNEL if using another locally installed Chromium channel.

Sample photography from [Unsplash](https://unsplash.com/license). Showroom hero by [Russell Moore](https://unsplash.com/photos/white-suv-parked-on-a-dirt-road-with-mountains-behind-1Bq2ea1WOcM). The demo uses illustrative listings and prices.

### Photo credits

Editorial photography is available under the [Unsplash License](https://unsplash.com/license).

- [home-road](https://unsplash.com/photos/an-orange-sports-car-in-a-parking-garage-NDJ88O8pTH0)
- [home-night](https://unsplash.com/photos/a-car-driving-down-a-mountain-road-at-night-RrPLBnwFIgI)
- [showroom-floor](https://unsplash.com/photos/sleek-modern-sports-car-parked-in-a-dimly-lit-garage-pYjGj5XnNlI)
- [showroom-collection](https://unsplash.com/photos/cars-parked-in-a-dimly-lit-underground-garage-52NA85OFjfE)
- [about-workshop](https://unsplash.com/photos/mechanic-working-on-cars-in-a-dimly-lit-garage-WbKt-WmdMf8)
- [about-detail](https://unsplash.com/photos/car-with-open-hood-in-workshop-KZXWlMNuLXU)
- [sell-keys](https://unsplash.com/photos/a-car-parked-in-front-of-a-store-at-night-QTzD9hmImUA)
- [sell-interior](https://unsplash.com/photos/dark-car-interior-featuring-a-steering-wheel-and-dashboard-PNXgUjEH-wQ)
- [contact-arrival](https://unsplash.com/photos/a-dimly-lit-parking-garage-entrance-at-night-OjlAL4tM_Ns)
- [contact-city](https://unsplash.com/photos/vehicle-parked-beside-building-at-night-ktV5DaR6-X0)
- [staff-garage](https://unsplash.com/photos/the-interior-of-a-car-with-a-steering-wheel-and-dashboard-f-O4Fbr1RJM)
- [staff-drive](https://unsplash.com/photos/a-car-driving-down-a-road-at-night-NpAS_yELrfg)

Additional showroom images are illustrative. Wikimedia Commons credits for the resized previews follow.

- [McLaren 720S rear by LuvsMG481](https://commons.wikimedia.org/wiki/File:2020_McLaren_720S_rear.jpg), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- [Nissan Murano rear by Kevauto](https://commons.wikimedia.org/wiki/File:2025_Nissan_Murano_Platinum,_rear_4.13.25.jpg), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- [Porsche Panamera rear by Retired electrician](https://commons.wikimedia.org/wiki/File:Moscow,_Porsche_Panamera_turbo_black_rear_view,_Sept_2025_02.jpg), [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
