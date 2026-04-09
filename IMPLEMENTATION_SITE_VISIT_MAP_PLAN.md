# Site Visit Map Integration Plan (Client Dashboard)

## Objective
Implement a mobile-first Google Map dashboard for clients where site visit pins are filtered by date, and each pin opens a lead/visit quick-view modal.

This plan is scoped to the user-approved next step: **Map-first client dashboard experience**.

---

## Target UX (v1)

On client dashboard:
1. First visible section is **Map view**.
2. A date filter headline controls the dataset:
   - **Today**
   - **Tomorrow**
   - **This week**
   - **Specific weekday/date** (for future-day preview)
3. Map displays pins using lead coordinates (`site_lat`, `site_lng`) for matching visits.
4. Tapping a pin opens a modal with:
   - Lead name
   - Time until visit
   - Visit time
   - Location (lat/lng label in v1)
   - **View lead** button (`/app/leads/[leadId]`)

---

## Delivery Strategy (Step-by-step)

## Step 0 - Prerequisites and contracts
- Confirm Google Maps API key strategy (`NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`).
- Confirm canonical timezone handling for filters = **GMT+4 (Mauritius)**.
- Define one source of truth query shape for map cards:
  - `site_visits.id`
  - `site_visits.start_at`, `site_visits.end_at`, `site_visits.status`
  - `leads.id`, `leads.name`, `leads.project_name`, `leads.site_lat`, `leads.site_lng`

Acceptance:
- Env var contract documented and key names fixed.
- Filter/query contract agreed.

## Step 1 - Build map data query service
- Add a query helper for client-visible visits in date range:
  - input: `rangeStartUtc`, `rangeEndUtc`
  - include only client-owned rows and map-safe statuses (`scheduled`, optionally `tentative` later)
- Join visit + lead data and exclude missing coordinates.
- Sort by `start_at`.

Acceptance:
- Returns deterministic list for today/tomorrow/weekday ranges.
- No cross-client leakage (RLS-protected).

## Step 2 - Implement date filter model (matching provided mock intent)
- Add filter options:
  - `today`
  - `tomorrow`
  - `weekday` (e.g., Thursday)
  - optional `week`
- Convert selected filter to UTC bounds using GMT+4 boundaries.
- Add utility text formatter:
  - "3 SITE VISITS FOR TODAY"
  - "2 SITE VISITS FOR TOMORROW"
  - "2 SITE VISITS FOR THURSDAY, 9TH APRIL 2026"

Acceptance:
- Filter output matches expected day-count behavior from reference images.

## Step 3 - Integrate Google Maps component (dashboard-first)
- Add map section at top of client dashboard route.
- Initialize map centered on Mauritius defaults.
- Render markers from filtered visits.
- Auto-fit bounds when markers exist; fallback center/zoom when no markers.
- Keep map card mobile-safe (no horizontal overflow).

Acceptance:
- Client dashboard opens with map first.
- Pin count equals filtered visits count.

## Step 4 - Pin hotspot modal
- On marker click, open modal with:
  - lead name
  - time until visit (existing rounding rules reused)
  - confirmed visit time
  - location label
  - "View lead" button
- Modal closes via button, backdrop tap, and escape key.
- Use existing glassmorphism style system.

Acceptance:
- Every marker opens correct lead/visit details.
- Deep-link button routes to lead detail correctly.

## Step 5 - Empty/error/loading UX
- Empty state: map still renders with message "No site visits for selected date".
- Loading skeleton while fetching filtered visits.
- Error state toast + inline retry.

Acceptance:
- No blank dashboard state.
- Recoverable retry behavior exists.

## Step 6 - Performance and stability
- Memoize marker dataset by filter key.
- Avoid refetch loops on minor UI re-renders.
- Add lightweight debouncing if future custom date picker is introduced.

Acceptance:
- Smooth map interactions on mobile.
- No excessive network calls while toggling filters.

## Step 7 - Validation matrix
- Client with visits today, tomorrow, and future weekday:
  - correct pin counts and labels per filter.
- Client with no visits:
  - empty state displayed.
- Verify RLS:
  - one client cannot see another client’s pins.
- Verify route transitions from pin modal to lead page.

Acceptance:
- Manual test checklist passes for all cases above.

---

## Technical Notes

- Use Google Maps JavaScript API (not My Maps) for interactive filtered pins.
- Keep map integration isolated:
  - `src/lib/maps/*` utilities
  - dashboard section component
  - reusable pin modal component
- Reuse existing time formatting helpers to keep consistency across request list/detail/map modal.

---

## Suggested implementation order in codebase
1. Query + filter utility functions.
2. Dashboard map section shell.
3. Marker rendering.
4. Pin modal and lead deep-link.
5. Empty/error/loading states.
6. QA polish and mobile tuning.

---

## Definition of Done (Map Milestone)
- Client dashboard starts with map section.
- Date filter changes pin dataset correctly.
- Marker click opens modal with required fields and lead link.
- Count headline reflects selected filter accurately.
- Mobile behavior is stable and linear (no horizontal scroll).
