"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Lock,
  Play,
  UserX,
} from "lucide-react";
import {
  getAppointmentStatusBadgeClass,
  useHydrationSafeNow,
  type ClinicAlertSummary,
} from "@/components/shared/clinic-big-calendar";
import { DASHBOARD_EASE, DashboardMotionRoot } from "@/components/shared/dashboard-motion";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ClinicError, type ClinicErrorCode } from "@/lib/clinic-errors";
import { getAllowedTransitions } from "@/lib/appointment-transitions";
import type { Appointment, AppointmentStatus, Doctor, DoctorWorkingHour } from "@/data/mock/catalog";
import { localizedDoctor } from "@/data/mock/localized-copy";
import { errorKeyFrom } from "@/i18n/errors";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { cn } from "@/lib/utils";

const WEEK_DAY_INDICES: readonly number[] = [0, 1, 2, 3, 4, 5, 6];

export type DoctorWorkingHourItem = DoctorWorkingHour;

export type DoctorOverviewData = {
  doctor: Doctor;
  workingHours: DoctorWorkingHourItem[];
  appointments: Appointment[];
  alertsByEmail: Record<string, ClinicAlertSummary>;
  patientIdsByEmail: Record<string, string>;
};

const DOCTOR_OVERVIEW_TTL_MS = 15_000;
let cachedDoctorOverview: { data: DoctorOverviewData; fetchedAt: number } | null = null;
let pendingDoctorOverview: Promise<DoctorOverviewData> | null = null;

export function getCachedDoctorOverview(): DoctorOverviewData | null {
  return cachedDoctorOverview?.data ?? null;
}

export function clearDoctorOverviewCache(): void {
  cachedDoctorOverview = null;
  pendingDoctorOverview = null;
}

export async function fetchDoctorOverview(options?: {
  force?: boolean;
}): Promise<DoctorOverviewData> {
  if (
    !options?.force &&
    cachedDoctorOverview &&
    Date.now() - cachedDoctorOverview.fetchedAt < DOCTOR_OVERVIEW_TTL_MS
  ) {
    return cachedDoctorOverview.data;
  }
  if (!options?.force && pendingDoctorOverview) {
    return pendingDoctorOverview;
  }
  const request = (async () => {
    const res = await fetch("/api/doctor/overview", { credentials: "include" });
    const body = (await res.json().catch(() => ({}))) as Partial<DoctorOverviewData> & {
      error?: ClinicErrorCode;
    };
    if (!res.ok) {
      throw new ClinicError(body.error ?? "request_failed");
    }
    const overview: DoctorOverviewData = {
      doctor: body.doctor as Doctor,
      workingHours: Array.isArray(body.workingHours) ? body.workingHours : [],
      appointments: Array.isArray(body.appointments) ? body.appointments : [],
      alertsByEmail: body.alertsByEmail ?? {},
      patientIdsByEmail: body.patientIdsByEmail ?? {},
    };
    cachedDoctorOverview = { data: overview, fetchedAt: Date.now() };
    return overview;
  })().finally(() => {
    if (pendingDoctorOverview === request) pendingDoctorOverview = null;
  });
  pendingDoctorOverview = request;
  return request;
}

export async function transitionDoctorAppointmentStatus(
  appointmentId: string,
  nextStatus: "in_progress" | "completed" | "no_show"
): Promise<Appointment> {
  const res = await fetch(`/api/doctor/appointments/${encodeURIComponent(appointmentId)}/status`, {
    method: "PATCH",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nextStatus }),
  });
  const body = (await res.json().catch(() => ({}))) as {
    appointment?: Appointment;
    error?: ClinicErrorCode;
  };
  if (!res.ok || !body.appointment) {
    throw new ClinicError(body.error ?? "request_failed");
  }
  return body.appointment;
}

export function useDoctorOverviewData() {
  const { t } = useI18n();
  const copy = t.doctor.schedule;
  const [data, setData] = useState<DoctorOverviewData | null>(() => getCachedDoctorOverview());
  const [loading, setLoading] = useState(() => !getCachedDoctorOverview());
  const [errorMsg, setErrorMsg] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchDoctorOverview()
      .then((overview) => {
        if (!active) return;
        setData(overview);
        setErrorMsg("");
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        const key = errorKeyFrom(err, "submit_failed");
        setErrorMsg(t.errors[key] || copy.loadFailed);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [copy.loadFailed, t.errors]);

  const reload = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const overview = await fetchDoctorOverview({ force: true });
      setData(overview);
    } catch (err) {
      const key = errorKeyFrom(err, "submit_failed");
      setErrorMsg(t.errors[key] || copy.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [copy.loadFailed, t.errors]);

  const transitionAppointment = useCallback(
    async (appointmentId: string, nextStatus: "in_progress" | "completed" | "no_show") => {
      setErrorMsg("");
      setUpdatingId(appointmentId);
      try {
        const updated = await transitionDoctorAppointmentStatus(appointmentId, nextStatus);
        setData((prev) => {
          if (!prev) return prev;
          const next = {
            ...prev,
            appointments: prev.appointments.map((item) =>
              item.id === updated.id ? updated : item
            ),
          };
          cachedDoctorOverview = { data: next, fetchedAt: Date.now() };
          return next;
        });
      } catch (err) {
        const key = errorKeyFrom(err, "invalid_transition");
        setErrorMsg(t.errors[key] || copy.statusUpdateFailed);
      } finally {
        setUpdatingId(null);
      }
    },
    [copy.statusUpdateFailed, t.errors]
  );

  const markCalendarSynced = useCallback((appointmentId: string, eventId?: string | null) => {
    setData((prev) => {
      if (!prev) return prev;
      const next = {
        ...prev,
        appointments: prev.appointments.map((item) =>
          item.id === appointmentId
            ? {
                ...item,
                calendarSynced: Boolean(eventId || item.calendarSynced),
                googleEventId: eventId ?? item.googleEventId,
              }
            : item
        ),
      };
      cachedDoctorOverview = { data: next, fetchedAt: Date.now() };
      return next;
    });
  }, []);

  return {
    data,
    loading,
    errorMsg,
    setErrorMsg,
    updatingId,
    reload,
    transitionAppointment,
    markCalendarSynced,
  };
}

export function getCairoIsoDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function getIsoDayOfWeek(isoDate: string): number {
  return new Date(`${isoDate}T12:00:00Z`).getUTCDay();
}

export function DoctorMedicalAlertPanel({ alert }: { alert?: ClinicAlertSummary }) {
  const { t } = useI18n();
  const copy = t.doctor.schedule;

  if (!alert) {
    return (
      <Badge variant="outline" className="text-xs text-muted-foreground">
        {copy.intakePendingBadge}
      </Badge>
    );
  }

  if (alert.hasMedicalAlert) {
    const allergies = alert.allergies ?? [];
    const conditions = alert.conditions ?? [];
    const medications = alert.medications?.trim() ?? "";

    return (
      <div
        role="note"
        aria-label={copy.medicalAlertBadge}
        className="rounded-xl border border-destructive/35 bg-destructive/8 p-3 text-xs text-destructive"
      >
        <div className="flex items-center gap-1.5 font-semibold">
          <AlertTriangle aria-hidden="true" className="size-4 shrink-0" />
          <span>{copy.medicalAlertBadge}</span>
        </div>
        <dl className="mt-1.5 space-y-1 text-foreground">
          {allergies.length > 0 && (
            <div className="flex flex-wrap gap-1">
              <dt className="font-medium text-destructive">{copy.allergiesLabel}:</dt>
              <dd>{allergies.join(", ")}</dd>
            </div>
          )}
          {conditions.length > 0 && (
            <div className="flex flex-wrap gap-1">
              <dt className="font-medium text-destructive">{copy.conditionsLabel}:</dt>
              <dd>{conditions.join(", ")}</dd>
            </div>
          )}
          {medications && (
            <div className="flex flex-wrap gap-1">
              <dt className="font-medium text-destructive">{copy.medicationsLabel}:</dt>
              <dd>{medications}</dd>
            </div>
          )}
        </dl>
      </div>
    );
  }

  if (alert.consentSigned) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant="outline" className="text-xs">
        {copy.intakePendingBadge}
      </Badge>
    </div>
  );
}

export function DoctorStatusActions({
  appointment,
  updating,
  onTransition,
}: {
  appointment: Appointment;
  updating: boolean;
  onTransition: (nextStatus: "in_progress" | "completed" | "no_show") => void;
}) {
  const { t } = useI18n();
  const copy = t.doctor.schedule;
  const allowed = getAllowedTransitions("doctor", appointment.status);

  if (allowed.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {allowed.map((nextStatus: AppointmentStatus) => {
        if (nextStatus === "in_progress") {
          return (
            <Button
              key={nextStatus}
              type="button"
              variant="accent"
              size="sm"
              disabled={updating}
              onClick={() => onTransition("in_progress")}
              className="min-h-11 rounded-xl px-3.5 font-semibold"
            >
              <Play aria-hidden="true" className="me-1.5 size-4" />
              {updating ? copy.updatingStatus : copy.startVisit}
            </Button>
          );
        }
        if (nextStatus === "completed") {
          return (
            <Button
              key={nextStatus}
              type="button"
              variant="default"
              size="sm"
              disabled={updating}
              onClick={() => onTransition("completed")}
              className="min-h-11 rounded-xl px-3.5 font-semibold"
            >
              <CheckCircle2 aria-hidden="true" className="me-1.5 size-4" />
              {updating ? copy.updatingStatus : copy.completeVisit}
            </Button>
          );
        }
        if (nextStatus === "no_show") {
          return (
            <Button
              key={nextStatus}
              type="button"
              variant="outline"
              size="sm"
              disabled={updating}
              onClick={() => onTransition("no_show")}
              className="min-h-11 rounded-xl px-3.5 font-medium text-destructive hover:bg-destructive/10"
            >
              <UserX aria-hidden="true" className="me-1.5 size-4" />
              {updating ? copy.updatingStatus : copy.markNoShow}
            </Button>
          );
        }
        return null;
      })}
    </div>
  );
}

export function AppointmentStatusBadge({ status }: { status: AppointmentStatus }) {
  const { t } = useI18n();
  return (
    <Badge variant="outline" className={getAppointmentStatusBadgeClass(status)}>
      {t.status[status]}
    </Badge>
  );
}

export function DoctorWorkingHoursCard({
  workingHours,
  todayDayOfWeek,
  compact = false,
  showFullLink = false,
}: {
  workingHours: readonly DoctorWorkingHourItem[];
  todayDayOfWeek?: number;
  compact?: boolean;
  showFullLink?: boolean;
}) {
  const { locale, formatTime, t } = useI18n();
  const copy = t.doctor.schedule;

  const weekdayFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === "ar" ? "ar-u-nu-latn" : "en-US", {
        weekday: "long",
        timeZone: "UTC",
      }),
    [locale]
  );

  const byDay = useMemo(
    () => new Map(workingHours.map((item) => [item.dayOfWeek, item])),
    [workingHours]
  );

  return (
    <Card className="rounded-2xl border border-border bg-card shadow-xs">
      <CardHeader className={cn("pb-3", compact && "px-5 pt-5")}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2 text-lg font-semibold">
              <Clock aria-hidden="true" className="size-4 text-primary" />
              <span>{copy.workingHoursTitle}</span>
            </CardTitle>
            <CardDescription className="mt-1">{copy.workingHoursNote}</CardDescription>
          </div>
          <Badge variant="outline" className="shrink-0 gap-1 text-xs">
            <Lock aria-hidden="true" className="size-3" />
            {copy.readOnlyBadge}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className={cn("pb-5", compact && "px-5")}>
        <ul className="divide-y divide-border rounded-xl border border-border bg-background/50">
          {WEEK_DAY_INDICES.map((dayIdx) => {
            const entry = byDay.get(dayIdx);
            const isOff = entry ? entry.isOff : dayIdx === 5;
            const startTime = entry?.startTime || "09:00";
            const endTime = entry?.endTime || "16:45";
            const isToday = todayDayOfWeek === dayIdx;
            // Nov 15, 2026 is Sunday (dayOfWeek = 0).
            const dayName = weekdayFmt.format(new Date(Date.UTC(2026, 10, 15 + dayIdx, 12, 0, 0)));

            return (
              <li
                key={dayIdx}
                className={cn(
                  "flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm",
                  isToday && "bg-primary/8 font-medium"
                )}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-foreground">{dayName}</span>
                  {isToday && (
                    <Badge variant="accent" className="text-[11px]">
                      {copy.todayTag}
                    </Badge>
                  )}
                </div>

                {isOff ? (
                  <Badge variant="secondary" className="text-xs">
                    {copy.dayOff}
                  </Badge>
                ) : (
                  <span className="shrink-0 font-medium text-foreground tabular-nums">
                    {interpolate(copy.openHoursLabel, {
                      start: formatTime(startTime),
                      end: formatTime(endTime),
                    })}
                  </span>
                )}
              </li>
            );
          })}
        </ul>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>{copy.clinicTimeNote}</span>
          {showFullLink && (
            <Link
              href="/doctor/hours"
              className={buttonVariants({
                variant: "ghost",
                size: "sm",
                className: "min-h-11 gap-1 px-2 text-brand-link",
              })}
            >
              <span>{copy.viewFullHours}</span>
              <ArrowRight aria-hidden="true" className="size-3.5 rtl:rotate-180" />
            </Link>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function DoctorWorkingHoursPageContent() {
  const { locale, t } = useI18n();
  const copy = t.doctor.schedule;
  const { mounted, now } = useHydrationSafeNow();
  const { data, loading, errorMsg, reload } = useDoctorOverviewData();

  const todayDayOfWeek = mounted ? getIsoDayOfWeek(getCairoIsoDate(now)) : undefined;
  const doctorInfo = data?.doctor ? localizedDoctor(data.doctor, locale) : null;

  return (
    <DashboardMotionRoot>
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: DASHBOARD_EASE }}
      className="w-full space-y-6"
    >
      <header className="flex flex-col gap-2 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">{copy.portalTitle}</p>
          <h1 className="mt-1.5 text-3xl font-semibold tracking-tight text-foreground">
            {copy.hoursPageTitle}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{copy.hoursPageSubtitle}</p>
        </div>
        {doctorInfo && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary" className="text-xs">
              {doctorInfo.name}
            </Badge>
            <Badge variant="outline" className="text-xs">
              {doctorInfo.specialty}
            </Badge>
          </div>
        )}
      </header>

      {errorMsg && (
        <AlertErrorWithEverything
          description={errorMsg}
          onRetry={reload}
          retryLabel={copy.retry}
        />
      )}

      {loading ? (
        <div className="space-y-3">
          <Skeleton label={t.doctor.schedule.loading} className="h-72 w-full rounded-2xl border border-border" />
        </div>
      ) : data ? (
        <DoctorWorkingHoursCard
          workingHours={data.workingHours}
          todayDayOfWeek={todayDayOfWeek}
        />
      ) : null}
    </motion.div>
    </DashboardMotionRoot>
  );
}

export default DoctorWorkingHoursPageContent;
