# Supabase project

Project ref: `eejrzrqseiiyjackaktn`

Migrations are applied through the Supabase MCP / dashboard. Edge Functions:

- `public-request` — public consignment/valuation photo upload + lead insert (`verify_jwt: false`)
- `create-staff` — manager/owner staff provisioning (`verify_jwt: true`)
- `staff-office` — validated record saves, report PDF export, deal/order PDFs (`verify_jwt: true`)

RPCs: `dealership_report`, `remove_dealership_vehicle`, `remove_dealership_instalment`, `dealership_deal_summary`

Storage bucket: `vehicle-photos` (public read, staff write; public submissions via Edge Function).
