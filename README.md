# Motorhouse dealership management system

Motorhouse is temporary branding. The React and GSAP showroom takes enquiries, test-drive requests, reservation requests, valuations and consignments. The staff portal and public catalogue are served by the same Node.js process and database. Changes to vehicle availability propagate to open showroom pages through Server-Sent Events, with a periodic refresh for reconnects.

## Local demo

Install Node.js 24 or later, then run:

    npm ci
    npm run build
    npm run demo

Open [the showroom](http://127.0.0.1:4173/) or [staff sign-in](http://127.0.0.1:4173/admin). The demo uses its own local database and binds to localhost. Use fictional contacts only. It seeds three sample vehicles and four staff roles on first run.

| Role | Demo address | Demo password |
| --- | --- | --- |
| Owner / Administrator | owner@motorhouse.demo | Motorhouse!Demo-Owner27 |
| Manager | manager@motorhouse.demo | Motorhouse!Demo-Manager27 |
| Accountant | accountant@motorhouse.demo | Motorhouse!Demo-Accounts27 |
| Salesperson | sales@motorhouse.demo | Motorhouse!Demo-Sales27 |

In Staff accounts, Managers create Accountant and Salesperson accounts, assign either role, and disable access. Owner and Manager credentials are provisioned by the deployment operator. New users can change their temporary passwords under Settings. The owner also controls branding. Salespeople see their assigned leads, customers and deals. Managers coordinate the showroom, purchase orders and sales. Accountants manage payment and instalment records, expenses and reports. The owner retains operational and reporting access.

## Dealership workflow

1. Add a supplier, create an incoming vehicle and link it to a purchase order. Receiving the order copies its acquisition cost and supplier to the vehicle and makes incoming stock available.
2. Record transport, repairs and preparation as vehicle expenses. Operating expenses can be entered without a vehicle. Actual vehicle profit is the final sale price less purchase cost and the vehicle's recorded expenses.
3. Assign website requests to a salesperson. Open a lead to create or link a customer, schedule a follow-up and log contacts. Valuation and consignment photos stay within the staff portal. Staff can approve a submission and create a separate listing after review.
4. Create a quote, record negotiation terms and reserve or finalise the deal. A confirmed reservation changes public availability immediately. A final sale removes the vehicle from public stock.
5. Record deposits and subsequent payments against the deal. Instalment schedule amounts represent the agreed total and payments are applied oldest-first. A deposit therefore reduces the earliest scheduled amount. To show the customer's deposit separately on a schedule, enter a first instalment in the amount of the deposit.
6. Download branded quotations, contracts, receipts, customer statements or purchase orders from their corresponding records. Review the agreed terms before printing a sales contract. Reports support date, vehicle, salesperson and supplier filters and Excel/PDF exports.

## Live hosting and handover

GitHub Pages is a static host. Run the app on a Node.js host with HTTPS and a persistent disk, or use the included Dockerfile. Run a single application instance when using SQLite. Store the configuration in the hosting provider's private environment variables. See .env.example. Create a separate live data volume. Supply OWNER_EMAIL, OWNER_PASSWORD, MANAGER_EMAIL and MANAGER_PASSWORD privately to provision the first Owner and Manager. Each password must have at least 16 characters. Use your real hostname for PUBLIC_ORIGIN and set TRUST_PROXY only to match the actual proxy layout. Keep the demo isolated from live contacts and never share its passwords as production credentials.

The app makes online database backups with photo files into BACKUP_DIR, keeping up to 14 dated snapshots. Put that directory on a separately backed-up volume. Restore during maintenance with the app stopped by copying the snapshot's dealership.sqlite and uploads folder into a fresh data directory. Point DATA_DIR at the restored directory, then restart and verify accounts, records and media.

A domain and provisioned mailboxes are required for branded mail. Configure MX, SPF, DKIM and DMARC using the selected provider's settings. Then set the SMTP environment variables for personalised outbound email and customer instalment reminders. Dashboard reminders work with the database alone. Email reminders attempt delivery when an unpaid instalment is within three days and the customer has an email address. Customer payment information stays in staff views and authorised PDF exports. Ownership handover includes the repo, server environment access, live database and media backup, domain/mail provider access, and production owner credentials delivered privately.

The GitHub Pages workflow publishes a static showroom preview from main using VITE_STATIC_PREVIEW=1. Its /admin address shows how to reach the hosted staff portal. The preview uses sample listings. Staff login and enquiry submissions require the hosted Node.js app. A temporary HTTPS demo can use separate sample data with DEMO_MODE=1 and a unique DEMO_ACCESS_SECRET. Set POLL_UPDATES=1 when the tunnel does not support server-sent events.

## Verification

Run npm run build, npm test and npm audit. The automated suite uses an isolated demo database and Chrome, with desktop and narrow mobile viewports. Set PLAYWRIGHT_CHANNEL if using another locally installed Chromium channel.

Sample photography from [Unsplash](https://unsplash.com/license). Showroom hero by [Russell Moore](https://unsplash.com/photos/white-suv-parked-on-a-dirt-road-with-mountains-behind-1Bq2ea1WOcM). The demo uses illustrative listings and prices.
