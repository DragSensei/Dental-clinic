"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  ArrowRight,
  CalendarCheck2,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Phone,
  Stethoscope,
  Users,
} from "lucide-react";
import {
  connectGoogleCalendar,
  fetchGoogleCalendarStatus,
  syncAppointmentToGoogle,
  useHydrationSafeNow,
  type CalendarGoogleStatus,
} from "@/components/shared/clinic-big-calendar";
import { DASHBOARD_EASE, DashboardMotionRoot } from "@/components/shared/dashboard-motion";
import { HistoryLink } from "@/components/shared/history-link";
import { PaginationBar } from "@/components/shared/pagination-bar";
import { usePortalNavigation } from "@/components/shared/portal-navigation-context";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useClinic } from "@/data/use-clinic";
import { localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { formatCairoIsoDate, getIsoDayOfWeek } from "@/lib/clinic-time";
import { cn } from "@/lib/utils";
import {
  AppointmentStatusBadge,
  DoctorStatusActions,
  DoctorWorkingHoursCard,
  useDoctorOverviewData,
} from "./doctor-working-hours";

type QueueFilter = "upcoming" | "today" | "completed" | "all";
const QUEUE_FILTERS: readonly QueueFilter[] = ["upcoming", "today", "completed", "all"];
const QUEUE_PAGE_SIZE = 5;

export function DoctorOverview() {
  const router = useRouter();
  const { beginNavigation, prefetch } = usePortalNavigation();
  const { locale, formatDate, formatTime, t } = useI18n();
  const copy = t.doctor.schedule;
  const clinic = useClinic();
  const { mounted, now } = useHydrationSafeNow();

  const {
    data,
    loading,
    errorMsg,
    setErrorMsg,
    updatingId,
    reload,
    transitionAppointment,
    markCalendarSynced,
  } = useDoctorOverviewData();

  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [connectingGoogle, setConnectingGoogle] = useState(false);
  const [googleStatus, setGoogleStatus] = useState<CalendarGoogleStatus>("loading");
  const [filter, setFilter] = useState<QueueFilter>("upcoming");
  const [queuePage, setQueuePage] = useState(1);

  useEffect(() => {
    prefetch("/doctor/patients");
  }, [prefetch]);

  useEffect(() => {
    let active = true;
    fetchGoogleCalendarStatus()
      .then((connected) => {
        if (active) setGoogleStatus(connected ? "connected" : "disconnected");
      })
      .catch(() => {
        if (active) setGoogleStatus("error");
      });
    return () => {
      active = false;
    };
  }, []);

  const todayIso = useMemo(() => formatCairoIsoDate(now), [now]);
  const todayDayOfWeek = mounted ? getIsoDayOfWeek(todayIso) : undefined;

  const serviceMap = useMemo(
    () => new Map(clinic.services.map((s) => [s.id, s])),
    [clinic.services]
  );

  const appointments = useMemo(() => data?.appointments ?? [], [data?.appointments]);

  const kpis = useMemo(() => {
    const todayCount = appointments.filter(
      (a) => a.date === todayIso && a.status !== "cancelled"
    ).length;
    const waitingCount = appointments.filter((a) => a.status === "checked_in").length;
    const inProgressCount = appointments.filter((a) => a.status === "in_progress").length;
    const completedCount = appointments.filter((a) => a.status === "completed").length;

    return [
      { key: "today", label: copy.kpiToday, value: todayCount, icon: CalendarDays },
      { key: "waiting", label: copy.kpiWaiting, value: waitingCount, icon: Users },
      { key: "inProgress", label: copy.kpiInProgress, value: inProgressCount, icon: Stethoscope },
      { key: "completed", label: copy.kpiCompleted, value: completedCount, icon: CheckCircle2 },
    ];
  }, [appointments, todayIso, copy]);

  const filteredAppointments = useMemo(() => {
    const sorted = [...appointments].sort((a, b) =>
      `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)
    );
    switch (filter) {
      case "today":
        return sorted.filter((a) => a.date === todayIso);
      case "upcoming":
        return sorted.filter(
          (a) =>
            a.date >= todayIso &&
            a.status !== "cancelled" &&
            a.status !== "completed" &&
            a.status !== "no_show"
        );
      case "completed":
        return sorted.filter((a) => a.status === "completed");
      case "all":
      default:
        return sorted.filter((a) => a.status !== "cancelled");
    }
  }, [appointments, filter, todayIso]);

  const totalQueuePages = Math.max(
    1,
    Math.ceil(filteredAppointments.length / QUEUE_PAGE_SIZE)
  );
  const safeQueuePage = Math.min(queuePage, totalQueuePages);
  const paginatedAppointments = filteredAppointments.slice(
    (safeQueuePage - 1) * QUEUE_PAGE_SIZE,
    safeQueuePage * QUEUE_PAGE_SIZE
  );

  const handleConnectGoogle = async () => {
    setErrorMsg("");
    setConnectingGoogle(true);
    const result = await connectGoogleCalendar("/doctor/overview");
    if (!result.ok) {
      setErrorMsg(copy.googleConnectFailed);
    }
    setConnectingGoogle(false);
  };

  const handleSyncAppointment = async (appointmentId: string) => {
    const appt = appointments.find((a) => a.id === appointmentId);
    if (!appt) return;
    const srv = serviceMap.get(appt.serviceId);
    setErrorMsg("");
    setSyncingId(appointmentId);
    try {
      const result = await syncAppointmentToGoogle({
        appointmentId: appt.id,
        date: appt.date,
        time: appt.time,
        durationMinutes: srv?.durationMinutes ?? 45,
        doctorName: data?.doctor?.name,
      });
      if (result.synced) {
        markCalendarSynced(appt.id, result.eventId);
      } else if (result.templateUrl) {
        window.open(result.templateUrl, "_blank", "noopener,noreferrer");
      }
    } catch {
      setErrorMsg(copy.googleSyncFailed);
    } finally {
      setSyncingId(null);
    }
  };

  const doctorProfile = data?.doctor ? localizedDoctor(data.doctor, locale) : null;
  const filterLabels: Record<QueueFilter, string> = {
    upcoming: copy.queueFilterUpcoming,
    today: copy.queueFilterToday,
    completed: copy.queueFilterCompleted,
    all: copy.queueFilterAll,
  };

  return (
    <DashboardMotionRoot>
      <div className="w-full space-y-6">
        <motion.header
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: DASHBOARD_EASE }}
          className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between"
        >
          <div>
            <p className="eyebrow">{copy.portalTitle}</p>
            <h1 className="mt-1.5 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              {copy.overviewTitle}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">{copy.overviewSubtitle}</p>
            {doctorProfile && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge variant="secondary" className="text-xs">
                  {doctorProfile.name}
                </Badge>
                <Badge variant="outline" className="text-xs">
                  {doctorProfile.specialty}
                </Badge>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <HistoryLink href="/doctor/history" label={t.history.linkLabel} />
            <Link
              href="/doctor/schedule"
              prefetch
              className={buttonVariants({
                variant: "outline",
                className: "min-h-11 rounded-xl px-4 font-semibold",
              })}
            >
              <CalendarDays aria-hidden="true" className="me-2 size-4" />
              <span>{copy.calendarTitle}</span>
            </Link>
          </div>
        </motion.header>

        {/* Google Calendar Reminder Prompt / Status */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.04, ease: DASHBOARD_EASE }}
          className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-subtle text-brand-primary">
              <CalendarCheck2 aria-hidden="true" className="size-5" />
            </span>
            <div className="min-w-0">
              {googleStatus === "connected" ? (
                <Badge variant="success" className="text-xs">
                  <CheckCircle2 aria-hidden="true" className="size-3.5" />
                  {copy.googleConnectedBadge}
                </Badge>
              ) : (
                <p className="text-sm text-muted-foreground">{copy.googleConnectPrompt}</p>
              )}
            </div>
          </div>
          {googleStatus !== "connected" && (
            <Button
              type="button"
              variant="accent"
              size="sm"
              disabled={connectingGoogle || googleStatus === "loading"}
              onClick={handleConnectGoogle}
              className="min-h-11 shrink-0 rounded-xl px-4 font-semibold"
            >
              <CalendarPlus aria-hidden="true" className="me-1.5 size-4" />
              {connectingGoogle ? copy.connectingGoogle : copy.connectGoogle}
            </Button>
          )}
        </motion.div>

        {errorMsg && (
          <AlertErrorWithEverything
            description={errorMsg}
            onRetry={reload}
            onDismiss={() => setErrorMsg("")}
            retryLabel={copy.retry}
            dismissLabel={copy.dismiss}
          />
        )}

        {/* KPI Strip */}
        <section aria-label={copy.overviewTitle} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map(({ key, label, value, icon: Icon }, index) => (
            <motion.div
              key={key}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: index * 0.04, ease: DASHBOARD_EASE }}
              whileHover={{ y: -3 }}
              className="h-full"
            >
              <Card className="group h-full rounded-2xl border border-border bg-card shadow-xs transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-md">
                <CardContent className="flex items-center justify-between gap-3 p-5">
                  <div>
                    <p className="text-sm text-muted-foreground">{label}</p>
                    <p className="mt-2 text-3xl font-semibold tabular-nums text-foreground">
                      {value}
                    </p>
                  </div>
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-secondary text-primary transition-transform duration-200 group-hover:scale-105">
                    <Icon aria-hidden="true" className="size-5" />
                  </span>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </section>

        {loading ? (
          <div
            role="status"
            aria-live="polite"
            aria-busy="true"
            className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]"
          >
            <span className="sr-only">{copy.loading}</span>
            <Skeleton aria-hidden="true" className="h-80 w-full rounded-2xl border border-border" />
            <Skeleton aria-hidden="true" className="h-80 w-full rounded-2xl border border-border" />
          </div>
        ) : (
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
            {/* Doctor's Queue */}
            <Card className="min-w-0 rounded-2xl border border-border bg-card shadow-xs">
              <CardHeader className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
                <CardTitle className="text-xl font-semibold">{copy.queueTitle}</CardTitle>
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-muted/50 p-1">
                  {QUEUE_FILTERS.map((key) => {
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
                          "min-h-11 rounded-lg px-3 text-xs font-semibold transition-all duration-200",
                          !active && "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {filterLabels[key]}
                      </Button>
                    );
                  })}
                </div>
              </CardHeader>

              <CardContent className="space-y-4 p-5">
                {filteredAppointments.length === 0 ? (
                  <p className="rounded-xl bg-muted/40 py-10 text-center text-sm text-muted-foreground">
                    {copy.emptyAppointments}
                  </p>
                ) : (
                  <>
                    <div key={`${filter}-${safeQueuePage}`} className="space-y-4 tab-panel-enter">
                      {paginatedAppointments.map((appt, index) => {
                        const srv = serviceMap.get(appt.serviceId);
                        const serviceTitle = srv
                          ? localizedService(srv, locale).title
                          : appt.serviceId;
                        const durationMinutes = srv?.durationMinutes ?? 45;
                        const patientId =
                          data?.patientIdsByEmail[appt.email.toLowerCase()] ?? `guest-${appt.id}`;
                        const chartHref = `/doctor/patients?patientId=${encodeURIComponent(patientId)}`;

                        return (
                          <motion.article
                            key={appt.id}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                              duration: 0.22,
                              delay: Math.min(index, 5) * 0.03,
                              ease: DASHBOARD_EASE,
                            }}
                            whileHover={{ y: -2 }}
                            onMouseEnter={() => prefetch(chartHref)}
                            onFocus={() => prefetch(chartHref)}
                            onClick={(e) => {
                              if (
                                (e.target as HTMLElement).closest(
                                  "a,button,input,select,textarea,[role='button']"
                                )
                              ) {
                                return;
                              }
                              beginNavigation(chartHref);
                              router.push(chartHref);
                            }}
                            className="cursor-pointer space-y-3 rounded-2xl border border-border bg-background/60 p-4 transition-[border-color,box-shadow] duration-200 hover:border-primary/45 hover:shadow-md"
                          >
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h3 className="text-base font-semibold text-foreground">
                                    {appt.patientName}
                                  </h3>
                                  <AppointmentStatusBadge status={appt.status} />
                                  {appt.attendanceConfirmed && (
                                    <Badge variant="success" className="text-xs">
                                      <CheckCircle2 aria-hidden="true" className="size-3" />
                                      {copy.attendanceConfirmed}
                                    </Badge>
                                  )}
                                </div>
                                <p className="text-sm font-medium text-primary">{serviceTitle}</p>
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
                                  {appt.phone && (
                                    <span className="inline-flex items-center gap-1 tabular-nums">
                                      <Phone aria-hidden="true" className="size-3.5" />
                                      {appt.phone}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="flex shrink-0 flex-wrap items-center gap-2">
                                <Link
                                  href={chartHref}
                                  prefetch
                                  className={buttonVariants({
                                    variant: "outline",
                                    size: "sm",
                                    className: "min-h-11 rounded-xl px-3.5 font-semibold",
                                  })}
                                >
                                  <span>{copy.openChart}</span>
                                  <ArrowRight
                                    aria-hidden="true"
                                    className="ms-1.5 size-4 rtl:rotate-180"
                                  />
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
                              <DoctorStatusActions
                                appointment={appt}
                                updating={updatingId === appt.id}
                                onTransition={(nextStatus) =>
                                  transitionAppointment(appt.id, nextStatus)
                                }
                              />

                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={syncingId === appt.id}
                                onClick={() => handleSyncAppointment(appt.id)}
                                className="min-h-11 rounded-xl px-3 text-xs font-medium text-muted-foreground hover:text-foreground"
                              >
                                <CalendarPlus aria-hidden="true" className="me-1.5 size-4" />
                                {syncingId === appt.id
                                  ? copy.syncingGoogle
                                  : appt.calendarSynced
                                  ? copy.syncedToGoogle
                                  : copy.syncToGoogle}
                              </Button>
                            </div>
                          </motion.article>
                        );
                      })}
                    </div>

                    <PaginationBar
                      page={safeQueuePage}
                      totalItems={filteredAppointments.length}
                      pageSize={QUEUE_PAGE_SIZE}
                      onPageChange={setQueuePage}
                    />
                  </>
                )}
              </CardContent>
            </Card>

            {/* Read-only Working Hours Card */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.26, delay: 0.08, ease: DASHBOARD_EASE }}
            >
              <DoctorWorkingHoursCard
                workingHours={data?.workingHours ?? []}
                todayDayOfWeek={todayDayOfWeek}
                compact
                showFullLink
              />
            </motion.div>
          </div>
        )}
      </div>
    </DashboardMotionRoot>
  );
}

export default DoctorOverview;
