# System-Wide shadcn/ui Migration — Audit & Remediation Record

**Repository:** `C:\Users\Drag\Projects\dental-template-1`  
**Original Audit Date:** 2026-11-18 (read-only baseline findings)  
**Remediation & Final Review Date:** 2026-11-18  
**Git Baseline:** `HEAD` = `2489176` (`fix(ui): repair primary button hover contrast, center login overlay, and sync history/checkup updates`)

> **Status Distinction:** Sections 1–5 preserve the original read-only audit record against the initial uncommitted migration. Sections 6–9 below distinguish **Historical Findings (Resolved in Remediation)** from **Currently Remaining Defects & Open Gaps** verified after the remediation pass.

---

## 1. Executive Summary (Original Audit + Remediation Outcome)

### Baseline & Attribution Limitation (Important)
All migration work exists in the **uncommitted working tree** against `HEAD` (`2489176`). There is **no dedicated pre-migration commit** isolating the shadcn/ui standardization from adjacent uncommitted work in the same working tree. Based on file timestamps (`14:35–16:21` on `2026-11-18`) and diff contents, `git diff HEAD` bundles **three distinct efforts**:

1. **System-wide shadcn/ui standardization (`~15:57–16:21`):** Creation of `src/components/shared/data-table.tsx`, RTL/token updates to `src/components/ui/*`, migration of 3 legacy raw HTML `<table>` views to `<DataTable>`, alignment of 3 billing `Table` consumers, and migration of eligible raw `<button>`, `<input>`, `<textarea>`, `<select>`, `<label>`, accordion, radio, checkbox, tab, alert, badge, card, and skeleton elements across ~45 files, plus `tests/unit/shadcn-standardization.test.mjs`.
2. **Destructive `HoldButton` enforcement (`~14:35–14:36`):** Updates to `AGENTS.md`, `doctor-care-section.tsx`, `doctor-treatment-plan-editor.tsx`, and creation of `tests/unit/destructive-hold-button.test.mjs`.
3. **Receptionist detail pages & billing queue split (`~15:57–16:11`):** New routes/APIs/components for `/receptionist/appointments/[id]` and `/receptionist/billing/[id]` (`src/lib/clinic-db.ts`, API routes, `receptionist-appointment-detail.tsx`, `receptionist-invoice-detail.tsx`, `receptionist-history.tsx`, `receptionist-billing.tsx`, `receptionist-shared.tsx`, i18n dictionaries, and integration tests).

Where changes overlap in shared files (notably `receptionist-billing.tsx`, `receptionist-history.tsx`, `receptionist-shared.tsx`, and `STATE.md`), this audit distinguishes verified shadcn/ui standardization changes from adjacent feature/policy changes.

### Overall Assessment
The migration achieves broad primitive consistency across forms, tables, and loading states without adding new npm dependencies (`@base-ui/react`, `lucide-react`, `tw-animate-css`, and `src/components/ui/*` were already installed prior to `HEAD`). Static gates (`tsc --noEmit`, ESLint, `token-lint.mjs`, `lint-ui-architecture.mjs`) and all 53 non-DB unit/i18n/repository tests pass.

However, the audit identified **one concrete functional regression**, **several accessibility and semantic defects**, **unexercised `DataTable` abstractions**, and **incomplete/inconsistent migrations**:

- **Broken status filter in `receptionist-billing.tsx`:** `filteredInvoices` hardcodes `if (inv.status !== "balance_due") return false;` and ignores `statusFilter`, rendering the visible `AppCombobox` status filter (`all` / `balance_due` / `paid`) non-functional.
- **Unexercised `DataTable` `pagination` prop:** Zero consumers pass `pagination`; its client-side-only slice, uninterpolated `pageOf` label, and lack of `pageSize <= 0` guard have never been exercised.
- **Mobile sorting gap in `admin-accounts.tsx`:** `DataTable` renders sort controls only in desktop `<th>` headers (`hidden xl:block`); unlike `admin-appointments.tsx` and `appointment-history-view.tsx`, `admin-accounts.tsx` provides no sort UI below `1280px`.
- **WAI-ARIA `Tabs` without `TabsContent`:** `admin-demo-gate.tsx` and `service-form.tsx` use `<Tabs>`/`<TabsList>`/`<TabsTrigger>` solely as pill toggles without `<TabsContent>`, producing `role="tab"` controls without owned `tabpanel` elements.
- **Remaining unmigrated/broken controls:** Notably a hand-rolled `motion.button` fake checkbox list in `patient-care-billing.tsx:265` lacking `aria-checked`/`aria-pressed`, raw `<button>` overlays/collapsibles in `admin-demo-gate.tsx` and `service-form.tsx`, and unassociated `<Label>` elements in `service-form.tsx`.
- **Shallow guard test:** `tests/unit/shadcn-standardization.test.mjs` asserts only 3 regex rules (`<table`, `<select`, `table.tsx` `text-start`) and includes zero runtime tests for `DataTable` sorting, pagination, skeletons, or empty states.

---

## 2. Git Diff Statistics and Changed-File Inventory

### Aggregate Diff Summary (`git diff HEAD` + Untracked Files)
- **Modified tracked files:** `58` (`+2,111` insertions, `-1,490` deletions)
- **Created untracked files:** `8` (`1,538` total lines)
- **Deleted files:** `0` (`git diff --diff-filter=D --name-only HEAD` returned empty)

### Complete Inventory of Modified Files (58)

#### A. UI Primitives, Styles, and Core Shared Components (15 files)
| File | `+ / -` | Role in Diff |
| --- | --- | --- |
| `src/app/globals.css` | `+0 / -15` | Removed obsolete `.faq-answer` CSS after `BookingFaq` migrated to `Accordion` |
| `src/components/ui/accordion.tsx` | `+1 / -1` | RTL fix (`text-left` → `text-start`, `ml-auto` → `ms-auto`), `min-h-11`, `items-center gap-4` |
| `src/components/ui/alert.tsx` | `+2 / -2` | RTL fix (`text-left` → `text-start`, `pr-18` → `pe-18`, `right-2` → `end-2`) |
| `src/components/ui/dialog.tsx` | `+1 / -1` | RTL fix on close button (`right-2` → `end-2`) |
| `src/components/ui/progress.tsx` | `+1 / -1` | RTL fix (`ml-auto` → `ms-auto`) |
| `src/components/ui/table.tsx` | `+2 / -2` | RTL fix (`text-left` → `text-start`, `pr-0` → `pe-0`) + typography/padding normalization |
| `src/components/ui/textarea.tsx` | `+1 / -1` | Aligned height/radius/background/focus tokens with `src/components/ui/input.tsx` |
| `src/components/not-found-body.tsx` | `+20 / -1` | Replaced `<section className="surface">` + `<Link>` with `<Card>` + `buttonVariants` |
| `src/components/shared/appointment-history-view.tsx` | `+437 / -360` | Migrated raw `<table>` to `<DataTable>`, KPI cards to `<Card>`, search/filters to `<Label>`/`<Button>`/`<Badge>`, added collapsible `filtersOpen` panel & `compactTable` prop |
| `src/components/shared/clinic-big-calendar.tsx` | `+8 / -5` | Replaced `<label>`/`<button>` clear-search icon in filter bar with `<Label>`/`<Button>` |
| `src/components/shared/dashboard-sidebar.tsx` | `+16 / -9` | Replaced collapse toggle & sign-out `<button>`s with `<Button>` |
| `src/components/shared/signature-pad.tsx` | `+3 / -2` | Replaced `<label>` with `<Label>` |
| `src/components/shared/theme-toggle.tsx` | `+17 / -3` | Replaced `<button>` with `<Button variant="outline" size="icon">` |
| `src/components/site-footer.tsx` | `+10 / -9` | Replaced `animate-pulse` fallback `<div>`s with `<Skeleton>` |
| `src/components/site-nav-interactive.tsx` | `+32 / -15` | Replaced navbar `<button>`s and `<Link>` CTAs with `<Button>` / `buttonVariants` (left mega-menu items as raw `<button>`) |

*(Note: 15 files above including `globals.css`, `not-found-body.tsx`, `site-footer.tsx`, and `site-nav-interactive.tsx`.)*

#### B. Feature Modules — shadcn/ui Migrations (32 files)
| File | `+ / -` | Summary of Changes |
| --- | --- | --- |
| `src/features/admin/admin-account-creator.tsx` | `+73 / -70` | `RadioGroup`, `Checkbox`, `Input`, `Textarea`, `Label`; removed `field`/`labelClass` |
| `src/features/admin/admin-accounts.tsx` | `+195 / -222` | Raw `<table>` → `<DataTable>` with sorting; role pills → `<Button>`; search → `<Input>`/`<Label>`/`<Button>` |
| `src/features/admin/admin-appointments.tsx` | `+191 / -174` | Raw `<table>` → `<DataTable>` with sorting; search → `<Input>`/`<Label>`/`<Button>` |
| `src/features/admin/admin-catalog.tsx` | `+29 / -39` | Search/clear/category pills/tag spans → `<Input>`, `<Button>`, `<Badge>` |
| `src/features/admin/admin-demo-gate.tsx` | `+25 / -36` | Mobile mode switcher → `<Tabs>`; footer text toggles → `<Button variant="link">` |
| `src/features/admin/admin-overview.tsx` | `+9 / -4` | Simulation notice `<motion.p>` → `<Alert>` + `<AlertDescription>` |
| `src/features/admin/admin-settings.tsx` | `+25 / -15` | Error/success `<motion.p>` notices → `<Alert>` + `<AlertDescription>` |
| `src/features/admin/admin-ui.tsx` | `+8 / -5` | Removed `field` and `labelClass` constants; `Status` uses `<Badge>` + `getAppointmentStatusBadgeClass` |
| `src/features/admin/doctor-form.tsx` | `+40 / -39` | Inputs/textareas/labels/count badge → `<Input>`, `<Textarea>`, `<Label>`, `<Badge>`, `<Button>` |
| `src/features/admin/doctor-profile-fields.tsx` | `+40 / -37` | Preset buttons/inputs/textarea/labels → `<Button>`, `<Input>`, `<Textarea>`, `<Label>` |
| `src/features/admin/service-form.tsx` | `+105 / -112` | `RadioGroup`, `Input`, `Textarea`, `Label`, `Button`, `Badge`, `Alert`, `Tabs` |
| `src/features/booking-flow/booking-flow.tsx` | `+35 / -31` | Progress/date/time `<button>`s → `<Button>`; `<label>`/`<input>` → `<Label>`/`<Input>` |
| `src/features/booking/booking-faq.tsx` | `+21 / -32` | Custom accordion state + `.faq-answer` → `<Card>` + `<Accordion>` |
| `src/features/booking/booking-search-preview.tsx` | `+2 / -1` | Continue `<Link>` → `buttonVariants({ variant: "default" })` |
| `src/features/booking/landing-doctors.tsx` | `+9 / -4` | Show-all `<button>` & book `<Link>` → `<Button>` / `buttonVariants` |
| `src/features/doctor/doctor-overview.tsx` | `+3 / -2` | `animate-pulse` divs → `<Skeleton>` |
| `src/features/doctor/doctor-schedule.tsx` | `+2 / -1` | `animate-pulse` div → `<Skeleton>` |
| `src/features/doctor/doctor-working-hours.tsx` | `+8 / -5` | `animate-pulse` div → `<Skeleton>`; also hides `consentSigned` alert badge when true |
| `src/features/patient/patient-appointments.tsx` | `+5 / -4` | Raw `<label>` → `<Label>` |
| `src/features/patient/patient-care-billing.tsx` | `+13 / -16` | Loading cards/fallbacks → `<Skeleton>`; billing table cells → `tabular-nums`; payment `<label>` → `<Label>` |
| `src/features/patient/patient-intake-forms.tsx` | `+14 / -17` | Stepper/condition/allergy `<button>`s → `<Button>` |
| `src/features/patient/patient-overview.tsx` | `+8 / -4` | Loading blocks → `<Skeleton>`; Pay Now `<Link>` → `buttonVariants({ variant: "destructive" })` |
| `src/features/patient/patient-treatment-plan.tsx` | `+16 / -15` | Loading card → `<Skeleton>`; phase date/time `<button>`s → `<Button>` |
| `src/features/public/contact-us.tsx` | `+65 / -49` | Form container → `<Card>`; `<select>` → `<AppCombobox>`; `<input>`/`<textarea>`/`<button>`/`<label>` → shadcn |
| `src/features/public/service-directory.tsx` | `+22 / -18` | Eyebrow/category tabs/empty surface → `<Badge>`, `<Button>`, `<Card>` |
| `src/features/receptionist/receptionist-invoice-dialog.tsx` | `+10 / -7` | Payment `<label>` → `<Label>`; void confirm → `<HoldButton>` |
| `src/features/receptionist/receptionist-overview.tsx` | `+3 / -2` | `animate-pulse` divs → `<Skeleton>` |
| `src/features/receptionist/receptionist-patients.tsx` | `+3 / -2` | `animate-pulse` divs → `<Skeleton>` |
| `src/features/receptionist/receptionist-schedule.tsx` | `+2 / -1` | `animate-pulse` div → `<Skeleton>` |
| `src/features/receptionist/receptionist-billing.tsx` | `+72 / -50` | **Mixed:** `<Skeleton>`/`<Label>`/`tabular-nums` + detail `<Link>` + `HistoryLink` + **regression in `filteredInvoices`** |
| `src/features/receptionist/receptionist-history.tsx` | `+222 / -23` | **Mixed:** Added closed-invoice `<DataTable>` section (`#invoice-history`) & `compactTable` prop |
| `src/features/receptionist/receptionist-shared.tsx` | `+59 / -9` | **Mixed:** Added detail fetchers + `<HoldButton>` cancel + hid `consentSigned` badge |

*(Note: 32 feature files above + 15 UI/shared/footer/nav/css = 47 files. Remaining 11 modified files below are non-shadcn or docs/i18n/backend/tests.)*

#### C. Adjacent / Non-shadcn Uncommitted Changes in `git diff HEAD` (11 files)
| File | `+ / -` | Nature of Change |
| --- | --- | --- |
| `AGENTS.md` | `+1 / -0` | Added `HoldButton` requirement for destructive actions |
| `STATE.md` | `+6 / -0` | Added `System-Wide shadcn/ui Standardization` status section |
| `src/features/doctor/doctor-care-section.tsx` | `+9 / -6` | Replaced remove-prescription `<Button variant="destructive">` with `<HoldButton>` |
| `src/features/doctor/doctor-treatment-plan-editor.tsx` | `+10 / -8` | Replaced remove-phase `<Button variant="destructive">` with `<HoldButton>` |
| `src/i18n/dictionaries/en.ts` | `+1 / -0` | Added `calendarFilters.filtersLabel: "Filters"` (used by `AppointmentHistoryView`) |
| `src/i18n/dictionaries/ar.ts` | `+1 / -0` | Added `calendarFilters.filtersLabel: "تصفية"` |
| `src/i18n/dictionaries/receptionist-en.ts` | `+42 / -0` | Copy for receptionist appointment/invoice detail pages & invoice history |
| `src/i18n/dictionaries/receptionist-ar.ts` | `+42 / -0` | Arabic copy for receptionist detail pages & invoice history |
| `src/lib/clinic-db.ts` | `+48 / -0` | Added `getReceptionistAppointmentById` and `getReceptionistInvoiceById` |
| `src/app/api/receptionist/billing/[id]/route.ts` | `+22 / -2` | Added `GET` handler for single invoice detail |
| `tests/integration/api-doctor-receptionist.test.mjs` | `+44 / -1` | Authz + integration tests for the two new receptionist detail `GET` endpoints |

### Created Untracked Files (8 files)
| File | Lines | Category |
| --- | --- | --- |
| `src/components/shared/data-table.tsx` | 285 | **shadcn migration:** Shared `<DataTable>` component |
| `tests/unit/shadcn-standardization.test.mjs` | 73 | **shadcn migration:** Static regex guard test |
| `tests/unit/destructive-hold-button.test.mjs` | 54 | **Policy guard:** Static regex test requiring `HoldButton` |
| `src/app/(app)/receptionist/appointments/[id]/page.tsx` | 21 | **Adjacent feature:** Appointment detail page route |
| `src/app/(app)/receptionist/billing/[id]/page.tsx` | 21 | **Adjacent feature:** Invoice detail page route |
| `src/app/api/receptionist/appointments/[id]/route.ts` | 25 | **Adjacent feature:** Appointment detail `GET` API |
| `src/features/receptionist/receptionist-appointment-detail.tsx` | 512 | **Adjacent feature:** Appointment detail UI (uses shadcn `Card`, `Badge`, `Button`, `Skeleton`) |
| `src/features/receptionist/receptionist-invoice-detail.tsx` | 547 | **Adjacent feature:** Invoice detail UI (uses shadcn `Table`, `Card`, `Badge`, `Button`, `Skeleton`) |

---

## 3. Shared Component Architecture and Implementation Details

### Configuration & Primitive Baseline (`components.json`)
`components.json` configures shadcn/ui on **`base-nova`** (`@base-ui/react` ^1.9.0, `lucide` icons, Tailwind CSS v4, CSS variables enabled, **`"rtl": false`**). Because `rtl` is `false` in `components.json`, generated primitives initially contained LTR-hardcoded physical utilities (`text-left`, `ml-auto`, `right-2`, `pr-*`, `pl-*`), requiring manual RTL fixes in this migration.

### Primitive Patches (`src/components/ui/`)
1. **`src/components/ui/table.tsx`:**
   - `Table` wraps `<table>` in `<div data-slot="table-container" className="relative w-full overflow-x-auto">`.
   - `TableHead` updated from `h-10 px-2 text-left ... text-foreground [&:has([role=checkbox])]:pr-0` to `h-10 px-3 text-start align-middle text-xs font-medium uppercase tracking-wide whitespace-nowrap text-muted-foreground [&:has([role=checkbox])]:pe-0`.
   - `TableCell` updated from `p-2 ... pr-0` to `px-3 py-3.5 align-middle whitespace-nowrap [&:has([role=checkbox])]:pe-0`.
2. **`src/components/ui/accordion.tsx`:**
   - Uses `@base-ui/react/accordion`.
   - `AccordionTrigger` updated to `min-h-11 ... items-center justify-between gap-4 ... text-start ... **:data-[slot=accordion-trigger-icon]:ms-auto` (fixing RTL alignment and 44px touch target).
   - `AccordionContent` uses `data-open:animate-accordion-down data-closed:animate-accordion-up` (provided by `tw-animate-css` imported in `src/app/globals.css`).
3. **`src/components/ui/dialog.tsx`, `alert.tsx`, `progress.tsx`:**
   - Replaced `right-2`, `pr-18`, `text-left`, `ml-auto` with `end-2`, `pe-18`, `text-start`, `ms-auto`.
4. **`src/components/ui/textarea.tsx`:**
   - Aligned visual tokens with `src/components/ui/input.tsx`: `min-h-20 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground shadow-xs ... placeholder:text-muted-foreground/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`.
5. **Unpatched physical classes remaining in `ui/`:**
   - `src/components/ui/button.tsx` (lines 24–26): `has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2` (and `pr-1.5`/`pl-1.5` in `xs`/`sm`). Also base class includes `min-h-11 min-w-11` while `size="icon-sm"` sets `size-7` (overridden by `min-h-11 min-w-11` to 44×44px).
   - `src/components/ui/tabs.tsx` (lines 60, 63): `has-data-[icon=inline-end]:pr-1 has-data-[icon=inline-start]:pl-1` and `group-data-vertical/tabs:after:-right-1`. Also `TabsList` defaults horizontal height to `h-8`, requiring callers (`admin-demo-gate.tsx`, `service-form.tsx`) to override with `h-auto` for `min-h-11` triggers.

### New Shared Table Component (`src/components/shared/data-table.tsx`)
`DataTable<T>` (285 lines) composes `@/components/ui/table`, `@/components/ui/button`, and `@/components/ui/skeleton`:
- **Typed columns (`DataTableColumn<T>`):** `id`, `header`, `cell(row, index)`, optional `headerClassName`, `cellClassName`, `align?: "start" | "end"`, `numeric?: boolean` (adds `tabular-nums`), and `sortKey?: string`.
- **Responsive Dual-View Rendering:** Accepts `renderMobileCard?: (row, index) => ReactNode` and `desktopBreakpoint?: "always" | "md" | "lg" | "xl"` (defaults to `"xl"` when `renderMobileCard` is provided, else `"always"`). Uses `DESKTOP_VISIBILITY` (`hidden <bp>:block`) and `MOBILE_VISIBILITY` (`grid min-w-0 gap-3 <bp>:hidden`).
- **Sorting:** Controlled via `sort?: DataTableSort | null` and `onSortChange?: (next: DataTableSort) => void`. When `col.sortKey && onSortChange` are both present, `TableHead` sets `aria-sort="ascending" | "descending" | "none"` and renders a `<Button variant="ghost" size="sm">` toggling `asc` ↔ `desc` (new column starts `"asc"`).
- **Loading & Empty States:** `loading={true}` renders `Math.min(loadingRows, 3)` mobile `<Skeleton>` cards and `loadingRows` (default 4) desktop skeleton rows. When `!loading && data.length === 0 && emptyState`, returns `emptyState` directly without table chrome.
- **Pagination:** Optional `pagination?: { page, pageSize, onPageChange, labels: { previous, next, pageOf } }` slices `data` client-side and renders Previous/Next `<Button variant="outline" size="sm">` controls with RTL-flipped chevrons (`rtl:rotate-180`).

### Other Key Shared Primitives
- **`AppCombobox` (`src/components/ui/combobox.tsx`):** Wraps `@base-ui/react/combobox` with built-in `<label>`, `min-h-11`, `readOnly` support, and portal popup (`z-[70]`). Unchanged in this diff; all remaining raw `<select>` elements were migrated to it.
- **`Skeleton` (`src/components/ui/skeleton.tsx`):** Renders `<div data-slot="skeleton">` with `bg-muted/80 animate-pulse motion-reduce:animate-none` and `.skeleton-glow` shimmer (disabled under `prefers-reduced-motion: reduce` in `globals.css`).
- **`HoldButton` (`src/components/ui/hold-button.tsx` → `src/components/kokonutui/hold-button.tsx`):** Custom `motion/react` hold-to-confirm `<button>` (not a shadcn primitive) used for destructive actions.

---

## 4. Representative Before / After Code

### 4.1 Raw HTML `<table>` → `<DataTable>` (`src/features/admin/admin-accounts.tsx`)
**Before (raw `<table>` + custom animated `motion.tr` + separate mobile loop):**
```tsx
// Before (admin-accounts.tsx, removed lines ~390-470)
<div role="region" aria-label={t.admin.accounts.tableLabel} tabIndex={0} className="hidden min-w-0 overflow-x-auto ... xl:block">
  <table className="w-full min-w-[900px] table-fixed border-collapse text-start text-sm">
    <thead>
      <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
        <th scope="col" className="w-[28%] px-3 py-3 font-medium text-start">{t.admin.accounts.columns[0]}</th>
        ...
      </tr>
    </thead>
    <tbody className="divide-y divide-border">
      {filteredAccounts.map((account, index) => (
        <motion.tr key={account.id} ...>
          <td className="px-3 py-4">...</td>
        </motion.tr>
      ))}
    </tbody>
  </table>
</div>
```
**After (`DataTable` column definitions + `renderMobileCard`):**
```tsx
// After (src/features/admin/admin-accounts.tsx)
const columns = useMemo<DataTableColumn<Account>[]>(() => [
  {
    id: "account",
    header: t.admin.accounts.columns[0],
    sortKey: "name",
    headerClassName: "w-[28%]",
    cell: (account) => ( /* avatar + name + id */ ),
  },
  // ... role (sortKey: "role"), email, contact, status (sortKey: "status"), actions (align: "end")
], [t.admin.accounts.columns, t.admin.accounts.editProfile, doctorMatch]);

<DataTable
  ariaLabel={t.admin.accounts.tableLabel}
  columns={columns}
  data={filteredAccounts}
  getRowId={(account) => account.id}
  tableClassName="min-w-[900px] table-fixed"
  sort={sort}
  onSortChange={setSort}
  emptyState={<Empty>{t.admin.accounts.empty}</Empty>}
  renderMobileCard={(account, index) => (
    <motion.article key={account.id} ...>...</motion.article>
  )}
/>
```

### 4.2 Custom CSS Accordion → shadcn `<Accordion>` (`src/features/booking/booking-faq.tsx`)
**Before (local `openIndex` state + `.faq-answer` grid-row CSS in `globals.css`):**
```tsx
// Before (booking-faq.tsx)
<button aria-controls={answerId} aria-expanded={isOpen} onClick={() => setOpenIndex(isOpen ? null : index)} type="button">
  <span>{question}</span>
  <Plus className={...} />
</button>
<div className="faq-answer" aria-hidden={!isOpen} data-open={isOpen} id={answerId}>
  <div className="faq-answer-inner"><p>{answer}</p></div>
</div>
```
**After (`Card` + `Accordion`):**
```tsx
// After (src/features/booking/booking-faq.tsx)
<Card className="overflow-hidden rounded-2xl px-5 py-0 shadow-xs sm:px-7" data-reveal="card">
  <Accordion>
    {t.landing.faq.items.map(({ question, answer }) => (
      <AccordionItem key={question} value={question} className="border-border">
        <AccordionTrigger className="min-h-14 cursor-pointer py-4 text-sm font-semibold text-foreground hover:no-underline sm:text-base">
          {question}
        </AccordionTrigger>
        <AccordionContent className="pb-5 pe-6 text-sm leading-relaxed text-muted-foreground">
          {answer}
        </AccordionContent>
      </AccordionItem>
    ))}
  </Accordion>
</Card>
```

### 4.3 Raw Form Controls (`<select>`, `<input>`, `<label>`, `role="radiogroup"`) → shadcn Primitives
**Before (`src/features/public/contact-us.tsx`):**
```tsx
<div>
  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
    Area of Interest / Service
  </label>
  <select
    value={formData.department}
    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
    className="mt-1.5 w-full min-h-11 rounded-xl border border-brand-border bg-background px-4 py-2.5 text-sm ..."
  >
    <option value="General Consultation">General Check-up & Consultation</option>
    ...
  </select>
</div>
```
**After (`src/features/public/contact-us.tsx`):**
```tsx
<AppCombobox
  label="Area of Interest / Service"
  options={DEPARTMENT_OPTIONS}
  value={formData.department}
  onValueChange={(val) => setFormData({ ...formData, department: val || "General Consultation" })}
  readOnly
/>
```
And in `src/features/admin/admin-account-creator.tsx`, custom `<motion.button role="radio">` cards and `<input type="checkbox">` were replaced with `<RadioGroup>` + `<RadioGroupItem>` inside `<Label htmlFor={radioId}>`, and `<Checkbox>` inside `<Label htmlFor={checkboxId}>`.

### 4.4 Custom Notices & Pulse Loaders → `<Alert>` & `<Skeleton>`
In `src/features/admin/admin-settings.tsx`, status `<motion.p role="alert">` / `<motion.p aria-live="polite">` blocks became `<Alert variant="destructive">` / `<Alert role="status" aria-live="polite">` wrapping `<AlertDescription>`. Across `patient-overview.tsx`, `doctor-overview.tsx`, `doctor-schedule.tsx`, `receptionist-overview.tsx`, `receptionist-patients.tsx`, `receptionist-schedule.tsx`, and `site-footer.tsx`, `animate-pulse` placeholder `<div>`s became `<Skeleton>`.

---

## 5. Complete Table Migration Analysis

### Inventory of All Table Surfaces in `src/`
There are **7 active table surfaces** across the application (4 using `<DataTable>`, 3 using `@/components/ui/table` directly; `src/components/emails/*` is excluded as email HTML):

| Consumer File & Routes | Wrapper | Sorting | Filtering | Pagination | Mobile Presentation | Loading / Empty |
| --- | --- | --- | --- | --- | --- | --- |
| `src/components/shared/appointment-history-view.tsx` (`/admin/history`, `/doctor/history`, `/patient/history`, `/receptionist/history`) | `<DataTable>` | `sort={{ key: "dateTime", direction: sortOrder === "newest" ? "desc" : "asc" }}`; synced with `sortOrder` `AppCombobox` inside `filtersOpen` | Search `<Input>`, collapsible `filtersOpen` panel (`account`, `phone`, `doctor`, `category`, `sortOrder`), quick status chips, clear button | **None** | `renderMobileCard` (`xl` breakpoint) | `loading={loading}` (DataTable skeletons) + custom dashed `emptyState` |
| `src/features/admin/admin-accounts.tsx` (`/admin/accounts`) | `<DataTable>` | Local `sort: DataTableSort \| null` on `name`, `role`, `status` via `localeCompare` | Search `<Input>`, `roleFilter` `AppCombobox` + pill `<Button>`s, `statusFilter` `AppCombobox` | **None** | `renderMobileCard` (`xl` breakpoint) — **no sort UI on `< xl`** | `loading` omitted; `<Empty>` |
| `src/features/admin/admin-appointments.tsx` (`/admin/appointments`) | `<DataTable>` | `sort={{ key: sort, direction: sortDir }}` on `patient`, `date`; also `AppCombobox` for `sort` (`date`/`patient`) | Search `<Input>`, `status` `AppCombobox` | **None** | `renderMobileCard` (`xl` breakpoint); mobile sort key via `AppCombobox` only | `loading` omitted; `<Empty>` |
| `src/features/receptionist/receptionist-history.tsx` (`/receptionist/history#invoice-history`) | `<DataTable>` | **None** (no `sortKey` on columns) | Pre-filtered in effect (`inv.status !== "balance_due"`) | **None** | `renderMobileCard` (`lg` breakpoint) | `loading={loading}` + dashed `emptyState` |
| `src/features/patient/patient-care-billing.tsx` (`/patient/billing`) | `<Table>` (`ui/table`) | None | None | None | Same 3-col `<Table>` inside each invoice `<Card>` | Page-level `<Skeleton>` |
| `src/features/receptionist/receptionist-billing.tsx` (`/receptionist/billing`) | `<Table>` (`ui/table`) | None | Email search `<Input>` + **broken `statusFilter` `AppCombobox`** | None | Same 3-col `<Table>` inside each invoice `<Card>` | Page-level `<Skeleton>` |
| `src/features/receptionist/receptionist-invoice-detail.tsx` (`/receptionist/billing/[id]`) | `<Table>` (`ui/table`) | None | N/A (single invoice) | None | Same 3-col `<Table>` wrapped in extra `<div className="overflow-x-auto">` | Page-level `<Skeleton>` |

### State Management & Architectural Critique of `DataTable`
1. **Unexercised `pagination` prop (YAGNI / untested code):** `DataTable` implements `DataTablePagination` (`src/components/shared/data-table.tsx:34-43, 98-104, 253-281`), yet **zero** consumers pass `pagination`. Furthermore:
   - `data.slice((safePage - 1) * pageSize, safePage * pageSize)` assumes all rows are already loaded in memory (`totalItems = data.length`), making it incompatible with server-side pagination without API changes.
   - Line 255 renders `{pagination.labels.pageOf}` literally without interpolating `safePage` or `totalPages`.
   - If `pageSize <= 0` is passed, `Math.ceil(totalItems / pageSize)` evaluates to `Infinity` or `NaN`.
2. **Direct `<Table>` usage for invoice line items is justified, except for one wrapper redundancy:** Each invoice card in `patient-care-billing.tsx`, `receptionist-billing.tsx`, and `receptionist-invoice-detail.tsx` renders a compact 3-column table (`Procedure`, `Tooth`, `Fee`) with a 3-row `<TableFooter>` (`Total`, `Paid`, `Balance Due`). Using `<Table>` directly instead of `<DataTable>` avoids unnecessary column/mobile-card boilerplate for small 3-column summary tables. However, `receptionist-invoice-detail.tsx:470` wraps `<Table>` in `<div className="overflow-x-auto">`, duplicating the `overflow-x-auto` container already rendered by `<Table>` in `src/components/ui/table.tsx:11`.
3. **Desktop-only sorting vs. mobile cards:** Because `DataTable` puts sort triggers exclusively inside `<TableHead>` (hidden below `desktopBreakpoint`), any `<DataTable>` consumer without an external sort control loses sorting completely on mobile/tablet (`admin-accounts.tsx`).

---

## 6. Historical Audit Findings vs. Current Remediation Status

### Summary of Original Findings (1–12): All Resolved Except Working-Tree Commit Split

| # | Severity | Historical Finding | Current Status | Resolution / Evidence |
| --- | --- | --- | --- | --- |
| 1 | High | Dead `statusFilter` in `src/features/receptionist/receptionist-billing.tsx` (`balance_due` hardcoded, combobox had no effect) | **Resolved** | Removed dead `statusFilter` state/combobox while keeping billing as the active unpaid queue (`filterActiveBillingInvoices` / `filterClosedHistoryInvoices` in `src/lib/clinic-view-filters.ts`, verified by unit + Playwright checks). |
| 2 | Medium | Unmigrated fake `<motion.button>` post-op checklist lacking ARIA state (`src/features/patient/patient-care-billing.tsx`) | **Resolved** | Migrated to `<Checkbox>` + `<Label htmlFor={...}>` with preserved strike-through/opacity styling; verified interactive toggle in Playwright. |
| 3 | Medium | WAI-ARIA `<Tabs>` without `<TabsContent>` (`admin-demo-gate.tsx`, `service-form.tsx`) | **Resolved** | Replaced panel-less `<Tabs>` with `<ToggleGroup>` + `<ToggleGroupItem>`; added `inert` to hidden `/login` panels and `<TabsContent>` panels to `patient-appointments.tsx`. Verified via unit source invariant + Playwright. |
| 4 | Medium | Unassociated `<Label>` elements without `htmlFor` (`service-form.tsx`, billing/intake forms) | **Resolved** | Associated `<Label htmlFor=...>` across `service-form.tsx` and remaining forms (converting section headings to `<span>`); enforced across `src/` by `tests/unit/shadcn-standardization.test.mjs`. |
| 5 | Medium | `admin-appointments.tsx` sort `AppCombobox` missing `readOnly` & inconsistent direction handling / header focus loss | **Resolved** | Made sort `AppCombobox` `readOnly`, reset `sortDir` to `"asc"` on field switch, added explicit sort-direction toggle `<Button>`, and removed `${sort}` from `<motion.div key>` so focus stays on sorted headers. |
| 6 | Medium | Mobile/tablet sorting inaccessible in `src/features/admin/admin-accounts.tsx` | **Resolved** | Added `xl:hidden` `AppCombobox` sort selector (`name`/`role`/`status`) + direction toggle `<Button>` via `filterAndSortAccounts` (`src/lib/clinic-view-filters.ts`). Verified at `375x667` in Playwright. |
| 7 | Medium | `<Skeleton>` Suspenses missing `role="status"` / screen-reader loading announcements | **Resolved** | Added optional `label` (`role="status"`, `aria-busy="true"`, `aria-live="polite"`, `.sr-only`) to `ui/skeleton.tsx` and restored accessible announcements in `patient-care-billing.tsx`, `receptionist-billing.tsx`, `receptionist-invoice-detail.tsx`, `receptionist-appointment-detail.tsx`, `doctor/*`, and `receptionist/*`. |
| 8 | Medium | `DataTable` loading/loaded wrapper mismatch, nested `overflow-x-auto`, unkeyed mobile card wrapper, unused `pagination` | **Resolved** | Removed unused `DataTablePagination` (`pagination`) per YAGNI, standardized loading/loaded/empty regions (`role="status"`, `role="region"`), keyed `<Fragment key={getRowId(row)}>`, added `containerClassName`/`containerProps` on `ui/table.tsx` so only one `overflow-x-auto` exists, and removed redundant `overflow-x-auto` in `receptionist-invoice-detail.tsx`. |
| 9 | Low | Contradictory `Button` sizes (`h-6..h-9`/`size-6..size-9` overridden by base `min-h-11 min-w-11`) & dense desktop check | **Resolved** | Aligned `ui/button.tsx` variants (`min-h-11`/`size-11`/`min-h-12`/`size-12`) with the project `44px` touch-target contract (`DESIGN.md`); verified zero button overlaps, clipping, or horizontal overflow across dense desktop routes (`/admin/services`, `/doctor/schedule`, `/receptionist/overview`, `/admin/accounts`, `/admin/appointments`). |
| 10 | Low | `"rtl": false` in `components.json` & remaining physical directional utilities in `src/components/ui/` | **Resolved** | Enabled `"rtl": true` in `components.json`, wrapped `LocaleProvider` in Base UI `DirectionProvider`, updated `avatar.tsx`, `button.tsx`, `switch.tsx`, `table.tsx`, `tabs.tsx`, `toggle.tsx`, `toggle-group.tsx` to logical CSS (`ps-`/`pe-`/`end-`/RTL switch thumb transform) + Tailwind v4 `data-[orientation=...]`, and added `min-w-0` to `Tabs`/`TabsContent`. |
| 11 | Low | Shallow regex-only guard test (`tests/unit/shadcn-standardization.test.mjs`) | **Resolved** | Expanded `tests/unit/shadcn-standardization.test.mjs` with SSR behavioral assertions (`DataTable`, `ToggleGroup`, `Tabs`, `Checkbox`, `Skeleton`, `LocaleProvider` RTL, `filterActiveBillingInvoices`/`filterClosedHistoryInvoices`/`filterAndSortAccounts`/`filterAndSortAppointments`) and preserved Playwright E2E + structural `axe-core` checks in `tests/e2e/shadcn-remediation.test.mjs` (`npm run test:e2e`). |
| 12 | Low | Mixed uncommitted working tree (`HoldButton`, receptionist detail split, shadcn standardization) | **Open (Pending User Approval)** | Changes remain intentionally uncommitted and separated into 3 reviewable commit groups in **Section 9**. |

### Accessibility Remediation Pass (Resolved vs. Remaining Gaps)

- **Resolved Pre-Existing `axe-core` WCAG Findings (verified via `AXE_STRICT=1` across 14 public/portal routes):**
  - **Color contrast (`>= 4.5:1`):** Added semantic `--brand-link` token (`oklch(0.47 0.12 235)` light / `oklch(0.76 0.11 230)` dark) in `src/app/globals.css` for readable sky-hue links (`ui/button.tsx` `link` variant, nav/admin/booking/receptionist/calendar links) while preserving `--primary` (`oklch(0.74 0.11 230)`) for button surfaces; refined `:root` `--destructive` (`oklch(0.50 0.21 25)`) for `>= 4.5:1` contrast over tinted banners/buttons; updated `ui/badge.tsx` `success`/`purple` (`text-emerald-800 dark:text-emerald-200`, `text-purple-800 dark:text-purple-200`) and `clinic-big-calendar.tsx` `no_show` badges (`bg-red-50 dark:bg-red-950`); and removed washing `opacity-55`/`:40` text classes in `clinic-big-calendar.tsx`.
  - **Accessible labels & progressbars:** Resolved `label-content-name-mismatch` via localized `.sr-only` suffixes matching visible text in `site-brand.tsx`, `site-nav-interactive.tsx`, and `clinic-big-calendar.tsx` (and aligned timeline appointment card accessible names with rendered card text); added localized `aria-label`s to `<Progress>` bars in `patient-overview.tsx`, `patient-intake-forms.tsx`, and `patient-treatment-plan.tsx`.
- **Remaining Out-of-Scope Gaps:**
  - **Unmigrated app-shell Suspense `animate-pulse` fallbacks:** `(app)` route layouts, layout shells, and navigation skeletons in `src/app/(app)/{admin,doctor,patient,receptionist}/` remain on `animate-pulse` placeholders rather than `<Skeleton>`.

---

## 7. Test and Verification Evidence

| Check | Command | Scope & Notes |
| --- | --- | --- |
| Unit, i18n, Schema & Token/Migration Behavioral Suite | `node ./node_modules/tsx/dist/cli.mjs --test ./src/data/clinic-repository.test.mjs ./src/i18n/i18n.test.mjs ./tests/unit/*.test.mjs` | Includes `shadcn-standardization.test.mjs`, `destructive-hold-button.test.mjs`, `button-contrast-tokens.test.mjs` (`--brand-link` & `--destructive` luminance guards) |
| Isolated DB Integration Tests | `test-db-guard.mjs --project . --run-tests` (`TEST_DATABASE_URL=.../dental_reservation_test`) | Uses isolated local `dental_reservation_test` DB (seeded), never `dental_reservation_db` |
| Playwright E2E + Dense Desktop + Strict `axe-core` | `AXE_STRICT=1 npm run test:e2e` (`./tests/e2e/shadcn-remediation.test.mjs`) | Covers EN/AR RTL, `/` light+dark, `/services`, `/login`, `/admin/{accounts,appointments,services}`, `/patient/{care,appointments,overview}`, `/receptionist/{billing,history,overview,billing/[id]}`, `/doctor/schedule` with strict `axe-core` WCAG 2.1 A/AA enforcement |
| Static Typecheck / ESLint / Token / UI Architecture / Build | `tsc --noEmit`, `verify-frontend.mjs`, `token-lint.mjs`, `lint-ui-architecture.mjs`, `next build` | Full repository gates |

---

## 8. Custom / Specialized Controls & Resolution Status

All remaining native HTML form/button elements and custom interactive widgets in `src/` (excluding `src/components/ui/` and `src/components/emails/`) were reassessed:

| File & Line(s) | Control | Current Status & Justification |
| --- | --- | --- |
| `src/features/booking/before-after-comparison.tsx:75` | `<input type="range" className="before-after-range">` | **Retained (Justified):** Invisible full-frame range scrubber layered over before/after photography. |
| `src/components/kokonutui/hold-button.tsx:344` | `<button>` with `motion.span` `clipPath` hold progress | **Retained (Justified):** Custom hold-duration destructive confirmation state machine. |
| `src/components/shared/fdi-dental-chart.tsx:175` | 32 `<motion.button>` tooth tiles | **Retained (Justified):** Domain-specific 4-quadrant FDI odontogram. |
| `src/components/shared/expandable-card.tsx:126,187` | Custom `role="dialog"` + close `<button>` | **Retained (Justified trade-off):** Motion shared-element `layoutId` morphing. |
| `src/components/shared/clinic-big-calendar.tsx` | Calendar timeline/grid buttons & mini-calendar day cells | **Updated & Retained:** Mini-calendar day cells raised from `h-9` (36px) to `min-h-11` (44px); timeline layout positioning retained. |
| `src/components/site-nav-interactive.tsx:211,248` | Desktop mega-menu `<button>` items | **Retained (Justified):** Hover-driven mega-menu category/service triggers (`min-h-11`). |
| `src/features/admin/doctor-form.tsx:341`, `patient-appointments.tsx`, `booking-flow.tsx` | Multi-line interactive service/category/doctor selection cards | **Retained (Justified):** Rich selection cards with thumbnails, metadata, and motion states. |
| `src/features/admin/admin-demo-gate.tsx` | Overlay panel `<Button>` controls & mobile `<ToggleGroup>` | **Resolved:** Migrated overlay panel triggers (`Create account` / `Log in`) to `<Button>`, mobile switcher to `<ToggleGroup>`, and added `inert` on hidden cards/overlay panels. |
| `src/features/admin/service-form.tsx` | Mode switcher `<ToggleGroup>` & `<Accordion>` clinical section | **Resolved:** Replaced panel-less `<Tabs>` with `<ToggleGroup>` and associated clinical `<Label htmlFor=...>` elements. |
| `src/features/patient/patient-care-billing.tsx` | Post-op checklist `<Checkbox>` + `<Label>` | **Resolved:** Replaced fake `<motion.button>` checklist with accessible `<Checkbox>` + `<Label>`. |
| `(app)` layouts, shells & nav skeletons | `animate-pulse` placeholder elements in `src/app/(app)/{admin,doctor,patient,receptionist}/` | **Out of Scope (Remaining Gap):** App-shell Suspense fallbacks were not part of this migration. |

---

## 9. Release-Readiness & Logically Separated Commit Plan

The uncommitted working tree bundles three distinct changes that should be staged and committed separately after user approval:

1. **Group A — Destructive `HoldButton` Guard Policy:** `AGENTS.md`, `src/features/doctor/doctor-care-section.tsx`, `src/features/doctor/doctor-treatment-plan-editor.tsx`, `tests/unit/destructive-hold-button.test.mjs` (plus optional `HoldButton` hunks in `receptionist-shared.tsx` / `receptionist-invoice-dialog.tsx`).
2. **Group B — Receptionist Detail Pages & Billing Queue Split:** `src/lib/clinic-db.ts`, `src/app/api/receptionist/appointments/[id]/route.ts`, `src/app/api/receptionist/billing/[id]/route.ts`, `src/app/(app)/receptionist/appointments/`, `src/app/(app)/receptionist/billing/[id]/`, `src/features/receptionist/receptionist-appointment-detail.tsx`, `src/features/receptionist/receptionist-invoice-detail.tsx`, `src/i18n/dictionaries/receptionist-{en,ar}.ts`, `tests/integration/api-doctor-receptionist.test.mjs`, and the queue-split/`consentSigned` hunks in `receptionist-billing.tsx`, `receptionist-history.tsx`, `receptionist-shared.tsx`, `doctor-working-hours.tsx`.
3. **Group C — shadcn/ui Standardization, Remediation & Regression Suite:** `components.json`, `package.json`, `STATE.md`, `SHADCN_MIGRATION_AUDIT.md`, `src/app/globals.css`, `src/i18n/locale-provider.tsx`, `src/i18n/dictionaries/{en,ar}.ts`, `src/components/ui/*`, `src/components/shared/*`, `src/components/{not-found-body,site-footer,site-nav-interactive}.tsx`, `src/lib/clinic-view-filters.ts`, migrated feature slices, `tests/unit/shadcn-standardization.test.mjs`, and `tests/e2e/shadcn-remediation.test.mjs`.
