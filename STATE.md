# Project state

> **State Archives:** Historical milestones and archived triage records are preserved in [docs/state-archive/2026-10.md](docs/state-archive/2026-10.md) (initial preview, Arabic localization, `(site)`/`(app)` split, Patient Portal, Prisma/Better Auth integration, 10-phase authz remediation) and [docs/state-archive/2026-11.md](docs/state-archive/2026-11.md) (Calm Luxury landing, production hardening, Doctor/Receptionist portals, shadcn/ui standardization, unified calendars, Next.js 16.4.6 upgrade, Phase 2 `2a`–`2h` history). Read current branch, HEAD, test counts, and machine evidence timestamps from Git and verification artifacts rather than storing them here.

## Current Durable Status
- **Stack & Shell Architecture:** Next.js App Router (`16.4.6`), React 19, TypeScript (`strict`, `noFallthroughCasesInSwitch`), Tailwind v4 (`src/app/globals.css`), Prisma 7 (`@prisma/adapter-pg`) on PostgreSQL 18, and Better Auth (`storage: "database"`). Routes split into public `(site)` (`/`, `/services`, `/about`, `/contact`, `/book`, `/login`) and authenticated `(app)` portals (`/admin/*`, `/doctor/*`, `/receptionist/*`, `/patient/*`) with `<Suspense>` shells, shared `DashboardSidebar` + `DashboardBottomNav`, `isSigningOut` clean redirect to `/` (no post-logout 404 flash), and ESLint-enforced `w-full` dashboard layouts banning `max-w-(4xl..7xl)` container caps.
- **Auth, Access & Proxy Invariant (`src/proxy.ts`, `src/lib/auth.ts`, `src/lib/authz.ts`):** `requireSession`, `requireRole`, `isActiveSessionUser`, and `assertPatientOwner` gate APIs and portals. Unauthenticated or wrong-role portal visits rewrite to `/__not-found` (HTTP 404 invariant). Demo quick-login gates strictly on `NEXT_PUBLIC_DEMO_MODE=true`; non-production passwordless admin account creation requires `SEED_DEMO_PASSWORD`.
- **Database Integrity & Concurrency (`prisma/schema.prisma`, `src/lib/clinic-db.ts`, `src/server/clinic-db/*`, `src/lib/rate-limit.ts`):** Schema changes run via managed Prisma migrations (`0001_baseline`, `20261117124033_production_hardening`, `20261117142105_doctor_profile_card_fields`, `20261117162520_doctor_receptionist_lifecycle`; `"build": "prisma generate && next build"`, `"db:migrate:deploy"`). Domain queries/mutations live under `src/server/clinic-db/*` (strict one-way DAG) re-exported unchanged from the `src/lib/clinic-db.ts` barrel. `User` clinical/billing relations (`PatientIntakeForm`, `TreatmentPlan`, `VisitCareSummary`, `PatientInvoice`) and `InvoiceLineItem.treatmentPhaseId` enforce `onDelete: Restrict`. Booking/rescheduling serialize via PostgreSQL advisory locks (`pg_advisory_xact_lock`), `payPatientInvoice` uses conditional `balance_due` updates, and `checkRateLimitDb` (`api_rate_limit`) limits `POST /api/appointments` and `POST /api/dev/demo-login`.
- **Public, Booking & Multi-Portal Workflows:**
  - *Public & Booking:* Calm Luxury landing (`LandingDoctors` backed by PostgreSQL), EN/AR RTL localization (`LocaleProvider` + `DirectionProvider`, `components.json` `"rtl": true`), guest + signed-in `/book` flow (`/patient/overview` redirect + `findNextActivePatientAppointment`), and non-blocking Google Calendar reminders.
  - *Shared Clinical & Calendar Surfaces:* Transposed `ClinicBigCalendar` (`DashboardCalendarSection`), controlled 32-tooth `FdiDentalChart`, `DataTable` + `PaginationBar` (`src/components/shared/{data-table,pagination-bar}.tsx`), `DashboardMotionRoot`, and RTL-ready shadcn/ui primitives with 44px touch targets and WCAG 2.1 contrast tokens.
  - *Doctor & Receptionist Portals & Intake Workflow:* Opaque `?patientId=` routing (`resolvePatientEmailFromId`). Doctors view paginated queue cards, manage visits, review combined medical history/allergies, and manage `ToothRecord`, `TreatmentPlan` (D11 re-approval reset & `409 phase_invoiced`), `VisitCareSummary` + `PrescriptionItem`, and `PatientFile` scans/PDFs. Patient medical history (`/patient/forms`) locks after submission unless `User.allowMedicalHistoryEdit` is enabled while always allowing file uploads; `/patient/forms` and `/receptionist/appointments/[id]` share the 3-level intake layout (`Insurance`, `Medical History`, `Files`, toggled via `ClinicSettings.insuranceSectionEnabled`). Receptionists manage schedules, intake confirmation, files (`PatientFilesManager`), shared transitions (`src/lib/appointment-transitions.ts`), and desk `PatientInvoice` payments/voiding.
- **Phase 2 Quality, Security & CI Enforcement (`2a`–`2h`):**
  - *Fail-Closed Gates & AST Baseline (`2a`–`2b`):* `verify-gate.mjs --full` enforces `.quality-baseline.json` AST ratchet and fails closed on Git discovery errors while preserving nested/external repo warnings; `hook-pre-edit.mjs` protects `.quality-baseline.json`.
  - *Unit Suite & Related-Test Map (`2c`):* `npm run test:unit` runs fast unit/i18n/repository checks; `quality.config.json` maps core modules (`src/i18n/**`, `src/data/**`, `src/proxy.ts`, `src/lib/{authz,clinic-schemas,clinic-mappers,appointment-transitions,clinic-time}.ts`) to targeted unit suites.
  - *ESLint Layer Boundaries & CI-Only Cycle Check (`2e`–`2f`, Phase 3):* `eslint.config.mjs` enforces `boundaries/element-types` across `app`, `feature`, `server` (`src/server/**` + auth/DB modules), and `shared`, disallows empty catches (`no-empty`), enforces `jsx-a11y/*` and `@next/next/no-async-client-component`, ignores `.agent-workflows/**` and `src/generated/**`, and runs full-depth SCC-enabled `import/no-cycle` on `src/**/*.{ts,tsx}` when `CI` is set.
  - *Request Body & Schema Security Caps (`2g`):* `readJsonBody` in `src/lib/http.ts` enforces `DEFAULT_MAX_BODY_BYTES` (100 KiB) and `SIGNATURE_MAX_BODY_BYTES` (512 KiB, HTTP `413 payload_too_large`) across API routes; `workingHoursBodySchema` in `src/lib/clinic-schemas.ts` bounds arrays to `.max(7)`.
  - *GitHub Actions CI (`2d`, `2e`, `2h`):* `.github/workflows/ci.yml` uses `actions/checkout@v5` and `actions/setup-node@v5` across `static` (`tsc`, `eslint`, `test:unit`, pinned `agent-workflows` `verify-gate.mjs --full` + `lint-ui-architecture.mjs`, advisory `npm audit`) and `integration` (PostgreSQL 16 service, `prisma migrate deploy`, `prisma db seed`, `test:integration`).
- **Phase 3 Architecture Hardening & Workflow Efficiency:**
  - *Modular Splits & AST Rules:* Split `clinic-big-calendar`, `booking-flow`, `patient-{appointments,care-billing}`, `service-form`, and `src/server/clinic-db/*` strict DAG barrel; consolidated `STATE.md` with linked archives, migrated raw HTML tag checks to `agent-workflows` ast-grep rules, audited selectable card buttons (`aria-pressed`, `focus-visible`, `min-h-11`), and enabled SCC on `import/no-cycle`.
  - *Phase 3 Refactor Foundations & Portal Slices (Merged):*
    - *Foundations:* Consolidated `src/lib/authz.ts` (`getOptionalSession` rejecting inactive cookies, `resolveAuthorizedPatientEmail`), `src/lib/http.ts` (`getSearchParams`, `readMultipartFile`, exhaustive `CLINIC_STATUS`), `src/lib/clinic-schemas.ts` (online-only `patientOnlinePaymentMethodSchema`, param/query/pagination schemas), `src/server/clinic-db/shared.ts` (atomic `recordInvoicePaymentTx` with collision-safe `REC-YYYYMMDD-XXXXXX` receipts and `role: "patient"` scoping), `src/lib/client-api.ts` (`apiJson` + `createTtlLoader` with partial-failure guard in `clinic-repository.ts`), shared UI primitives (`SearchInput`, `CancelAppointmentDialog`, `InvoiceLineItemsTable`, `IntakeInsuranceFields`/`IntakeMedicalFields`, `DataTable` filter page reset), and `r2.ts` (cached `S3Client`, shared `.local-uploads` dev fallback, fail-closed prod `503`), Resend (`sendClinicEmail` timeout + `{ error }` check), `clinic-time.ts` (Cairo helpers), and `i18n/format.ts` (`formatEgp`, Western-digit `ar-u-nu-latn`) hardening.
    - *Portal & API Slices (`h-doctor`, `h-admin`, `h-reception`, `h-patient`):* Merged all four portal refactors (`18f7806`, `8e6ba8d`, `e7b438c`, `a7f812d`), retiring legacy `[email]` doctor routes, enforcing Zod param/query/body schemas and transaction guards across admin/doctor/receptionist/patient APIs, consolidating Cairo availability and booking/invoice concurrency, migrating `POST /api/appointments` to `getOptionalSession`, eliminating all direct `@/lib/prisma` imports from `src/app/api/**`, migrating portal UI loaders/cards/dialogs onto `apiJson`/`createTtlLoader`/`formatEgp`/`InvoiceLineItemsTable`/`CancelAppointmentDialog`, and pruning 71 resolved entries from `.quality-baseline.json`.

## Durable Product Policy (D1–D13)
- **D1–D4 (Booking & Clinic Time):** Public guest booking stores contact on the appointment only; clinic wall-clock slots follow `Africa/Cairo`; patient cancel/reschedule requires >=24h notice (`admin`/`receptionist` exempt except `checked_in`/`in_progress`/terminal).
- **D5–D8 (Access, Auth & Payments):** Unauthorized portal routes return HTTP 404 (`/__not-found`); online invoice checkout is owner-only, idempotent, and restricted to `card` / `mobile_wallet`; public sign-up assigns `patient` while staff (`admin`, `doctor`, `receptionist`) are `admin`-created; demo quick-login requires `NEXT_PUBLIC_DEMO_MODE=true`.
- **D9–D13 (Clinical Lifecycle & Desk Billing):** `src/lib/appointment-transitions.ts` governs all status changes; doctor clinical writes require a non-cancelled appointment with that patient (`VisitCareSummary` tied to `in_progress`/`completed` visit); one `TreatmentPlan` per patient resets to `proposed` on phase/price edit (never mutating invoices); paid invoices are immutable (`onDelete: Restrict`, unpaid-only voiding); transposed `ClinicBigCalendar` integrates Google Calendar reminders without blocking guests. See [2026-11.md](docs/state-archive/2026-11.md) for the full D1–D13 policy table.

## Known Constraints & Next Recommended Phase
- **Known Constraints:** `scale-gate.mjs` emits `REVIEW_REQUIRED` notices for dynamic bounds in `src/server/clinic-db/` and raw SQL PK upsert in `src/lib/rate-limit.ts` (covered by integration tests); external Unsplash image presets in `src/data/mock/catalog.ts` receive `NotSameOrigin` in headless Chromium on `/admin/services`; `GET /api/patient/treatment-plan` returns `200 { treatmentPlan: null }` before a patient has a plan; guest patients without a `User` account cannot be charted or billed directly (`422 invalid_reference`).
- **Known Gaps:** Forgot password is not implemented (sendResetPassword configured in auth.ts, no route or UI).
- **Next Recommended Phase:** Push `agent-workflows` `main` (`f78208d`), pin `AGENT_WORKFLOWS_REF` in `.github/workflows/ci.yml`, run PostgreSQL integration tests (`test:integration` with `TEST_DATABASE_URL`) and Playwright visual audit, merge `refactor/integration` into `master`, and then proceed to the portable Next.js core template in `agent-workflows` and Promptfoo AI workflow eval setup.

## BUG TRIAGE LOG

> Archived October/November 2026 resolved triage entries (`BUG-2026-ADMIN-LOGIN-REDIRECT`, `BUG-2026-CTA-NAV`, `BUG-2026-001`, `BUG-2026-002`) live in [docs/state-archive/2026-10.md](docs/state-archive/2026-10.md) and [docs/state-archive/2026-11.md](docs/state-archive/2026-11.md).

### BUG-2026-012 — Past-Due Confirmed Appointments Shown as Active & Allowed Pre-Visit Confirm Attendance
- STATUS: GUARDED
- ROOT CAUSE: Unresolved `"confirmed"` appointments whose scheduled `Africa/Cairo` slot had passed remained active in UI views (`admin-appointments.tsx`, `receptionist-shared.tsx`, `admin-overview.tsx`, `clinic-view-filters.ts`, `patient-helpers.ts`, `patient-overview.tsx`, `patient-appointments.tsx`) without temporal expiry checks, keeping `"Confirm Attendance"` visible even though `confirmAppointmentAttendance` rejects `hoursUntil <= 0`, offering no retroactive attended/no-show recovery for missed logging/downtime, and surfacing past visits as upcoming on the patient dashboard instead of missed + reschedulable.
- CANONICAL OWNER: src/lib/clinic-time.ts, src/lib/appointment-transitions.ts, src/server/clinic-db/appointments.ts, src/lib/clinic-view-filters.ts, src/features/admin/admin-appointments.tsx, src/features/receptionist/receptionist-shared.tsx, src/features/patient/{patient-overview,patient-appointments,patient-visit-action-bar,patient-helpers}.ts
- PREVENTION CLASS: LINT + TEST
- GUARD / TEST PATH: `tests/unit/expired-appointment-lifecycle.test.mjs`, `agent-workflows/_shared-skills/ast-rules/25-upcoming-selector-requires-temporal-check.yml`
- VERIFICATION OWNER: `npm run test:unit`, `npx tsc --noEmit`, `npm run lint`, `npx ast-grep test`

### BUG-2026-011 — Service Duration Edits Missed Later Appointment Overlaps
- STATUS: GUARDED
- ROOT CAUSE: Duration edits used 100/100/500-row appointment scans, while booking and rescheduling used only doctor/day locks; later appointments could be missed or race the edit.
- CANONICAL OWNER: src/server/clinic-db/scheduling.ts, src/server/clinic-db/catalog.ts, src/server/clinic-db/appointments.ts
- PREVENTION CLASS: TEST
- GUARD / TEST PATH: tests/integration/service-duration-integrity.test.mjs#service duration edit checks affected doctor-days past the first 100 rows, #service duration edit checks every affected row when many share a doctor-day, #service duration edit checks neighboring appointments past the first 500 rows, #concurrent duration edit and booking cannot create an overlap
- VERIFICATION OWNER: tests/integration/service-duration-integrity.test.mjs
- FIXED-BY REFERENCE: 55ebb62

### BUG-2026-010 — Browser Back Navigation Resurrects Stale Route Skeleton
- STATUS: RESOLVED
- ROOT CAUSE: `NavigationProgressProvider` in `src/components/shared/portal-navigation-context.tsx` derived `pendingTarget` from `pendingNav.startedAtUrl === currentFullHref`, so when forward navigation completed, `pendingTarget` became `null` without clearing `pendingNav` in state. Pressing browser Back (`popstate`) returned `currentFullHref` to `pendingNav.startedAtUrl`, resurrecting the skeleton until the 15s timeout or a full refresh.
- CANONICAL OWNER: src/components/shared/portal-navigation-context.tsx
- PREVENTION CLASS: RUNTIME_JOURNEY
- VERIFICATION OWNER: `npx tsc --noEmit`, `npm run lint`, `npm run test:unit`

### BUG-2026-009 — `/visit` Embedded Map Missing Red Pin & Opening District Instead of Clinic
- STATUS: GUARDED
- ROOT CAUSE: `src/features/public/contact-us.tsx` hardcoded `q=Nasr+City,+Cairo,+Egypt` with `&iwloc=&output=embed` on the Google Maps `<iframe>` while the external "Open in Google Maps" link used `Synapsys+Nasr+City+Cairo+Egypt`, causing the district-level embed to omit the red place marker and its internal "Open in Maps" button to open generic Nasr City. Also moved `/visit` contact, hours, emergency, and location info to `ClinicSettings.visitInfo` manageable from `/admin/settings`.
- CANONICAL OWNER: src/lib/visit-info.ts, src/features/public/contact-us.tsx, src/features/admin/admin-settings.tsx, src/server/clinic-db/catalog.ts, src/data/clinic-repository.ts
- PREVENTION CLASS: TEST
- GUARD / TEST PATH: tests/unit/medical-history-workflow.test.mjs#supports partial clinicSettingsSchema updates and rejects empty payloads
- VERIFICATION OWNER: `npx tsc --noEmit`, `npm run lint`, `npm run test:unit`, and browser visual check on `/visit` and `/admin/settings`

### BUG-2026-008 — Frozen Navigation Clicks Without Route Skeletons (`GUARD_ESCAPE` on `BUG-2026-006`)
- STATUS: GUARDED
- ROOT CAUSE: Despite `BUG-2026-006` adding `experimental.staleTimes` and sidebar `<Link prefetch>`, (1) only root `src/app/loading.tsx` existed—none of `(app)/`, `(app)/{admin,doctor,receptionist,patient}/`, `(app)/doctor/patients/`, `(app)/receptionist/patients/files/`, or `(site)/` had segment `loading.tsx` boundaries below shared layouts; (2) clickable queue/directory cards (`router.push`) and sidebar links lacked instant click-time transition state (`useLinkStatus`, `NavigationProgressProvider` + `PortalMainContent`, and hover/mount `router.prefetch`); (3) `/doctor/patients` and `/receptionist/patients/files` awaited dynamic `searchParams` on the server per `?patientId=` instead of sharing static App Shells + `useSearchParams()`; and (4) `src/lib/auth.ts` lacked `session.cookieCache`, forcing PostgreSQL `getSession` queries on every non-cached RSC navigation through `src/proxy.ts`.
- CANONICAL OWNER: src/components/shared/{portal-navigation-context,portal-route-skeleton,dashboard-sidebar}.tsx, src/app/(app)/{layout,loading}.tsx, src/app/(app)/{admin,doctor,receptionist,patient}/loading.tsx, src/app/(app)/doctor/patients/{page,loading}.tsx, src/app/(app)/receptionist/patients/files/{page,loading}.tsx, src/app/(site)/{layout,loading}.tsx, src/features/{admin,doctor,receptionist,patient}/*-layout-shell.tsx, src/lib/auth.ts
- PREVENTION CLASS: TEST
- GUARD / TEST PATH: tests/unit/patient-routing-and-pagination.test.mjs#provides instant navigation skeletons across portals, sidebar pending feedback, card prefetching, and auth cookieCache
- VERIFICATION OWNER: `npx tsc --noEmit`, `npm run lint`, `npm run test:unit`, `verify-gate.mjs`, `npm run build`, and Playwright click-to-skeleton timing check

### BUG-2026-007 — CTA Light-Mode Color Drift, Flush Card Bottoms, Slow Navigation, Doctor Chart Ergonomics & Patient Files
- STATUS: GUARDED
- ROOT CAUSE: `:root` `--primary`/`--action` lightness (`0.74`) drifted from dark navy `--brand-primary` (`0.25`) while `--action-hover` lacked lightness separation checks; `CardContent` (`src/components/ui/card.tsx`) omitted bottom padding (`pb-6`) for cards without `<CardFooter>`, leaving alerts and grid items flush against card borders; `next.config.ts` enabled `partialPrefetching: true` and CTA `<Link>` elements lacked `prefetch` + SWR chart caching; `ToggleGroupItem` in `/admin/services/new` lacked clear active background contrast and dashboard navbars used `LanguageCombobox` instead of the landing pill `LanguageToggleButton`; `/doctor/patients/[email]` combined long vertical sections, pricing fields, text-only tooth comboboxes, non-collapsible phases, and lacked uploaded patient file review.
- CANONICAL OWNER: src/app/globals.css, src/components/ui/card.tsx, next.config.ts, src/components/shared/{language-toggle-button,patient-files-manager,fdi-dental-chart,pagination-bar,dashboard-motion}.tsx, src/components/app-top-bar.tsx, src/features/admin/{service-preview-aside,admin-demo-gate}.tsx, src/features/doctor/{doctor-patient-chart,doctor-treatment-plan-editor}.tsx, src/features/patient/patient-intake-forms.tsx, src/features/receptionist/{receptionist-patients,receptionist-patient-files-page}.tsx, src/server/clinic-db/patient-files.ts, src/app/api/patient-files/**
- PREVENTION CLASS: LINT + TEST + VISUAL_AUDIT
- GUARD / TEST PATH: `_shared-skills/scripts/token-lint.mjs` (primary/brand/foreground OKLCH parity & contrast), `_shared-skills/scripts/lint-ui-architecture.mjs` (`partialPrefetching` / `staleTimes`), `_shared-skills/visual-audit.mjs` (`card-padding-clip`), `tests/unit/patient-files-validation.test.mjs`, `tests/unit/button-contrast-tokens.test.mjs`
- VERIFICATION OWNER: `npm run test:unit`, `npx tsc --noEmit`, `npx eslint`, `npm run build`, `_shared-skills/visual-audit.mjs`, and Playwright UI flow check

### BUG-2026-006 — Slow Sidebar Page Switching Across All Dashboards
- STATUS: GUARDED
- ROOT CAUSE: Next.js 16 defaulted `experimental.staleTimes.dynamic` to `0` (forcing a blocking `_rsc` server roundtrip + DB session check on every sidebar revisit), `DashboardSidebar` links omitted explicit `prefetch` / hover `router.prefetch`, and shared client loaders (`clinic-repository.ts`, `doctor-working-hours.tsx`, `receptionist-shared.tsx`, `calendar-google-sync.ts`) lacked TTL caching and in-flight deduplication — causing duplicate API fetches and full-page skeleton flashes on every tab switch.
- CANONICAL OWNER: next.config.ts, src/components/shared/dashboard-sidebar.tsx, src/data/clinic-repository.ts, src/components/shared/clinic-big-calendar/calendar-google-sync.ts, src/features/doctor/doctor-working-hours.tsx, src/features/receptionist/receptionist-shared.tsx
- PREVENTION CLASS: TEST
- GUARD / TEST PATH: tests/unit/sidebar-navigation-cache.test.mjs#clinic-repository hydration deduplicates within TTL and supports force/reset
- VERIFICATION OWNER: `npm run test:unit`, `npx tsc --noEmit`, `npx eslint`, Playwright multi-portal sidebar navigation timing benchmark

### BUG-2026-005 — DB-Created `/doctors/[id]` & `/services/[id]` 404 + Duplicate Navbar/Footer on `(site)` Not-Found
- STATUS: GUARDED
- ROOT CAUSE: `src/app/(site)/doctors/[id]/page.tsx` and `src/app/(site)/services/[id]/page.tsx` checked only the static `mock/catalog` arrays before calling `notFound()`, rejecting PostgreSQL-created doctors/services with HTTP 404, and `(site)/` lacked its own `not-found.tsx` so `src/app/not-found.tsx` rendered a second `<SiteNav />` + `<SiteFooter />` inside `(site)/layout.tsx` and triggered `style={{display:"none"}}` hydration warnings.
- CANONICAL OWNER: src/server/public-catalog.ts, src/app/(site)/doctors/[id]/page.tsx, src/app/(site)/services/[id]/page.tsx, src/app/(site)/not-found.tsx
- PREVENTION CLASS: TEST
- GUARD / TEST PATH: tests/unit/public-catalog-notfound.test.mjs
- VERIFICATION OWNER: `npm run test:unit`, `npx tsc --noEmit`, `CI=true npx eslint .`, `verify-gate.mjs --full`

### BUG-2026-004 — Admin Accounts Table Missing DB Accounts & Uneditable Non-Doctor/Renamed Accounts
- STATUS: GUARDED
- ROOT CAUSE: `clinic-repository.ts` never hydrated `accounts` from `GET /api/admin/accounts` (staying on static `demoAccounts` while `doctors` hydrated from `/api/clinic`), `getAccounts()` + `GET /api/admin/accounts` double-mapped rows via `toAccountDTO` (dropping `doctorProfile` fields and omitting `doctorId`), `AdminAccounts` `doctorMatch` omitted `doctorId`/`userId` matching, and non-doctor accounts had no edit route/form (`PATCH /api/admin/accounts/[id]` + `AccountForm`).
- CANONICAL OWNER: src/data/clinic-repository.ts, src/server/clinic-db/catalog.ts, src/lib/clinic-mappers.ts, src/features/admin/admin-accounts.tsx, src/features/admin/admin-catalog.tsx, src/app/api/admin/accounts/[id]/route.ts
- PREVENTION CLASS: TEST
- GUARD / TEST PATH: tests/unit/accounts-hydration.test.mjs#hydrateAccounts loads DB accounts and updateAccount patches snapshot state
- VERIFICATION OWNER: `npm run test:unit`, `npx tsc --noEmit`, `CI=true npx eslint .`, `verify-gate.mjs --full`

### BUG-2026-003 — Primary Button & History Category Chip Dark/Unreadable Hover State
- STATUS: GUARDED
- ROOT CAUSE: `Button` `variant="default"` (`src/components/ui/button.tsx`) and CTA links (`src/features/booking/booking-search-preview.tsx`) paired `bg-primary text-primary-foreground` with `hover:bg-brand-hover`, which stayed near-black in `:root` after Calm Luxury tokens changed `--primary` to sky blue (`src/app/globals.css`), turning hovered active buttons unreadable in light mode.
- CANONICAL OWNER: src/components/ui/button.tsx, src/features/booking/booking-search-preview.tsx, src/app/globals.css
- PREVENTION CLASS: TEST
- GUARD / TEST PATH: tests/unit/button-contrast-tokens.test.mjs#primary button hover contrast tokens
- VERIFICATION OWNER: `npm run test:unit` (`tests/unit/button-contrast-tokens.test.mjs`), `npx tsc --noEmit`
- FIXED-BY REFERENCE: `2489176` (`hover:bg-action-hover` pairing + OKLCH contrast/token regression test)
