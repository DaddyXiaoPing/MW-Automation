# MW-Automation (Melamine World CRM + Site Visits)

MW-Automation is a Supabase-backed webapp that improves Melamine World’s day-to-day operations by providing:

- **Lead management (CRM)**: create leads, store coordinates, assign leads to clients/designers.
- **Site visit booking**: sales manager creates site visit requests; clients choose a proposed slot; manager confirms scheduling.
- **Upcoming**: agenda + map views, reminders, and completion notes.

## Current status (MVP)

- **Auth**: signup/login/logout + `/profile`
- **Roles**: `client` (default on signup) and `sales_manager`
- **Leads**
  - `/app/leads` list
  - `/app/sales/leads/new` create + assign
  - Coordinates accept **Decimal Degrees** or **DMS** (converted to Decimal Degrees on save)
- **Requests**
  - `/app/requests` list
  - `/app/sales/requests/new` create request + propose **time slots**
  - `/app/requests/[requestId]` client selects a proposed slot (DB enforces no overlap)
  - `/app/sales/requests/[requestId]` manager confirms to schedule

## Tech stack

- **Frontend**: Next.js (App Router)
- **Backend**: Supabase (Postgres, Auth, RLS, Edge Functions later)

### Canonical timezone (v1)
- **Business timezone**: **GMT+4 (Mauritius)**
- **Storage**: timestamps stored in **UTC** (`timestamptz`), converted at UI boundaries.

## Local development (Windows / PowerShell)

From the repo root:

```powershell
cd "C:\Users\Yash\.gemini\antigravity\scratch\MW-Automation\webapp"
npm.cmd install
npm.cmd run dev
```

Open `http://localhost:3000`.

### PowerShell execution policy note
If `npm` fails because scripts are disabled, use `npm.cmd` (as above).

## Environment variables

Create `webapp/.env.local` with:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Do **not** commit secrets. `.env*` files are ignored by `.gitignore`.

## Supabase schema (high level)

Key tables:
- `profiles` (role + email copy for UI)
- `leads`
- `site_visit_requests`
- `site_visit_request_slots` (proposed time windows)
- `site_visits` (tentative/scheduled; DB prevents overlaps per client)

## Progress tracking

Work is tracked in GitHub issues (see `GITHUB_ISSUES_GUIDE.md`) and summarized for AI handoff in `CONTEXT.json`.
