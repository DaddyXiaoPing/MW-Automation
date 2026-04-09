# Shadcn UI Frontend Migration Checklist

Goal: replace frontend UI primitives with shadcn-style components without breaking Supabase auth, RLS, queries, or request/visit workflows.

## Phase 0 - Foundation (safe, backend-neutral)

- [x] Install UI utility dependencies (`class-variance-authority`, `clsx`, `tailwind-merge`, `@radix-ui/react-slot`, `lucide-react`).
- [x] Add shared helper `cn()` in `webapp/src/lib/utils.ts`.
- [x] Create base UI primitives in `webapp/src/components/ui/`:
  - [x] `button.tsx`
  - [x] `card.tsx`
  - [x] `badge.tsx`
  - [x] `input.tsx`
  - [x] `textarea.tsx`
- [x] Add remaining primitives needed for full migration (`dialog`, `select`, `toast`, `popover`, `calendar`).

## Phase 1 - Auth and Entry Screens

- [x] Migrate `webapp/src/app/login/page.tsx` to UI primitives (`Card`, `Input`, `Button`).
- [x] Migrate `webapp/src/app/signup/page.tsx` to UI primitives (`Card`, `Input`, `Button`).
- [x] Migrate `webapp/src/app/profile/page.tsx`.

## Phase 2 - Core App Surfaces (highest traffic)

- [x] Migrate `webapp/src/app/app/requests/page.tsx` pills/buttons/container to `Badge`, `Button`, `Card`.
- [x] Migrate `webapp/src/app/app/page.tsx` dashboard sections/map modal shell to shadcn components.
- [x] Migrate `webapp/src/app/app/requests/[requestId]/page.tsx` modals and actions to `Dialog`, `Button`, `Textarea`, `Select`.
- [x] Migrate `webapp/src/app/app/leads/page.tsx` list cards/buttons.
- [x] Migrate `webapp/src/app/app/leads/[leadId]/page.tsx` form inputs, pills, modals.

## Phase 3 - Sales Manager Surfaces

- [x] Migrate `webapp/src/app/app/sales/leads/new/page.tsx`.
- [x] Migrate `webapp/src/app/app/sales/requests/new/page.tsx`.
- [x] Migrate `webapp/src/app/app/sales/requests/[requestId]/page.tsx`.

## Phase 4 - Global UX and Validation

- [ ] Consolidate repeated class patterns into UI primitives only.
- [x] Introduce toast provider and replace ad-hoc success/error banners.
- [ ] Verify mobile layouts still avoid horizontal scroll.
- [ ] Run lint/build and manually test key flows:
  - [x] Lint
  - [x] Build
  - [ ] Signup/login/profile
  - [ ] Lead CRUD
  - [ ] Create request (manager)
  - [ ] Client choose time
  - [ ] Confirmed visit + mark complete + append notes
  - [ ] Map filters and marker modal

## Implementation Order (recommended)

1. Foundation components
2. Auth screens
3. Requests list + detail
4. Leads list + detail
5. Manager request creation/management
6. Dashboard map polish + global dialogs/toasts
7. Full regression pass

This order keeps backend untouched while migrating visible UI shells first, minimizing risk to Supabase data flows.

