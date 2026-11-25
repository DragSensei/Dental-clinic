"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  CalendarCheck2,
  CalendarDays,
  ClipboardCheck,
  Clock,
  CreditCard,
  FolderOpen,
  PhoneCall,
  Search,
  Stethoscope,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import {
  useHydrationSafeNow,
  type ClinicAlertSummary,
} from "@/components/shared/clinic-big-calendar";
import { DASHBOARD_EASE, DashboardMotionRoot } from "@/components/shared/dashboard-motion";
import { HistoryLink } from "@/components/shared/history-link";
import { PaginationBar } from "@/components/shared/pagination-bar";
import { usePortalNavigation } from "@/components/shared/portal-navigation-context";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AppCombobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { Appointment, PatientInvoice } from "@/data/mock/catalog";
import { localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import { useClinic } from "@/data/use-clinic";
import { errorKeyFrom } from "@/i18n/errors";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { ACTIVE_APPOINTMENT_STATUSES } from "@/lib/appointment-transitions";
import { cn } from "@/lib/utils";
import {
  fetchReceptionistAppointments,
  fetchReceptionistBilling,
  getCachedReceptionistAppointments,
  getCachedReceptionistBilling,
  getCairoTodayIso,
  ReceptionistConfirmationBadge,
  ReceptionistMedicalHistoryBadge,
  ReceptionistPhoneLink,
  ReceptionistStatusBadge,
  ReceptionistVisitActions,
  transitionReceptionistAppointment,
  confirmReceptionistAttendance,
} from "./receptionist-shared";

type DeskQueueFilter = "active" | "today" | "needsCall" | "checkedIn" | "all";

const DESK_QUEUE_FILTERS: readonly DeskQueueFilter[] = [
  "active",
  "today",
  "needsCall",
  "checkedIn",
  "all",
];

const DESK_QUEUE_PAGE_SIZE = 6;

export function ReceptionistOverview() {
  const router = useRouter();
  const { beginNavigation, prefetch } = usePortalNavigation();
  const { locale, formatDate, formatTime, t } = useI18n();
  const copy = t.receptionist;
  const clinic = useClinic();
  const { now } = useHydrationSafeNow();
  const todayIso = useMemo(() => getCairoTodayIso(now), [now]);

  const [appointments, setAppointments] = useState<Appointment[]>(
    () => getCachedReceptionistAppointments()?.appointments ?? []
  );
  const [alertsByEmail, setAlertsByEmail] = useState<Record<string, ClinicAlertSummary>>(
    () => getCachedReceptionistAppointments()?.alertsByEmail ?? {}
  );
  const [patientIdsByEmail, setPatientIdsByEmail] = useState<Record<string, string>>(
    () => getCachedReceptionistAppointments()?.patientIdsByEmail ?? {}
  );
  const [invoices, setInvoices] = useState<PatientInvoice[]>(
    () => getCachedReceptionistBilling()?.invoices ?? []
  );
  const [loading, setLoading] = useState(
    () => !(getCachedReceptionistAppointments() && getCachedReceptionistBilling())
  );
  const [errorMsg, setErrorMsg] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [filter, setFilter] = useState<DeskQueueFilter>("active");
  const [doctorFilter, setDoctorFilter] = useState("all");

  useEffect(() => {
    prefetch("/receptionist/patients/files");
  }, [prefetch]);
  const [searchQuery, setSearchQuery] = useState("");
  const [queuePage, setQueuePage] = useState(1);

  const loadDeskData = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const [apptData, billingData] = await Promise.all([
        fetchReceptionistAppointments({ force: true }),
        fetchReceptionistBilling(undefined, { force: true }),
      ]);
      setAppointments(apptData.appointments);
      setAlertsByEmail(apptData.alertsByEmail);
      setPatientIdsByEmail(apptData.patientIdsByEmail);
      setInvoices(billingData.invoices);
    } catch (err) {
      const key = errorKeyFrom(err, "submit_failed");
      setErrorMsg(t.errors[key] || copy.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [copy.loadFailed, t.errors]);

  useEffect(() => {
    let active = true;
    Promise.all([fetchReceptionistAppointments(), fetchReceptionistBilling()])
      .then(([apptData, billingData]) => {
        if (!active) return;
        setAppointments(apptData.appointments);
        setAlertsByEmail(apptData.alertsByEmail);
        setPatientIdsByEmail(apptData.patientIdsByEmail);
        setInvoices(billingData.invoices);
        setErrorMsg("");
      })
      .catch((err) => {
        if (!active) return;
        const key = errorKeyFrom(err, "submit_failed");
        setErrorMsg(t.errors[key] || copy.loadFailed);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [copy.loadFailed, t.errors]);

  const serviceMap = useMemo(
    () => new Map(clinic.services.map((s) => [s.id, s])),
    [clinic.services]
  );
  const doctorMap = useMemo(
    () => new Map(clinic.doctors.map((d) => [d.id, d])),
    [clinic.doctors]
  );

  const kpiStats = useMemo(() => {
    const activeVisits = appointments.filter((a) =>
      (ACTIVE_APPOINTMENT_STATUSES as readonly string[]).includes(a.status)
    ).length;
    const needsCheckIn = appointments.filter((a) => a.status === "confirmed").length;
    const checkedInWaiting = appointments.filter((a) => a.status === "checked_in").length;
    const needsCall = appointments.filter(
      (a) => a.status === "confirmed" && !a.attendanceConfirmed
    ).length;
    const unpaidInvoices = invoices.filter((inv) => inv.status === "balance_due");
    const unpaidBalance = unpaidInvoices.reduce((sum, inv) => sum + inv.balanceEgp, 0);

    return {
      activeVisits,
      needsCheckIn,
      checkedInWaiting,
      needsCall,
      unpaidBalance,
      unpaidCount: unpaidInvoices.length,
    };
  }, [appointments, invoices]);

  const filteredAppointments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...appointments].sort((a, b) =>
      `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)
    );

    return sorted.filter((appt) => {
      if (doctorFilter !== "all" && appt.doctorId !== doctorFilter) return false;
      if (filter === "active") {
        if (!(ACTIVE_APPOINTMENT_STATUSES as readonly string[]).includes(appt.status)) return false;
      } else if (filter === "today") {
        if (appt.date !== todayIso || appt.status === "cancelled") return false;
      } else if (filter === "needsCall") {
        if (appt.status !== "confirmed" || appt.attendanceConfirmed) return false;
      } else if (filter === "checkedIn") {
        if (appt.status !== "checked_in") return false;
      } else if (filter === "all") {
        if (appt.status === "cancelled") return false;
      }

      if (!q) return true;
      const srv = serviceMap.get(appt.serviceId);
      const doc = doctorMap.get(appt.doctorId);
      const srvTitle = srv ? localizedService(srv, locale).title : appt.serviceId;
      const docName = doc ? localizedDoctor(doc, locale).name : appt.doctorId;
      const haystack = `${appt.patientName} ${appt.email} ${appt.phone} ${srvTitle} ${docName}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [appointments, doctorFilter, filter, todayIso, searchQuery, serviceMap, doctorMap, locale]);

  const handleTransition = async (
    appointmentId: string,
    nextStatus: "checked_in" | "confirmed" | "no_show" | "cancelled"
  ) => {
    setErrorMsg("");
    setUpdatingId(appointmentId);
    try {
      const updated = await transitionReceptionistAppointment(appointmentId, nextStatus);
      setAppointments((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
    } catch (err) {
      const key = errorKeyFrom(err, "invalid_transition");
      setErrorMsg(t.errors[key] || copy.statusUpdateFailed);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleConfirmAttendance = async (appointmentId: string) => {
    setErrorMsg("");
    setUpdatingId(appointmentId);
    try {
      const updated = await confirmReceptionistAttendance(appointmentId);
      setAppointments((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
    } catch (err) {
      const key = errorKeyFrom(err, "invalid_transition");
      setErrorMsg(t.errors[key] || copy.statusUpdateFailed);
    } finally {
      setUpdatingId(null);
    }
  };

  const filterLabels: Record<DeskQueueFilter, string> = {
    active: copy.queueFilterActive,
    today: copy.queueFilterToday,
    needsCall: copy.queueFilterNeedsCall,
    checkedIn: copy.queueFilterCheckedIn,
    all: copy.queueFilterAll,
  };

  const doctorOptions = useMemo(
    () => [
      { value: "all", label: copy.allDoctors },
      ...clinic.doctors.map((doc) => ({
        value: doc.id,
        label: localizedDoctor(doc, locale).name,
      })),
    ],
    [clinic.doctors, copy.allDoctors, locale]
  );

  const totalQueuePages = Math.max(
    1,
    Math.ceil(filteredAppointments.length / DESK_QUEUE_PAGE_SIZE)
  );
  const safeQueuePage = Math.min(queuePage, totalQueuePages);
  const paginatedAppointments = filteredAppointments.slice(
    (safeQueuePage - 1) * DESK_QUEUE_PAGE_SIZE,
    safeQueuePage * DESK_QUEUE_PAGE_SIZE
  );

  return (
    <DashboardMotionRoot>
    <div className="w-full space-y-6">
      <header className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">{copy.portalTitle}</p>
          <h1 className="mt-1.5 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            {copy.overviewTitle}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{copy.overviewSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <HistoryLink href="/receptionist/history" label={t.history.linkLabel} />
          <Link
            href="/receptionist/schedule"
            prefetch
            className={buttonVariants({
              variant: "accent",
              className: "min-h-11 rounded-xl px-4 font-semibold",
            })}
          >
            <CalendarDays aria-hidden="true" className="me-2 size-4" />
            <span>{copy.openCalendarCta}</span>
          </Link>
          <Link
            href="/receptionist/billing"
            prefetch
            className={buttonVariants({
              variant: "outline",
              className: "min-h-11 rounded-xl px-4 font-semibold",
            })}
          >
            <CreditCard aria-hidden="true" className="me-2 size-4" />
            <span>{copy.openBillingCta}</span>
          </Link>
        </div>
      </header>

      {errorMsg && (
        <AlertErrorWithEverything
          description={errorMsg}
          onRetry={loadDeskData}
          onDismiss={() => setErrorMsg("")}
          retryLabel={copy.retry}
          dismissLabel={copy.dismiss}
        />
      )}

      {/* KPI Strip */}
      <motion.section
        aria-label={copy.overviewTitle}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: DASHBOARD_EASE }}
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
      >
        <Card className="rounded-2xl border border-border bg-card shadow-xs transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md">
          <CardContent className="flex items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">{copy.kpiActiveVisits}</p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
                {kpiStats.activeVisits}
              </p>
            </div>
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-primary">
              <CalendarCheck2 aria-hidden="true" className="size-5" />
            </span>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-border bg-card shadow-xs transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md">
          <CardContent className="flex items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">{copy.kpiNeedsCheckIn}</p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
                {kpiStats.needsCheckIn}
              </p>
            </div>
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-primary">
              <UserCheck aria-hidden="true" className="size-5" />
            </span>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-border bg-card shadow-xs transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md">
          <CardContent className="flex items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">
                {copy.kpiCheckedInWaiting}
              </p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
                {kpiStats.checkedInWaiting}
              </p>
            </div>
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">
              <Users aria-hidden="true" className="size-5" />
            </span>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-border bg-card shadow-xs transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md">
          <CardContent className="flex items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">{copy.kpiNeedsCall}</p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
                {kpiStats.needsCall}
              </p>
            </div>
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-subtle text-brand-primary">
              <PhoneCall aria-hidden="true" className="size-5" />
            </span>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-border bg-card shadow-xs transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md sm:col-span-2 lg:col-span-1">
          <CardContent className="flex items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">{copy.kpiUnpaidBalance}</p>
              <p className="mt-1.5 truncate text-2xl font-semibold tabular-nums text-foreground">
                {kpiStats.unpaidBalance.toLocaleString()} {copy.currencyEgp}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {interpolate(copy.kpiUnpaidInvoicesCount, { count: kpiStats.unpaidCount })}
              </p>
            </div>
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-destructive/10 text-destructive">
              <CreditCard aria-hidden="true" className="size-5" />
            </span>
          </CardContent>
        </Card>
      </motion.section>

      {/* Queue Card */}
      <Card className="rounded-2xl border border-border bg-card shadow-xs">
        <CardHeader className="space-y-4 border-b border-border pb-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <CardTitle className="text-xl font-semibold">{copy.queueTitle}</CardTitle>
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-border bg-muted/50 p-1">
              {DESK_QUEUE_FILTERS.map((key) => {
                const active = filter === key;
                return (
                  <Button
                    key={key}
                    type="button"
                    size="sm"
                    variant={active ? "default" : "ghost"}
                    aria-pressed={active}
                    onClick={() => {
                      setFilter(key);
                      setQueuePage(1);
                    }}
                    className={cn(
                      "min-h-11 rounded-lg px-3 text-xs font-semibold",
                      !active && "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {filterLabels[key]}
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_240px]">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setQueuePage(1);
                }}
                placeholder={copy.searchPlaceholder}
                aria-label={copy.searchPlaceholder}
                className="min-h-11 ps-9 pe-11"
              />
              {searchQuery && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={copy.clearSearch}
                  onClick={() => {
                    setSearchQuery("");
                    setQueuePage(1);
                  }}
                  className="absolute end-1 top-1/2 min-h-11 min-w-11 -translate-y-1/2 rounded-lg text-muted-foreground"
                >
                  <X aria-hidden="true" className="size-4" />
                </Button>
              )}
            </div>

            <AppCombobox
              label={copy.doctorFilterLabel}
              hideLabel
              options={doctorOptions}
              value={doctorFilter}
              onValueChange={(next) => {
                setDoctorFilter(next);
                setQueuePage(1);
              }}
              placeholder={copy.allDoctors}
              readOnly
            />
          </div>
        </CardHeader>

        <CardContent className="space-y-4 p-5">
          {loading ? (
            <div role="status" aria-live="polite" aria-busy="true" className="space-y-3">
              <span className="sr-only">{copy.loading}</span>
              <Skeleton aria-hidden="true" className="h-32 w-full rounded-2xl border border-border" />
              <Skeleton aria-hidden="true" className="h-32 w-full rounded-2xl border border-border" />
            </div>
          ) : filteredAppointments.length === 0 ? (
            <p className="rounded-xl bg-muted/40 py-10 text-center text-sm text-muted-foreground">
              {copy.emptyQueue}
            </p>
          ) : (
            <>
            <div key={`${filter}-${safeQueuePage}`} className="space-y-4 tab-panel-enter">
            {paginatedAppointments.map((appt, index) => {
              const srv = serviceMap.get(appt.serviceId);
              const doc = doctorMap.get(appt.doctorId);
              const serviceTitle = srv
                ? localizedService(srv, locale).title
                : appt.serviceId;
              const doctorName = doc ? localizedDoctor(doc, locale).name : appt.doctorId;
              const durationMinutes = srv?.durationMinutes ?? 45;
              const patientId =
                patientIdsByEmail[appt.email.toLowerCase()] ?? `guest-${appt.id}`;
              const filesHref = `/receptionist/patients/files?patientId=${encodeURIComponent(patientId)}`;
              const detailHref = `/receptionist/appointments/${encodeURIComponent(appt.id)}`;
              const apptAlert = alertsByEmail[appt.email.toLowerCase()];

              return (
                <motion.article
                  key={appt.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.22,
                    delay: Math.min(index, 6) * 0.03,
                    ease: DASHBOARD_EASE,
                  }}
                  whileHover={{ y: -2 }}
                  onMouseEnter={() => prefetch(detailHref)}
                  onFocus={() => prefetch(detailHref)}
                  onClick={(e) => {
                    if (
                      (e.target as HTMLElement).closest(
                        "a,button,input,select,textarea,[role='button']"
                      )
                    ) {
                      return;
                    }
                    beginNavigation(detailHref);
                    router.push(detailHref);
                  }}
                  className="cursor-pointer space-y-3 rounded-2xl border border-border bg-background/60 p-4 transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-md"
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold text-foreground">
                          {appt.patientName}
                        </h2>
                        <ReceptionistStatusBadge status={appt.status} />
                        <ReceptionistConfirmationBadge
                          attendanceConfirmed={appt.attendanceConfirmed}
                        />
                        <ReceptionistMedicalHistoryBadge alert={apptAlert} />
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                        <span className="font-medium text-primary">{serviceTitle}</span>
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <Stethoscope aria-hidden="true" className="size-3.5" />
                          {doctorName}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock aria-hidden="true" className="size-3.5" />
                          {formatDate(appt.date, {
                            weekday: "short",
                            month: "short",
                            day: "numeric",
                          })}{" "}
                          · {formatTime(appt.time)} (
                          {interpolate(copy.durationMins, { count: durationMinutes })})
                        </span>
                        <ReceptionistPhoneLink phone={appt.phone} />
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Link
                        href={detailHref}
                        prefetch
                        className={buttonVariants({
                          variant: "accent",
                          size: "sm",
                          className: "min-h-11 rounded-xl px-3.5 text-xs font-semibold",
                        })}
                      >
                        <ClipboardCheck aria-hidden="true" className="me-1.5 size-4" />
                        <span>{copy.reviewMedicalHistoryBtn}</span>
                      </Link>
                      <Link
                        href={filesHref}
                        prefetch
                        className={buttonVariants({
                          variant: "outline",
                          size: "sm",
                          className: "min-h-11 rounded-xl px-3.5 text-xs font-semibold",
                        })}
                      >
                        <FolderOpen aria-hidden="true" className="me-1.5 size-4" />
                        <span>{copy.openFilesBtn}</span>
                      </Link>
                    </div>
                  </div>

                  {appt.note && (
                    <p className="rounded-xl border border-border/70 bg-card px-3 py-2 text-xs text-muted-foreground">
                      <span className="font-semibold text-foreground">
                        {copy.patientNoteLabel}:{" "}
                      </span>
                      {appt.note}
                    </p>
                  )}

                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3"
                  >
                    <ReceptionistVisitActions
                      appointment={appt}
                      updating={updatingId === appt.id}
                      onTransition={(nextStatus) => handleTransition(appt.id, nextStatus)}
                      onConfirmAttendance={() => handleConfirmAttendance(appt.id)}
                    />
                    <span className="text-[11px] text-muted-foreground">
                      {copy.clinicTimeNote}
                    </span>
                  </div>
                </motion.article>
              );
            })}
            </div>
            <PaginationBar
              page={safeQueuePage}
              totalItems={filteredAppointments.length}
              pageSize={DESK_QUEUE_PAGE_SIZE}
              onPageChange={setQueuePage}
            />
            </>
          )}
        </CardContent>
      </Card>
    </div>
    </DashboardMotionRoot>
  );
}

export default ReceptionistOverview;
