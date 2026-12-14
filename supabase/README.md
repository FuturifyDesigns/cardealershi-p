# Supabase project

Project ref: `eejrzrqseiiyjackaktn`

Apply the versioned SQL migrations to the project. Edge Functions:

- `public-request` receives validated enquiries and private seller photos (`verify_jwt: false`).
- `create-staff` forwards older staff clients to the Manager-only account workflow (`verify_jwt: true`).
- `staff-office` validates staff permissions, record saves, seller review, reminders, password changes and branded PDF/Word exports (`verify_jwt: true`).

RPCs: `dealership_report`, `remove_dealership_vehicle`, `remove_dealership_instalment`, `dealership_deal_summary`

Published listing images go to `vehicle-photos`. New seller submissions go to the private `seller-submissions` bucket. Owner and Manager can preview the submitted images and publish copies of approved ones.

The workspace sync migration publishes `dealership_revisions` through Supabase Realtime. The public site listens for catalogue changes, and active staff listen for workspace changes. Clients reload their existing permission-filtered data after a revision changes. A revision check also catches updates after reconnecting.
