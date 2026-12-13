# Supabase project

Project ref: `eejrzrqseiiyjackaktn`

Migrations are applied through the Supabase MCP / dashboard. Edge Functions:

- `public-request` — public consignment/valuation photo upload + lead insert (`verify_jwt: false`)
- `create-staff` — manager/owner staff provisioning (`verify_jwt: true`)

Storage bucket: `vehicle-photos` (public read, staff write; public submissions via Edge Function).
