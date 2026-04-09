# Site Visit Booking System — Backend + Dashboard Implementation Plan

## Objective
Design and implement a **full Supabase-backed site visit booking system** (backend + web dashboard) that:

- Speeds up booking (request → client sets time → manager confirms → scheduled visit).
- Centralizes lead + site visit data (CRM-like).
- Visualizes visits on a **Google Map view** (pins from saved lat/lng) and an **Agenda calendar**, both filterable by date range.
- Sends **push notifications** (primary channel) for request updates + reminders.

**Constraints / decisions already made**
- **Database + backend**: Supabase (Postgres, Auth, Storage, Edge Functions).
- **Users/roles (v1)**: Sales manager + client/kitchen designer.
- **Time selection rule**: Sales manager proposes **one or more dates**; client can pick **any time on one of those dates** as long as it doesn’t conflict with existing visits; the app **auto-blocks** already taken slots visually.
- **Location**: Sales manager already has **lat/lng** (from WhatsApp pin); we store **coordinates directly**.
- **Calendar**: **In-app agenda only** (no Google Calendar sync in v1).
- **“Completed” flow**: client must add **mandatory notes**.
- **Onboarding**: client **self-signs up** and is tagged as a client automatically.
- **Maps**: **Custom Google Maps JavaScript API** in the app (recommended).

---

## Product scope (what we will ship first)

### Core booking workflow (happy path)
1. **Sales manager creates site-visit request** for a lead, including:
   - Lead info (name/phone/project)
   - Location lat/lng
   - One or more **proposed dates** (no time yet)
2. **Client receives push notification** for a new request.
3. Client opens the request and:
   - Views lead + proposed dates + location preview
   - Sees a **time-picker** for a chosen date with **blocked times** (existing visits)
   - Selects a time and submits
4. Sales manager receives push notification: “time selected”.
5. Sales manager **confirms** (or requests changes) → when confirmed:
   - A **site visit appointment** is created (scheduled, not just requested).
6. Appointment shows up in:
   - **Agenda (calendar list)** filtered by Today/Tomorrow/Week/custom
   - **Map view** as a pin (filterable by the same date range)
7. Reminder pushes to client: **24h**, **3h**, **1h** before start.
8. After the visit, client taps **“Mark completed”** and must enter **notes**.

### Non-goals for v1 (explicitly out)
- Two-way external calendar sync (Google/Apple)
- Media uploads for site visits/leads (planned later)
- Complex lead pipelines/outcome taxonomy (only mandatory notes for completion in v1)

---

## System architecture (recommended)

### Frontend (webapp)
- **Framework**: Next.js (App Router) or equivalent React stack.
- **UI**: shadcn/ui components, Tailwind, Radix primitives.
- **State**: server state via TanStack Query (or Next server actions), client state via lightweight store if needed.
- **Maps**: Google Maps JavaScript API with marker rendering + clustering (optional).
- **Push**: Web Push with Service Worker (PWA-ready).

### Supabase backend
- **Auth**: email/password (plus magic link as optional improvement).
- **DB**: Postgres tables + indexes + constraints.
- **RLS**: strict row-level security to isolate data per account/team.
- **Edge Functions**:
  - Notification fan-out (push)
  - Secure operations that should not be client-direct (e.g., confirm visit, send reminders)
- **Scheduling**:
  - Scheduled function/cron that finds upcoming visits and sends reminders (24h/3h/1h).
  - Alternative: DB-driven queue table + periodic worker function.
- **Storage** (later): bucket for lead/site-visit media.

---

## Data model (tables + relationships)

Below is a suggested schema; keep names simple and consistent. Use `uuid` PKs, `timestamptz`, and soft deletes where helpful.

### 1) `profiles`
Extends Supabase Auth users.
- `id` (uuid, PK, FK → auth.users.id)
- `role` (enum/text): `sales_manager` | `client`
- `full_name`
- `phone`
- `created_at`

**Key rules**
- On signup, create a `profiles` row and default `role='client'`.
- Admin tooling to promote a user to `sales_manager` (v1 can be manual via DB).

### 2) `leads`
Central lead record.
- `id` (uuid, PK)
- `created_by` (uuid FK → profiles.id) (sales manager)
- `assigned_client_id` (uuid FK → profiles.id) (client/designer)
- `name`
- `phone`
- `project_name` (or `project_ref`)
- `site_lat` (numeric/float8)
- `site_lng` (numeric/float8)
- `address_label` (optional display label)
- `status` (text): `new` | `active` | `archived` (keep simple v1)
- `created_at`, `updated_at`

**Indexing**
- `(assigned_client_id, created_at)`
- Optional: GIS index if you later use PostGIS (not needed for v1).

### 3) `site_visit_requests`
Represents a request before a scheduled appointment exists.
- `id` (uuid, PK)
- `lead_id` (uuid FK → leads.id)
- `requested_by` (uuid FK → profiles.id) (sales manager)
- `client_id` (uuid FK → profiles.id)
- `status` (text): `pending_time` | `time_selected` | `confirmed` | `cancelled` | `expired`
- `proposed_dates` (date[] or a child table; see note below)
- `client_selected_start_at` (timestamptz, nullable)
- `client_selected_end_at` (timestamptz, nullable) — optional; could default to 60–120 min
- `created_at`, `updated_at`

**Proposed dates modeling**
- **Option A (simple)**: `proposed_dates date[]` (works well for “1+ dates”).

### 4) `site_visits`
The scheduled/confirmed appointment (source of truth for agenda + map filters).
- `id` (uuid, PK)
- `lead_id` (uuid FK)
- `request_id` (uuid FK → site_visit_requests.id, nullable) (if created from request)
- `sales_manager_id` (uuid FK → profiles.id)
- `client_id` (uuid FK → profiles.id)
- `status` (text): `scheduled` | `completed` | `cancelled` | `no_show`
- `start_at` (timestamptz)
- `end_at` (timestamptz)
- `lat` (float8) / `lng` (float8) (copy from lead for historical accuracy)
- `notes` (text, nullable until completed)
- `completed_at` (timestamptz, nullable)
- `created_at`, `updated_at`

**Critical: conflict prevention**
Use a DB-level guarantee that a client cannot have overlapping visits:
- Store a generated range `visit_range tstzrange` (or compute in constraint).
- Add an **EXCLUDE constraint** on `(client_id WITH =, tstzrange(start_at, end_at) WITH &&)` to prevent overlaps.
This makes “auto-block” reliable even under race conditions.

### 5) `push_subscriptions`
Stores Web Push subscriptions per user/device.
- `id` (uuid, PK)
- `user_id` (uuid FK → profiles.id)
- `endpoint` (text)
- `p256dh` (text)
- `auth` (text)
- `user_agent` (text, optional)
- `created_at`, `last_seen_at`
- Unique constraint on `endpoint`

### 6) `notifications`
An in-app inbox feed
- `id` (uuid, PK)
- `user_id` (uuid FK)
- `type` (text): `request_created`, `time_selected`, `visit_confirmed`, `reminder_24h`, etc.
- `title`, `body`
- `data` (jsonb) (lead_id, request_id, visit_id, deep-link)
- `read_at` (timestamptz, nullable)
- `created_at`

### 7) `audit_events` (recommended)
Track important transitions for debugging + accountability.
- `id`
- `actor_user_id`
- `entity_type` (`lead`/`request`/`visit`)
- `entity_id`
- `event_type` (`request_created`, `time_selected`, `visit_confirmed`, `visit_completed`, etc.)
- `payload` (jsonb)
- `created_at`

---

## Security model (RLS + access rules)

### Role-based access (high level)
- **Sales manager** can:
  - Create and edit leads they created
  - Create requests for leads and assign them to a client
  - Confirm/cancel visits for their leads
  - View all requests/visits they own (and optionally across the org if you add teams later)
- **Client** can:
  - View leads assigned to them
  - View requests assigned to them, set a time (once)
  - View their own visits (agenda + map)
  - Mark visit completed with mandatory notes

### RLS approach
Implement RLS in layers:
- `leads`: `assigned_client_id = auth.uid()` for client read; `created_by = auth.uid()` for manager CRUD.
- `site_visit_requests`: same pattern, plus allow client update only for `client_selected_*` fields when `status='pending_time'`.
- `site_visits`: client read where `client_id=auth.uid()`, manager CRUD where `sales_manager_id=auth.uid()`.
- `push_subscriptions`/`notifications`: only owner can read/write their own.
- `audit_events`: readable by managers only (or owner-only if simpler).

**Important**: Use **Edge Functions** for actions that should be centralized and validated (confirm visit, send notifications, reminders), even if RLS could allow direct writes. This reduces client-side trust and keeps logic consistent.

---

## Backend workflows (Edge Functions + DB transactions)

### A) Create request (sales manager)
**Inputs**: lead_id, proposed_dates[], client_id  
**Steps**:
- Validate caller is sales manager and owns lead.
- Insert `site_visit_requests` with `status='pending_time'`.
- Insert `audit_events`.
- Create `notifications` row for client.
- Send push to client devices (fan-out).

### B) Client selects time (client)
**Inputs**: request_id, chosen_date, chosen_time, (duration default, e.g. 90 min)  
**Steps**:
- Validate request belongs to client and is `pending_time`.
- Construct `start_at`/`end_at` (timezone rules below).
- Check conflicts against existing `site_visits` for the client.
  - Prefer: attempt to create a **provisional** visit record in a transaction that will fail if exclusion constraint hits.
- Update request `status='time_selected'` and store selected times.
- Insert `audit_events`.
- Notify sales manager (inbox + push).

**Recommended reservation model**
To prevent two clients or two parallel actions from taking the same slot:
- Create a `site_visits` row in `status='tentative'` when client selects time, then manager confirms it.


### C) Sales manager confirms
**Inputs**: request_id  
**Steps**:
- Validate manager owns request/lead.
- If you used `tentative` visit: set `status='scheduled'`.
- Else: create `site_visits` from request selected time.
- Update request `status='confirmed'`.
- Notify client (push + inbox).

### D) Reminder sending (scheduled job)
Run on a schedule (e.g., every 5–10 minutes):
- Query visits with `status='scheduled'` where now is within:
  - \(start\_at - 24h\) window
  - \(start\_at - 3h\) window
  - \(start\_at - 1h\) window
- Ensure idempotency:
  - Store per-visit reminder flags/timestamps (e.g., `reminded_24h_at`) **or**
  - Store emitted notifications in `notifications` and check existence before sending.
- Send push and insert inbox notification.

### E) Mark completed (client)
**Inputs**: visit_id, notes (required)  
**Steps**:
- Validate visit belongs to client.
- Validate status `scheduled`.
- Update status to `completed`, set `notes`, `completed_at`.
- Insert `audit_events`.
- Notify sales manager (optional v1).

---

## Timezones, durations, and validation rules (must define early)

### Canonical time handling
- Store all timestamps as **UTC** in `timestamptz` (Postgres stores UTC internally).
- Treat the organization’s canonical timezone as **GMT+4 (Mauritius)** for “date-only” concepts (proposed dates, agenda grouping) and for converting client-picked times into UTC.
- Display times in **GMT+4 (Mauritius)** in v1.
- When client chooses a time “on a proposed date”, treat it as:
  - Proposed date in **GMT+4 (Mauritius)** + chosen time → convert to UTC for storage.

### Duration
Pick a default visit duration (e.g., **60 minutes**) and keep it consistent.
- Allow manager override later; keep v1 fixed if you want simplicity.

### Validation rules
- Client may only select times on **one of the proposed dates**.
- Cannot select in the past.
- Cannot overlap existing client visits (DB constraint).
- Optional: restrict working hours (later).

---

## Dashboard pages (routes) and UX guidance

Preference: **unique pages with slugs**. Use modals only for confirmations and small edits.

### General user pages
- `/signup`
- `/login`
- `/logout` (or button action)
- `/profile` (name/phone, notification preferences)

### Client pages (v1)
- `/app` (shell layout, bottom nav on mobile)
- `/app/dashboard`
  - **Map + Agenda split** (mobile: tabs)
  - Date filters: Today / Tomorrow / This week / Custom range
  - Search leads
- `/app/agenda`
  - Agenda list view (group by date)
  - Tap → visit detail
- `/app/map`
  - Map markers filtered by date range
  - Marker tap → quick card with lead/visit, “Open details”, and a "Quick Call" button that calls lead.
- `/app/requests`
  - List of site visit requests needing action
  - Status pills: pending_time / time_selected / confirmed
- `/app/requests/[requestId]`
  - Request details + time selection UI
  - Blocked times visualization
- `/app/leads` (CRM list)
  - Filter/sort, search, status
- `/app/leads/[leadId]` (modal)
  - Lead details (stored data) + visit history + upcoming visits
- `/app/site-visits/[visitId]` (modal)
  - Visit details (stored data), navigation link to coordinates, “Mark completed” CTA

### Sales manager pages (v1)
- `/app/sales/leads/new`
  - Lead + coordinates entry (lat/lng paste)
  - Assign to a client (lookup)
- `/app/sales/requests/new`
  - Create request: select lead + propose dates
- `/app/sales/requests/[requestId]`
  - Review chosen time and confirm/counter/cancel

### Suggested additional pages (strongly recommended)
- `/app/notifications` (inbox)
  - Keeps a record even if push is missed.
- `/app/settings/notifications`
  - Enable push, test push, device list (subscriptions).

### Modals (only where they improve speed)
- Confirmations: confirm visit, cancel visit, mark completed.
- Small edits: quick edit lead phone/name, change assigned client (manager).
- “Choose date range” picker (mobile).

### Toast + in-app feedback
Use toasts for:
- “Request sent”
- “Time selected”
- “Visit confirmed”
- “Reminder settings saved”
Always provide a clear failure state (and a retry affordance) for network/push failures.

---

## Maps implementation (Google Maps JS API)

### Recommended approach (v1)
- Use **Google Maps JavaScript API** with a map component.
- Fetch visits for date range from Supabase:
  - Query `site_visits` joined with `leads` minimal fields.
  - Render markers at `lat/lng`.
- Marker clustering optional (add if dense).
- Info window content:
  - Lead name, time, project
  - “Open visit” deep-link

### Why not Google My Maps for v1
Google My Maps is designed for manual maps and sharing; programmatic, per-user filtered rendering is more natural with the standard Maps JS API. If you later need “shareable map links” or editing layers, evaluate My Maps or Maps Platform datasets.

---

## “Auto-blocked times” UI + query strategy

### Data needed
For a chosen proposed date:
- Fetch all `site_visits` for that client where `start_at` occurs on that date (in org timezone).
- Convert to local display and mark time intervals as unavailable.

### UI pattern (mobile-friendly)
- Date selector (chips for proposed dates).
- Time grid/list (e.g., 15-minute increments) with:
  - Disabled slots for overlaps
  - Highlighted selected slot
  - “Next available time” shortcut (optional)

### Concurrency safety
Even if UI blocks times, always enforce in the DB with the **exclusion constraint**. Handle “slot taken” errors by:
- Showing toast: “That time was just taken. Pick another.”
- Refreshing availability.

---

## Push notifications (Web Push, v1)

### Flow
1. On client login/dashboard, prompt to enable push (non-blocking).
2. When enabled, register service worker and store subscription in `push_subscriptions`.
3. Edge Functions send pushes by looking up all subscriptions for a user.
4. Notification click deep-links into the correct page (request/visit).

### Notification events (minimum set)
- `request_created` → to client
- `time_selected` → to sales manager
- `visit_confirmed` → to client
- `visit_reminder_24h`, `visit_reminder_3h`, `visit_reminder_1h` → to client

### Reliability / fallbacks (optional but smart)
- If push not enabled, rely on `/app/notifications` inbox.
- Later: add WhatsApp/SMS fallback if business-critical.

---

## Branding guide (keep consistent, shadcn-aligned)

### Design principles
- **Fast and calm**: reduce cognitive load; default to the next action.
- **Mobile-first**: bottom navigation, large touch targets, minimal typing.
- **Status clarity**: every request/visit shows a status pill and next step.

### Visual system (tokens)
Use shadcn theme variables with a small set of brand decisions:
- **Primary**: deep charcoal / near-black for headers and primary buttons.
- **Accent**: one bold accent color for CTAs and map highlights (pick 1 and stick to it).
- **Semantic colors**:
  - Success = green (confirmed/completed)
  - Warning = amber (pending action)
  - Destructive = red (cancelled)
- **Typography**:
  - Font: Inter (or system) for readability.
  - Headings: semibold; body: normal; avoid more than 2 weights.
- **Spacing**:
  - 8px grid; use consistent vertical rhythm (cards, lists).
- **Components to standardize early**:
  - Status pill, Lead card, Visit card, Date-range selector, Empty states, Loading skeletons.

### Map + agenda coherence
Use the same color/status cues on:
- Agenda items
- Map markers (or marker badges)
- Visit detail header

---

## Step-by-step implementation milestones (recommended order)

### Milestone 0 — Project scaffolding & environments
- Create webapp skeleton (routes, auth layout, shadcn baseline theme).
- Configure Supabase project(s): dev + prod (if you want separation).
- Define env vars (Supabase URL/anon key, Maps API key, VAPID keys).
- Decide org timezone constant for v1.

### Milestone 1 — Auth + roles
- Supabase Auth signup/login flows.
- `profiles` table + trigger/function to create profile on signup.
- Role gating in UI routes (client vs sales manager).

### Milestone 2 — Database schema + RLS hardening
- Create tables: `leads`, `site_visit_requests`, `site_visits`, `notifications`, `push_subscriptions`, `audit_events`.
- Add indexes and the **overlap exclusion constraint** for visits.
- Implement RLS policies and test with two users (client cannot see other client’s data).

### Milestone 3 — Lead management (minimum CRM)
- Sales manager: create lead and assign to client.
- Client: list + view assigned leads.

### Milestone 4 — Request creation + client time selection
- Sales manager: create request with proposed dates.
- Client: request list + detail view
- Time selection UI with blocked times query
- Server-side validation and conflict-safe persistence
- Notifications: request created + time selected

### Milestone 5 — Manager confirmation → scheduled visit
- Manager confirm action (and optional decline/counter)
- Create/activate `site_visits` record
- Client notified of confirmed visit

### Milestone 6 — Dashboard: agenda + map
- Agenda page: date-range filters and grouped list
- Map page: markers for filtered visits
- Visit details page with navigation link (open Google Maps with lat/lng)

### Milestone 7 — Reminders (24h/3h/1h)
- Scheduled reminder job
- Idempotent sending + inbox record
- Notification settings page + test notification

### Milestone 8 — Completion + mandatory notes
- “Mark completed” flow
- Notes required; audit event recorded
- History visible on lead detail

### Milestone 9 — QA, analytics, and operational readiness
- Seed/test data scripts (optional).
- Error monitoring (Sentry or similar).
- Audit/inbox review for missed pushes.
- Performance: pagination, indexes, map marker scaling.

---

## Acceptance criteria (v1)
- Client can sign up, log in, enable push, and see only their assigned data.
- Sales manager can create a lead with lat/lng and assign it to a client.
- Sales manager can create a request with 1+ proposed dates.
- Client can select a time on a proposed date and is prevented from overlapping existing visits.
- Sales manager can confirm and create a scheduled visit.
- Client can view visits in an agenda and on a map, filterable by date range.
- Reminder pushes fire at 24h/3h/1h (with idempotency).
- Client can mark visit completed with mandatory notes.
- Key actions produce inbox notifications + toasts.

---

## GitHub issue to create (copy/paste)

**Repo**: `DaddyXiaoPing/MW-Automation` ([link](https://github.com/DaddyXiaoPing/MW-Automation))

**Title**: `[enhancement] Site visit booking backend + dashboard (Supabase + Maps + Push)`

**Body**:
```markdown
## Objective
Implement the full backend + web dashboard for the site visit booking system using Supabase (DB/RLS/Edge Functions/Storage later), including request → time selection → confirmation, agenda + map views, push notifications, reminders, and completion notes.

## Acceptance Criteria
- [ ] Sales manager can create leads (incl. lat/lng) and assign to a client.
- [ ] Sales manager can create a site-visit request with 1+ proposed dates.
- [ ] Client receives notification and can select any time on a proposed date.
- [ ] App blocks already-taken times and DB enforces no-overlap for client visits.
- [ ] Sales manager can confirm selected time and create a scheduled site visit.
- [ ] Client can see agenda + map pins filtered by date range.
- [ ] Reminder push notifications are sent at 24h, 3h, and 1h before.
- [ ] Client can mark a visit completed with mandatory notes.
- [ ] RLS prevents cross-client data access.

## Technical Notes
- Supabase: Postgres schema + RLS + Edge Functions; schedule reminders via cron/scheduled function.
- Maps: Google Maps JavaScript API rendering pins from stored lat/lng.
- Notifications: Web Push (service worker) + in-app inbox table.
```

