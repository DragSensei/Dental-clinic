"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { MotionConfig } from "motion/react";
import {
  ArrowRight,
  CalendarCheck2,
  CalendarX2,
  CheckCircle2,
  Clock,
  Filter,
  History,
  Phone,
  Search,
  Stethoscope,
  X,
} from "lucide-react";
import {
  getAppointmentStatusBadgeClass,
  useHydrationSafeNow,
} from "@/components/shared/clinic-big-calendar";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { HistoryLink } from "@/components/shared/history-link";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AppCombobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Appointment, Doctor, Service } from "@/data/clinic-contracts";
import { localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import { useI18n } from "@/i18n/locale-provider";
import { getEffectiveAppointmentStatus } from "@/lib/appointment-transitions";
import { cn } from "@/lib/utils";

type HistoryPortalRole = "admin" | "receptionist" | "doctor" | "patient";

function normalizePhone(value: string): string {
  return value.replace(/[^0-9+]/g, "").toLowerCase();
}

export function AppointmentHistoryView({
  role,
  appointments,
  services,
  doctors,
  loading = false,
  error = "",
  onRetry,
  backHref,
  backLabel,
  detailHrefFor,
  detailLabel,
  compactTable = false,
}: {
  role: HistoryPortalRole;
  appointments: readonly Appointment[];
  services: readonly Service[];
  doctors: readonly Doctor[];
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  backHref: string;
  backLabel: string;
  detailHrefFor?: (appt: Appointment) => string | null;
  detailLabel?: string;
  compactTable?: boolean;
}) {
  const { locale, formatDate, formatTime, t } = useI18n();
  const { mounted, now } = useHydrationSafeNow();
  const nowMs = now.getTime();
  const copy = t.history;
  const isStaff = role !== "patient";

  const [accountFilter, setAccountFilter] = useState("all");
  const [phoneFilter, setPhoneFilter] = useState("");
  const [doctorFilter, setDoctorFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const serviceMap = useMemo(() => new Map(services.map((s) => [s.id, s])), [services]);
  const doctorMap = useMemo(() => new Map(doctors.map((d) => [d.id, d])), [doctors]);

  const serviceName = useCallback(
    (serviceId: string) => {
      const srv = serviceMap.get(serviceId);
      return srv ? localizedService(srv, locale).title : serviceId;
    },
    [serviceMap, locale]
  );
  const doctorName = useCallback(
    (doctorId: string) => {
      const doc = doctorMap.get(doctorId);
      return doc ? localizedDoctor(doc, locale).name : doctorId;
    },
    [doctorMap, locale]
  );

  const accountOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const appt of appointments) {
      const email = appt.email.trim().toLowerCase();
      if (email && !seen.has(email)) {
        seen.set(email, `${appt.patientName} (${email})`);
      }
    }
    return [
      { value: "all", label: t.calendarFilters.allAccounts },
      ...Array.from(seen.entries())
        .sort((a, b) => a[1].localeCompare(b[1]))
        .map(([value, label]) => ({ value, label })),
    ];
  }, [appointments, t.calendarFilters.allAccounts]);

  const doctorOptions = useMemo(
    () => [
      { value: "all", label: t.calendarFilters.allDoctors },
      ...doctors.map((doc) => ({
        value: doc.id,
        label: localizedDoctor(doc, locale).name,
      })),
    ],
    [doctors, locale, t.calendarFilters.allDoctors]
  );

  const categoryOptions = useMemo(
    () => [
      { value: "all", label: copy.allCategories },
      { value: "cancelled", label: copy.categoryCancelled },
      { value: "completed", label: copy.categoryDone },
      { value: "no_show", label: copy.categoryNoShow },
      { value: "checkup", label: copy.categoryCheckups },
      { value: "confirmed", label: copy.categoryConfirmed },
      { value: "checked_in", label: copy.categoryCheckedIn },
      { value: "in_progress", label: copy.categoryInProgress },
    ],
    [copy]
  );

  const quickChips = useMemo(
    () => [
      { value: "all", label: copy.allCategories },
      { value: "cancelled", label: copy.categoryCancelled },
      { value: "completed", label: copy.categoryDone },
      { value: "checkup", label: copy.categoryCheckups },
      { value: "no_show", label: copy.categoryNoShow },
    ],
    [copy]
  );

  const filteredAppointments = useMemo(() => {
    const normalizedPhone = normalizePhone(phoneFilter.trim());
    const q = searchQuery.trim().toLowerCase();

    const list = appointments.filter((appt) => {
      if (isStaff && accountFilter !== "all") {
        if (appt.email.trim().toLowerCase() !== accountFilter.toLowerCase()) return false;
      }
      if (isStaff && normalizedPhone) {
        if (!normalizePhone(appt.phone ?? "").includes(normalizedPhone)) return false;
      }
      if ((role === "admin" || role === "receptionist") && doctorFilter !== "all") {
        if (appt.doctorId !== doctorFilter) return false;
      }
      if (categoryFilter === "checkup") {
        if (appt.reasonCategory !== "checkup") return false;
      } else if (categoryFilter !== "all") {
        if (appt.status !== categoryFilter) return false;
      }
      if (q) {
        const haystack = `${appt.patientName} ${appt.email} ${appt.phone} ${serviceName(
          appt.serviceId
        )} ${doctorName(appt.doctorId)} ${appt.note ?? ""}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const cmp = `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);
      return sortOrder === "newest" ? -cmp : cmp;
    });
  }, [
    appointments,
    isStaff,
    accountFilter,
    phoneFilter,
    role,
    doctorFilter,
    categoryFilter,
    searchQuery,
    sortOrder,
    serviceName,
    doctorName,
  ]);

  const stats = useMemo(() => {
    const doneCount = filteredAppointments.filter((a) => a.status === "completed").length;
    const cancelledCount = filteredAppointments.filter((a) => a.status === "cancelled").length;
    const checkupCount = filteredAppointments.filter(
      (a) => a.reasonCategory === "checkup"
    ).length;
    return {
      total: filteredAppointments.length,
      doneCount,
      cancelledCount,
      checkupCount,
    };
  }, [filteredAppointments]);

  const advancedFilterCount =
    (isStaff && accountFilter !== "all" ? 1 : 0) +
    (isStaff && phoneFilter.trim() ? 1 : 0) +
    ((role === "admin" || role === "receptionist") && doctorFilter !== "all" ? 1 : 0) +
    (categoryFilter !== "all" ? 1 : 0) +
    (sortOrder !== "newest" ? 1 : 0);

  const hasActiveFilters = advancedFilterCount > 0 || Boolean(searchQuery.trim());

  const clearFilters = () => {
    setAccountFilter("all");
    setPhoneFilter("");
    setDoctorFilter("all");
    setCategoryFilter("all");
    setSearchQuery("");
    setSortOrder("newest");
  };

  const columns = useMemo<DataTableColumn<Appointment>[]>(() => {
    const cols: DataTableColumn<Appointment>[] = [];
    if (isStaff) {
      cols.push({
        id: "patient",
        header: copy.colPatient,
        cell: (appt) =>
          compactTable ? (
            <span className="font-medium text-foreground">{appt.patientName}</span>
          ) : (
            <div>
              <div className="font-medium text-foreground">{appt.patientName}</div>
              <div className="text-xs text-muted-foreground">{appt.email}</div>
            </div>
          ),
      });
      if (!compactTable) {
        cols.push({
          id: "phone",
          header: copy.colPhone,
          numeric: true,
          cellClassName: "text-xs",
          cell: (appt) => <span dir="ltr">{appt.phone || "—"}</span>,
        });
      }
    }
    cols.push({
      id: "service",
      header: copy.colService,
      cellClassName: "font-medium",
      cell: (appt) => (
        <>
          {serviceName(appt.serviceId)}
          {!compactTable && appt.note && (
            <p
              className="mt-0.5 max-w-[200px] truncate text-xs font-normal italic text-muted-foreground"
              title={appt.note}
            >
              &ldquo;{appt.note}&rdquo;
            </p>
          )}
        </>
      ),
    });
    if (!compactTable) {
      cols.push({
        id: "doctor",
        header: copy.colDoctor,
        cell: (appt) => doctorName(appt.doctorId),
      });
    }
    cols.push({
      id: "dateTime",
      header: copy.colDateTime,
      sortKey: "dateTime",
      numeric: true,
      cellClassName: "text-xs",
      cell: (appt) => (
        <>
          {formatDate(appt.date, {
            month: "short",
            day: "numeric",
            year: "numeric",
          })}{" "}
          · {formatTime(appt.time)}
        </>
      ),
    });
    if (!compactTable) {
      cols.push({
        id: "category",
        header: copy.colCategory,
        cell: (appt) =>
          appt.reasonCategory === "checkup" ? (
            <Badge
              variant="outline"
              className="border-sky-500/40 bg-sky-500/12 text-sky-900 dark:text-sky-200 text-xs"
            >
              <CalendarCheck2 aria-hidden="true" className="size-3" />
              {t.checkups.badge}
            </Badge>
          ) : (
            <span className="text-xs text-muted-foreground">{copy.regularVisit}</span>
          ),
      });
    }
    cols.push({
      id: "status",
      header: copy.colStatus,
      cell: (appt) => {
        const effectiveStatus = mounted
          ? getEffectiveAppointmentStatus(appt, nowMs)
          : appt.status;
        return (
          <Badge variant="outline" className={getAppointmentStatusBadgeClass(effectiveStatus)}>
            {t.status[effectiveStatus] ?? effectiveStatus}
          </Badge>
        );
      },
    });
    if (detailHrefFor) {
      cols.push({
        id: "actions",
        header: copy.colActions,
        cell: (appt) => {
          const href = detailHrefFor(appt);
          return href ? (
            <Link
              href={href}
              className={
                compactTable
                  ? buttonVariants({
                      variant: "outline",
                      size: "sm",
                      className: "min-h-11 rounded-xl px-3.5 text-xs font-semibold",
                    })
                  : "inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-brand-link hover:underline"
              }
            >
              <span>{detailLabel ?? copy.viewDetails}</span>
              <ArrowRight aria-hidden="true" className="size-3.5 rtl:rotate-180" />
            </Link>
          ) : (
            "—"
          );
        },
      });
    }
    return cols;
  }, [
    isStaff,
    compactTable,
    copy,
    serviceName,
    doctorName,
    formatDate,
    formatTime,
    t.checkups.badge,
    t.status,
    mounted,
    nowMs,
    detailHrefFor,
    detailLabel,
  ]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="w-full space-y-6">
        <header className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow">{copy.eyebrow}</p>
            <h1 className="mt-1.5 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              {copy.title}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">{copy.subtitle}</p>
          </div>
          <HistoryLink href={backHref} label={backLabel} showHistoryIcon={false} />
        </header>

        {/* Summary KPI Strip */}
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="rounded-2xl shadow-xs">
            <CardContent className="flex items-center gap-3.5 p-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                <History aria-hidden="true" className="size-5" />
              </span>
              <div>
                <p className="text-xs font-medium text-muted-foreground">{copy.totalLabel}</p>
                <p className="text-2xl font-semibold text-foreground tabular-nums">{stats.total}</p>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl shadow-xs">
            <CardContent className="flex items-center gap-3.5 p-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 aria-hidden="true" className="size-5" />
              </span>
              <div>
                <p className="text-xs font-medium text-muted-foreground">{copy.doneLabel}</p>
                <p className="text-2xl font-semibold text-foreground tabular-nums">
                  {stats.doneCount}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl shadow-xs">
            <CardContent className="flex items-center gap-3.5 p-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground">
                <CalendarX2 aria-hidden="true" className="size-5" />
              </span>
              <div>
                <p className="text-xs font-medium text-muted-foreground">{copy.cancelledLabel}</p>
                <p className="text-2xl font-semibold text-foreground tabular-nums">
                  {stats.cancelledCount}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl shadow-xs">
            <CardContent className="flex items-center gap-3.5 p-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-500/12 text-sky-700 dark:text-sky-300">
                <CalendarCheck2 aria-hidden="true" className="size-5" />
              </span>
              <div>
                <p className="text-xs font-medium text-muted-foreground">{copy.checkupsLabel}</p>
                <p className="text-2xl font-semibold text-foreground tabular-nums">
                  {stats.checkupCount}
                </p>
              </div>
            </CardContent>
          </Card>
        </section>

        {error && (
          <AlertErrorWithEverything
            description={error}
            onRetry={onRetry}
            retryLabel={t.receptionist.retry}
          />
        )}

        {/* Filters */}
        <Card className="rounded-2xl border border-border bg-card shadow-xs">
          <CardHeader className="border-b border-border pb-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="text-base font-semibold">{copy.title}</CardTitle>
              <div className="flex flex-wrap items-center gap-1.5">
                {quickChips.map((chip) => {
                  const active = categoryFilter === chip.value;
                  return (
                    <Button
                      key={chip.value}
                      type="button"
                      size="sm"
                      variant={active ? "default" : "outline"}
                      onClick={() => setCategoryFilter(chip.value)}
                      className="min-h-11 rounded-xl px-3 text-xs font-medium"
                    >
                      {chip.label}
                    </Button>
                  );
                })}
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-4 p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative min-w-0 flex-1">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  id="history-search"
                  type="search"
                  aria-label={t.admin.appointments.search}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isStaff
                      ? t.admin.appointments.searchPlaceholder
                      : t.calendarFilters.searchPlaceholder
                  }
                  className="min-h-11 ps-9"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant={filtersOpen || advancedFilterCount > 0 ? "default" : "outline"}
                  aria-expanded={filtersOpen}
                  aria-controls="history-advanced-filters"
                  onClick={() => setFiltersOpen((prev) => !prev)}
                  className="min-h-11 gap-2 rounded-xl px-4 text-sm font-medium"
                >
                  <Filter aria-hidden="true" className="size-4" />
                  <span>{t.calendarFilters.filtersLabel}</span>
                  {advancedFilterCount > 0 && (
                    <Badge
                      variant={filtersOpen ? "secondary" : "outline"}
                      className="h-5 min-w-5 rounded-full px-1.5 text-[11px] font-semibold"
                    >
                      {advancedFilterCount}
                    </Badge>
                  )}
                </Button>

                {hasActiveFilters && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={clearFilters}
                    className="min-h-11 gap-1.5 rounded-xl px-3 text-xs"
                  >
                    <X aria-hidden="true" className="size-3.5" />
                    {t.calendarFilters.clearFilters}
                  </Button>
                )}
              </div>
            </div>

            {filtersOpen && (
              <div
                id="history-advanced-filters"
                className={cn(
                  "grid gap-4 rounded-xl border border-border bg-muted/25 p-4 sm:grid-cols-2",
                  isStaff
                    ? role === "admin" || role === "receptionist"
                      ? "lg:grid-cols-3 xl:grid-cols-5"
                      : "lg:grid-cols-4"
                    : "lg:grid-cols-2"
                )}
              >
                {isStaff && (
                  <>
                    <AppCombobox
                      label={t.calendarFilters.accountLabel}
                      options={accountOptions}
                      value={accountFilter}
                      onValueChange={setAccountFilter}
                      placeholder={t.calendarFilters.accountPlaceholder}
                    />
                    <div className="grid min-w-0 gap-1.5 text-sm font-medium">
                      <Label htmlFor="history-phone">{t.calendarFilters.phoneLabel}</Label>
                      <div className="relative">
                        <Phone
                          aria-hidden="true"
                          className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                        />
                        <Input
                          id="history-phone"
                          type="search"
                          value={phoneFilter}
                          onChange={(e) => setPhoneFilter(e.target.value)}
                          placeholder={t.calendarFilters.phonePlaceholder}
                          className="min-h-11 ps-9"
                        />
                      </div>
                    </div>
                  </>
                )}

                {(role === "admin" || role === "receptionist") && (
                  <AppCombobox
                    label={t.calendarFilters.doctorLabel}
                    options={doctorOptions}
                    value={doctorFilter}
                    onValueChange={setDoctorFilter}
                    placeholder={t.calendarFilters.allDoctors}
                    readOnly
                  />
                )}

                <AppCombobox
                  label={t.calendarFilters.categoryLabel}
                  options={categoryOptions}
                  value={categoryFilter}
                  onValueChange={setCategoryFilter}
                  placeholder={copy.allCategories}
                  readOnly
                />

                <AppCombobox
                  label={copy.sortLabel}
                  options={[
                    { value: "newest", label: copy.sortNewest },
                    { value: "oldest", label: copy.sortOldest },
                  ]}
                  value={sortOrder}
                  onValueChange={(v) => setSortOrder(v === "oldest" ? "oldest" : "newest")}
                  readOnly
                />
              </div>
            )}

            <DataTable
              ariaLabel={copy.title}
              columns={columns}
              data={filteredAppointments}
              getRowId={(appt) => appt.id}
              tableClassName={compactTable ? "min-w-[600px]" : "min-w-[920px]"}
              loading={loading}
              loadingLabel={t.system.loading}
              sort={{
                key: "dateTime",
                direction: sortOrder === "newest" ? "desc" : "asc",
              }}
              onSortChange={(next) =>
                setSortOrder(next.direction === "asc" ? "oldest" : "newest")
              }
              emptyState={
                <div className="rounded-2xl border border-dashed border-border bg-muted/25 p-10 text-center">
                  <History aria-hidden="true" className="mx-auto mb-3 size-10 text-muted-foreground/60" />
                  <p className="text-sm font-semibold text-foreground">{copy.emptyTitle}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{copy.emptyDesc}</p>
                </div>
              }
              renderMobileCard={(appt) => {
                const isCheckup = appt.reasonCategory === "checkup";
                const href = detailHrefFor?.(appt) ?? null;
                return (
                  <article
                    key={appt.id}
                    className="rounded-2xl border border-border bg-background/60 p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="font-semibold text-foreground [overflow-wrap:anywhere]">
                          {isStaff ? appt.patientName : serviceName(appt.serviceId)}
                        </h2>
                        {isStaff && (
                          <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                            {appt.email}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isCheckup && (
                          <Badge
                            variant="outline"
                            className="border-sky-500/40 bg-sky-500/12 text-sky-900 dark:text-sky-200 text-[11px]"
                          >
                            <CalendarCheck2 aria-hidden="true" className="size-3" />
                            {t.checkups.badge}
                          </Badge>
                        )}
                        {(() => {
                          const effectiveStatus = mounted
                            ? getEffectiveAppointmentStatus(appt, nowMs)
                            : appt.status;
                          return (
                            <Badge
                              variant="outline"
                              className={getAppointmentStatusBadgeClass(effectiveStatus)}
                            >
                              {t.status[effectiveStatus] ?? effectiveStatus}
                            </Badge>
                          );
                        })()}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1 tabular-nums text-foreground font-medium">
                        <Clock aria-hidden="true" className="size-3.5" />
                        {formatDate(appt.date, {
                          weekday: "short",
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}{" "}
                        · {formatTime(appt.time)}
                      </span>
                      {isStaff && <span>{serviceName(appt.serviceId)}</span>}
                      <span className="inline-flex items-center gap-1">
                        <Stethoscope aria-hidden="true" className="size-3.5" />
                        {doctorName(appt.doctorId)}
                      </span>
                      {isStaff && appt.phone && (
                        <span dir="ltr" className="inline-flex items-center gap-1 tabular-nums">
                          <Phone aria-hidden="true" className="size-3.5" />
                          {appt.phone}
                        </span>
                      )}
                    </div>

                    {appt.note && (
                      <p className="text-xs italic text-muted-foreground">
                        &ldquo;{appt.note}&rdquo;
                      </p>
                    )}

                    {href && (
                      <Link
                        href={href}
                        className={
                          compactTable
                            ? buttonVariants({
                                variant: "outline",
                                size: "sm",
                                className: "min-h-11 rounded-xl px-3.5 text-xs font-semibold",
                              })
                            : "inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-brand-link hover:underline"
                        }
                      >
                        <span>{detailLabel ?? copy.viewDetails}</span>
                        <ArrowRight aria-hidden="true" className="size-3.5 rtl:rotate-180" />
                      </Link>
                    )}
                  </article>
                );
              }}
            />
          </CardContent>
        </Card>
      </div>
    </MotionConfig>
  );
}
