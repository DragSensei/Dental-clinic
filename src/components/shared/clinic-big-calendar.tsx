"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
} from "react";
import moment from "moment";
import {
  momentLocalizer,
  Navigate,
  type DateHeaderProps,
  type DateLocalizer,
  type Event as RbcEvent,
  type EventProps,
  type Formats,
  type Messages,
  type NavigateAction,
  type TitleOptions,
  type ToolbarProps,
  type View,
  type ViewProps,
  type ViewStatic,
} from "react-big-calendar";
import {
  AlertTriangle,
  CalendarCheck2,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Phone,
  Search,
  Stethoscope,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import ShadcnBigCalendar from "@/components/shadcn-big-calendar/shadcn-big-calendar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AppCombobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import type { Appointment, AppointmentStatus, Doctor, Service } from "@/data/mock/catalog";
import { localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import { useI18n } from "@/i18n/locale-provider";
import type { Locale } from "@/i18n/locales";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

moment.locale("en");
const calendarLocalizer = momentLocalizer(moment);

// Deterministic server/hydration anchor prevents React #418/#419 mismatches across SSR and browser timezones.
const SERVER_ANCHOR_DATE = new Date(2026, 10, 17, 12, 0, 0);
const DEFAULT_HOURS_START = 8;
const DEFAULT_HOURS_END = 19;
const HOUR_COL_WIDTH_PX = 210;
const LANE_HEIGHT_PX = 94;

const CALENDAR_VIEWS_ORDER: readonly View[] = ["week", "day", "month", "agenda"];

let cachedClientNow: Date | null = null;
const noopSubscribe = () => () => {};
function subscribeClientNow(listener: () => void) {
  if (typeof window !== "undefined" && !cachedClientNow) {
    cachedClientNow = new Date();
  }
  void listener;
  return () => {};
}
function getClientNowSnapshot(): Date {
  if (!cachedClientNow) {
    cachedClientNow = new Date();
  }
  return cachedClientNow;
}
function getServerNowSnapshot(): Date {
  return SERVER_ANCHOR_DATE;
}

export function useHydrationSafeNow(): { mounted: boolean; now: Date } {
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  );
  const now = useSyncExternalStore(
    subscribeClientNow,
    getClientNowSnapshot,
    getServerNowSnapshot
  );
  return { mounted, now };
}

export type ClinicAlertSummary = {
  hasIntake?: boolean;
  consentSigned?: boolean;
  hasMedicalAlert: boolean;
  conditions?: readonly string[];
  allergies?: readonly string[];
  medications?: string;
};

export type CalendarGoogleStatus = "loading" | "connected" | "disconnected" | "error";

export type ClinicBigCalendarProps = {
  appointments: readonly Appointment[];
  services: readonly Service[];
  doctors: readonly Doctor[];
  alertsByEmail?: Readonly<Record<string, ClinicAlertSummary>>;
  selectedAppointmentId?: string | null;
  onSelectAppointment?: (appointment: Appointment) => void;
  onAppointmentSynced?: (appointmentId: string, eventId?: string | null) => void;
  showDoctor?: boolean;
  showPhone?: boolean;
  primaryLabel?: "patient" | "service";
  showMiniCalendar?: boolean;
  showFilters?: boolean;
  showAccountPhoneFilters?: boolean;
  showGoogleSyncBar?: boolean;
  initialView?: View;
  initialDate?: string;
  workingHoursStartHour?: number;
  workingHoursEndHour?: number;
  callbackURL?: string;
  title?: string;
  subtitle?: string;
  className?: string;
};

type ClinicCalendarEventMeta = {
  appointment: Appointment;
  primaryTitle: string;
  primaryLabel: "patient" | "service";
  serviceTitle: string;
  doctorName: string;
  durationMinutes: number;
  isCheckup: boolean;
  checkupLabel: string;
  alert?: ClinicAlertSummary;
  showDoctor: boolean;
  showPhone: boolean;
  isSelected: boolean;
  statusLabel: string;
  formattedTime: string;
  medicalAlertLabel: string;
  confirmedLabel: string;
  syncedLabel: string;
};

interface ClinicCalendarEvent extends RbcEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  resource: ClinicCalendarEventMeta;
}

type TransposedConfigValue = {
  locale: Locale;
  dir: "ltr" | "rtl";
  startHour: number;
  endHour: number;
  todayIso: string;
  mounted: boolean;
  nowMinutesOfDay: number | null;
  selectedAppointmentId: string | null;
  viewLabels: Record<View, string>;
  dayColumnHeader: string;
  noVisitsDay: string;
  medicalAlertLabel: string;
  showMiniCalendarButton: boolean;
  miniCalOpen: boolean;
  toggleMiniCalendarLabel: string;
  onToggleMiniCalendar?: () => void;
  onSelectAppointment?: (appointment: Appointment) => void;
  onRequestViewChange?: (view: View, nextDate?: Date) => void;
};

const TransposedConfigContext = createContext<TransposedConfigValue | null>(null);

export function toLocalIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseLocalIsoDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return SERVER_ANCHOR_DATE;
  return new Date(y, m - 1, d, 12, 0, 0);
}

function buildWallClockInterval(
  dateStr: string,
  timeStr: string,
  durationMinutes: number
): { start: Date; end: Date } {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh, mm] = timeStr.split(":").map(Number);
  const start = new Date(
    Number.isFinite(y) ? y : 2026,
    Number.isFinite(m) ? m - 1 : 10,
    Number.isFinite(d) ? d : 17,
    Number.isFinite(hh) ? hh : 9,
    Number.isFinite(mm) ? mm : 0,
    0,
    0
  );
  const safeDuration = Math.max(15, Number(durationMinutes) || 45);
  const end = new Date(start.getTime() + safeDuration * 60_000);
  return { start, end };
}

export function getAppointmentStatusBadgeClass(status: AppointmentStatus): string {
  switch (status) {
    case "confirmed":
      return "border-primary/30 bg-primary/15 text-foreground";
    case "checked_in":
      return "border-amber-500/35 bg-amber-500/15 text-amber-900 dark:text-amber-200";
    case "in_progress":
      return "border-purple-500/35 bg-purple-500/15 text-purple-900 dark:text-purple-200";
    case "completed":
      return "border-emerald-500/35 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200";
    case "no_show":
      return "border-destructive/35 bg-red-50 text-destructive dark:bg-red-950 dark:text-red-200";
    case "cancelled":
    default:
      return "border-border bg-muted text-muted-foreground";
  }
}

export function getAppointmentCardClasses(
  status: AppointmentStatus,
  isSelected: boolean,
  isCheckup = false
): string {
  const base = (() => {
    if (isCheckup && status === "confirmed") {
      return "border-sky-500/50 bg-sky-500/12 text-foreground hover:border-sky-500/80 hover:bg-sky-500/18";
    }
    switch (status) {
      case "confirmed":
        return "border-primary/40 bg-primary/12 text-foreground hover:border-primary/70 hover:bg-primary/18";
      case "checked_in":
        return "border-amber-500/45 bg-amber-500/12 text-foreground hover:border-amber-500/75 hover:bg-amber-500/18";
      case "in_progress":
        return "border-purple-500/45 bg-purple-500/12 text-foreground hover:border-purple-500/75 hover:bg-purple-500/18";
      case "completed":
        return "border-emerald-500/45 bg-emerald-500/12 text-foreground hover:border-emerald-500/75 hover:bg-emerald-500/18";
      case "no_show":
        return "border-destructive/40 bg-destructive/10 text-foreground hover:border-destructive/70";
      case "cancelled":
      default:
        return "border-border bg-muted/70 text-muted-foreground opacity-75";
    }
  })();
  return cn(
    base,
    isSelected && "ring-2 ring-ring ring-offset-1 ring-offset-card shadow-md"
  );
}

export function getAppointmentStatusDotClass(status: AppointmentStatus): string {
  switch (status) {
    case "confirmed":
      return "bg-primary";
    case "checked_in":
      return "bg-amber-500";
    case "in_progress":
      return "bg-purple-500";
    case "completed":
      return "bg-emerald-500";
    case "no_show":
      return "bg-destructive";
    case "cancelled":
    default:
      return "bg-muted-foreground";
  }
}

export async function fetchGoogleCalendarStatus(): Promise<boolean> {
  const res = await fetch("/api/google/calendar", { credentials: "include" });
  if (!res.ok) return false;
  const data = (await res.json().catch(() => ({}))) as { connected?: boolean };
  return Boolean(data.connected);
}

export async function connectGoogleCalendar(
  callbackURL: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const linkRes = await authClient.linkSocial({
      provider: "google",
      callbackURL,
    });
    if (linkRes?.error) {
      const signInRes = await authClient.signIn.social({
        provider: "google",
        callbackURL,
      });
      if (signInRes?.error) {
        return { ok: false, error: signInRes.error.message || "google_connect_failed" };
      }
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "google_connect_failed",
    };
  }
}

export async function syncAppointmentToGoogle(input: {
  appointmentId: string;
  date: string;
  time: string;
  durationMinutes: number;
  doctorName?: string;
}): Promise<{
  synced: boolean;
  eventId: string | null;
  templateUrl?: string;
  url?: string;
}> {
  const res = await fetch("/api/google/calendar", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as {
    synced?: boolean;
    eventId?: string | null;
    templateUrl?: string;
    url?: string;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || "google_sync_failed");
  }
  return {
    synced: Boolean(data.synced),
    eventId: data.eventId ?? null,
    templateUrl: data.templateUrl,
    url: data.url,
  };
}

function getCalendarCopy(locale: Locale) {
  if (locale === "ar") {
    return {
      today: "اليوم",
      previous: "السابق",
      next: "التالي",
      week: "الأسبوع",
      work_week: "أسبوع العمل",
      day: "اليوم",
      month: "الشهر",
      agenda: "الأجندة",
      date: "التاريخ",
      time: "الوقت",
      event: "الموعد",
      allDay: "طوال اليوم",
      noEventsInRange: "لا توجد مواعيد في هذه الفترة.",
      dayColumnHeader: "اليوم",
      noVisitsDay: "لا توجد زيارات",
      medicalAlert: "تنبيه طبي",
      confirmedByPatient: "مؤكد من المريض",
      syncedShort: "Google ✓",
      miniCalLabel: "التقويم الشهري",
      legendLabel: "دليل الحالات",
      googleConnectPrompt: "اربط حساب Google لتفعيل تذكيرات التقويم التلقائية للمواعيد.",
      googleConnected: "تقويم Google متصل",
      connectGoogle: "ربط Google",
      connectingGoogle: "جارٍ الربط…",
      syncSelectedGoogle: "مزامنة الموعد مع Google",
      syncingGoogle: "جارٍ المزامنة…",
      googleConnectError: "تعذّر ربط حساب Google حاليًا (تأكد من إعداد بيانات Google OAuth).",
      googleSyncError: "تعذّر مزامنة الموعد مع تقويم Google.",
      prevMonth: "الشهر السابق",
      nextMonth: "الشهر التالي",
      visitCount: "{count} مواعيد",
      showMore: (count: number) => `+${count} إضافية`,
    };
  }
  return {
    today: "Today",
    previous: "Previous",
    next: "Next",
    week: "Week",
    work_week: "Work week",
    day: "Day",
    month: "Month",
    agenda: "Agenda",
    date: "Date",
    time: "Time",
    event: "Appointment",
    allDay: "All day",
    noEventsInRange: "No appointments in this range.",
    dayColumnHeader: "Day",
    noVisitsDay: "No visits",
    medicalAlert: "Medical Alert",
    confirmedByPatient: "Confirmed by Patient",
    syncedShort: "Google ✓",
    miniCalLabel: "Mini calendar",
    legendLabel: "Status legend",
    googleConnectPrompt: "Sign in or link Google Calendar to enable automatic visit reminders.",
    googleConnected: "Google Calendar Connected",
    connectGoogle: "Connect Google",
    connectingGoogle: "Connecting…",
    syncSelectedGoogle: "Sync selected to Google",
    syncingGoogle: "Syncing…",
    googleConnectError: "Could not start Google Calendar linking (check Google OAuth configuration).",
    googleSyncError: "Could not sync appointment to Google Calendar.",
    prevMonth: "Previous month",
    nextMonth: "Next month",
    visitCount: "{count} visits",
    showMore: (count: number) => `+${count} more`,
  };
}

function intlLocaleTag(locale: Locale): string {
  return locale === "ar" ? "ar-u-nu-latn" : "en-US";
}

function formatHourHeading(hour: number, locale: Locale): string {
  const d = new Date(Date.UTC(2026, 0, 1, hour, 0, 0));
  return new Intl.DateTimeFormat(intlLocaleTag(locale), {
    timeZone: "UTC",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

type PositionedEvent = {
  event: ClinicCalendarEvent;
  lane: number;
  offsetPct: number;
  widthPct: number;
};

function layoutDayEvents(
  dayEvents: readonly ClinicCalendarEvent[],
  minHour: number,
  maxHour: number
): { items: PositionedEvent[]; laneCount: number } {
  const windowStartMin = minHour * 60;
  const windowEndMin = maxHour * 60;
  const totalWindowMin = Math.max(60, windowEndMin - windowStartMin);

  const sorted = [...dayEvents].sort((a, b) => {
    const diff = a.start.getTime() - b.start.getTime();
    if (diff !== 0) return diff;
    return b.end.getTime() - a.end.getTime();
  });

  const laneEnds: number[] = [];
  const items: PositionedEvent[] = [];

  for (const ev of sorted) {
    const startMin = ev.start.getHours() * 60 + ev.start.getMinutes();
    const rawDuration = Math.max(20, Math.round((ev.end.getTime() - ev.start.getTime()) / 60_000));
    const clampedStart = Math.max(windowStartMin, Math.min(windowEndMin - 15, startMin));
    const visualEnd = Math.min(windowEndMin, clampedStart + Math.max(rawDuration, 35));

    let assignedLane = laneEnds.findIndex((laneEnd) => laneEnd <= clampedStart);
    if (assignedLane === -1) {
      assignedLane = laneEnds.length;
      laneEnds.push(visualEnd);
    } else {
      laneEnds[assignedLane] = visualEnd;
    }

    const offsetPct = ((clampedStart - windowStartMin) / totalWindowMin) * 100;
    const widthPct = (Math.max(rawDuration, 30) / totalWindowMin) * 100;

    items.push({
      event: ev,
      lane: assignedLane,
      offsetPct,
      widthPct: Math.min(100 - offsetPct, widthPct),
    });
  }

  return { items, laneCount: Math.max(1, laneEnds.length) };
}

function TransposedScheduleGrid({
  days,
  events,
  isSingleDay,
}: {
  days: readonly Date[];
  events: readonly ClinicCalendarEvent[];
  isSingleDay: boolean;
}) {
  const ctx = useContext(TransposedConfigContext);
  const locale = ctx?.locale ?? "en";
  const baseStart = ctx?.startHour ?? DEFAULT_HOURS_START;
  const baseEnd = ctx?.endHour ?? DEFAULT_HOURS_END;
  const todayIso = ctx?.todayIso ?? "2026-11-17";
  const mounted = ctx?.mounted ?? false;
  const nowMinutesOfDay = ctx?.nowMinutesOfDay ?? null;
  const selectedId = ctx?.selectedAppointmentId ?? null;

  const { minHour, maxHour } = useMemo(() => {
    let minH = baseStart;
    let maxH = baseEnd;
    for (const ev of events) {
      const sh = ev.start.getHours();
      const eh = ev.end.getHours() + (ev.end.getMinutes() > 0 ? 1 : 0);
      if (sh < minH) minH = Math.max(0, sh);
      if (eh > maxH) maxH = Math.min(24, eh);
    }
    return { minHour: minH, maxHour: Math.max(minH + 1, maxH) };
  }, [baseStart, baseEnd, events]);

  const hours = useMemo(
    () => Array.from({ length: maxHour - minHour }, (_, i) => minHour + i),
    [minHour, maxHour]
  );

  const trackWidthPx = hours.length * HOUR_COL_WIDTH_PX;
  const windowStartMin = minHour * 60;
  const windowTotalMin = hours.length * 60;
  const nowOffsetPct =
    mounted &&
    nowMinutesOfDay !== null &&
    nowMinutesOfDay >= windowStartMin &&
    nowMinutesOfDay <= maxHour * 60
      ? ((nowMinutesOfDay - windowStartMin) / windowTotalMin) * 100
      : null;

  const tag = intlLocaleTag(locale);
  const dayWeekdayFmt = useMemo(
    () => new Intl.DateTimeFormat(tag, { weekday: "short" }),
    [tag]
  );
  const dayDateFmt = useMemo(
    () => new Intl.DateTimeFormat(tag, { month: "short", day: "numeric" }),
    [tag]
  );

  const eventsByDay = useMemo(() => {
    const map = new Map<string, ClinicCalendarEvent[]>();
    for (const ev of events) {
      const key = ev.resource.appointment.date || toLocalIsoDate(ev.start);
      const bucket = map.get(key) ?? [];
      bucket.push(ev);
      map.set(key, bucket);
    }
    return map;
  }, [events]);

  return (
    <div
      role="region"
      aria-label={ctx?.dayColumnHeader ?? "Schedule grid"}
      tabIndex={0}
      className="w-full overflow-x-auto bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <div style={{ minWidth: `${trackWidthPx + 132}px` }} className="w-full">
        {/* Top X-Axis: Time Intervals */}
        <div className="sticky top-0 z-20 flex border-b border-border bg-muted/40">
          <div className="sticky start-0 z-30 flex w-28 shrink-0 items-center border-e border-border bg-card px-3 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground sm:w-36">
            {ctx?.dayColumnHeader ?? "Day"}
          </div>
          <div
            className="grid flex-1"
            style={{ gridTemplateColumns: `repeat(${hours.length}, minmax(${HOUR_COL_WIDTH_PX}px, 1fr))` }}
          >
            {hours.map((hour) => (
              <div
                key={hour}
                className="flex items-center justify-between border-e border-border/70 px-2.5 py-2.5 text-xs font-medium text-muted-foreground last:border-e-0"
              >
                <span className="tabular-nums">{formatHourHeading(hour, locale)}</span>
                <span className="text-[11px] text-muted-foreground tabular-nums">:30</span>
              </div>
            ))}
          </div>
        </div>

        {/* Y-Axis Rows: Days on the start edge */}
        <div className="divide-y divide-border">
          {days.map((dayDate) => {
            const iso = toLocalIsoDate(dayDate);
            const isToday = mounted && iso === todayIso;
            const isFriday = dayDate.getDay() === 5;
            const dayEvents = eventsByDay.get(iso) ?? [];
            const { items, laneCount } = layoutDayEvents(dayEvents, minHour, maxHour);
            const rowHeightPx = isSingleDay
              ? Math.max(132, laneCount * LANE_HEIGHT_PX + 20)
              : Math.max(92, laneCount * LANE_HEIGHT_PX + 16);

            return (
              <div
                key={iso}
                className={cn(
                  "flex items-stretch transition-colors",
                  isToday && "bg-primary/5",
                  isFriday && !isToday && "bg-muted/25"
                )}
              >
                {/* Sticky Day Cell */}
                <div
                  className={cn(
                    "sticky start-0 z-10 flex w-28 shrink-0 flex-col justify-center border-e border-border px-2.5 py-2 sm:w-36 sm:px-3",
                    isToday ? "bg-primary/10" : "bg-card"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => ctx?.onRequestViewChange?.("day", dayDate)}
                    className="flex min-h-11 w-full flex-col items-start justify-center rounded-xl px-1.5 py-1 text-start transition-colors hover:bg-muted/70 focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <div className="flex w-full items-center justify-between gap-1.5">
                      <span
                        className={cn(
                          "text-xs font-semibold uppercase tracking-wide",
                          isToday ? "text-brand-link" : "text-muted-foreground"
                        )}
                      >
                        {dayWeekdayFmt.format(dayDate)}
                      </span>
                      {dayEvents.length > 0 && (
                        <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-secondary px-1.5 py-0.5 text-[11px] font-semibold text-secondary-foreground tabular-nums">
                          {dayEvents.length}
                        </span>
                      )}
                    </div>
                    <span
                      className={cn(
                        "mt-0.5 inline-flex items-center rounded-md text-sm font-semibold tabular-nums",
                        isToday ? "text-brand-link" : "text-foreground"
                      )}
                    >
                      {dayDateFmt.format(dayDate)}
                    </span>
                  </button>
                </div>

                {/* Horizontal Timeline Track */}
                <div
                  className="relative flex-1"
                  style={{ minHeight: `${rowHeightPx}px` }}
                >
                  {/* Vertical Hour & Half-Hour Grid Lines */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 grid"
                    style={{
                      gridTemplateColumns: `repeat(${hours.length}, minmax(${HOUR_COL_WIDTH_PX}px, 1fr))`,
                    }}
                  >
                    {hours.map((hour) => (
                      <div key={hour} className="relative border-e border-border/60 last:border-e-0">
                        <div className="absolute inset-y-0 start-1/2 border-e border-dashed border-border/35" />
                      </div>
                    ))}
                  </div>

                  {/* Current Time Indicator (only post-hydration on today) */}
                  {isToday && nowOffsetPct !== null && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-destructive"
                      style={{ insetInlineStart: `${nowOffsetPct}%` }}
                    >
                      <span className="absolute -top-1 -start-1 size-2.5 rounded-full bg-destructive" />
                    </div>
                  )}

                  {/* Empty state hint for single day */}
                  {dayEvents.length === 0 && isSingleDay && (
                    <div className="flex h-full items-center justify-center px-4 text-sm text-muted-foreground">
                      {ctx?.noVisitsDay ?? "No visits"}
                    </div>
                  )}

                  {/* Appointment Cards */}
                  {items.map(({ event, lane, offsetPct, widthPct }) => {
                    const meta = event.resource;
                    const appt = meta.appointment;
                    const isSelected = selectedId ? selectedId === appt.id : meta.isSelected;
                    return (
                      <button
                        key={event.id}
                        type="button"
                        onClick={() => ctx?.onSelectAppointment?.(appt)}
                        style={{
                          top: `${lane * LANE_HEIGHT_PX + 8}px`,
                          height: `${LANE_HEIGHT_PX - 12}px`,
                          insetInlineStart: `${offsetPct}%`,
                          width: `${widthPct}%`,
                        }}
                        className={cn(
                          "absolute z-10 flex min-h-11 flex-col justify-between overflow-hidden rounded-xl border px-2.5 py-1.5 text-start shadow-xs transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                          getAppointmentCardClasses(appt.status, isSelected, meta.isCheckup)
                        )}
                      >
                        <div className="flex w-full items-center justify-between gap-1.5">
                          <span className="truncate text-xs font-semibold text-foreground">
                            {meta.primaryTitle}
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {meta.isCheckup && (
                              <span
                                title={meta.checkupLabel}
                                aria-label={meta.checkupLabel}
                                className="inline-flex items-center gap-0.5 rounded-full bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-900 dark:text-sky-200"
                              >
                                <CalendarCheck2 aria-hidden="true" className="size-2.5 shrink-0" />
                              </span>
                            )}
                            {meta.alert?.hasMedicalAlert && (
                              <span
                                title={meta.medicalAlertLabel}
                                className="inline-flex size-4 items-center justify-center rounded-full bg-destructive text-white"
                              >
                                <AlertTriangle aria-hidden="true" className="size-2.5" />
                                <span className="sr-only">{meta.medicalAlertLabel}</span>
                              </span>
                            )}
                            <span
                              className={cn(
                                "inline-block size-2 rounded-full",
                                getAppointmentStatusDotClass(appt.status)
                              )}
                            />
                          </div>
                        </div>

                        <div className="flex w-full items-center gap-1.5 text-[11px] text-muted-foreground">
                          <span className="shrink-0 font-medium text-foreground/85 tabular-nums">
                            {meta.formattedTime}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">
                            {meta.isCheckup ? `${meta.checkupLabel} · ` : ""}
                            {meta.primaryLabel === "service"
                              ? meta.showDoctor
                                ? meta.doctorName
                                : appt.date
                              : meta.serviceTitle}
                          </span>
                        </div>

                        <div className="flex w-full items-center justify-between gap-1.5 text-[11px]">
                          <span
                            className={cn(
                              "inline-flex items-center truncate rounded-md border px-1.5 py-0.2 font-medium",
                              getAppointmentStatusBadgeClass(appt.status)
                            )}
                          >
                            {meta.statusLabel}
                          </span>
                          <span className="flex min-w-0 items-center gap-1 truncate text-muted-foreground">
                            {meta.primaryLabel === "patient" && meta.showDoctor && (
                              <span className="inline-flex items-center gap-0.5 truncate">
                                <Stethoscope aria-hidden="true" className="size-3 shrink-0" />
                                <span className="truncate">{meta.doctorName}</span>
                              </span>
                            )}
                            {meta.showPhone && appt.phone && (
                              <span className="inline-flex items-center gap-0.5 truncate tabular-nums">
                                <Phone aria-hidden="true" className="size-3 shrink-0" />
                                <span className="truncate">{appt.phone}</span>
                              </span>
                            )}
                            {(meta.primaryLabel === "service" || (!meta.showDoctor && !meta.showPhone)) && appt.calendarSynced && (
                              <span className="inline-flex items-center gap-0.5 text-emerald-800 dark:text-emerald-200">
                                <CheckCircle2 aria-hidden="true" className="size-3 shrink-0" />
                                <span>{meta.syncedLabel}</span>
                              </span>
                            )}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

type TransposedViewComponent = ComponentType<ViewProps<ClinicCalendarEvent>> &
  ViewStatic & {
    range: (date: Date, options: { localizer: DateLocalizer }) => Date[];
  };

const TransposedWeekViewImpl = (props: ViewProps<ClinicCalendarEvent>) => {
  const anchor = props.date instanceof Date ? props.date : parseLocalIsoDate(String(props.date));
  const days = useMemo(
    () => TransposedWeekView.range(anchor, { localizer: props.localizer as DateLocalizer }),
    [anchor, props.localizer]
  );
  return (
    <TransposedScheduleGrid
      days={days}
      events={(props.events ?? []) as ClinicCalendarEvent[]}
      isSingleDay={false}
    />
  );
};

export const TransposedWeekView: TransposedViewComponent = Object.assign(TransposedWeekViewImpl, {
  range(date: Date, { localizer }: { localizer: DateLocalizer }): Date[] {
    const first = localizer.startOfWeek("");
    const start = localizer.startOf(date, "week", first);
    const end = localizer.endOf(date, "week", first);
    return localizer.range(start, end, "day");
  },
  navigate(date: Date, action: NavigateAction, { localizer }: { localizer: DateLocalizer }): Date {
    switch (action) {
      case Navigate.PREVIOUS:
        return localizer.add(date, -1, "week");
      case Navigate.NEXT:
        return localizer.add(date, 1, "week");
      default:
        return date;
    }
  },
  title(date: Date, { localizer }: TitleOptions): string {
    const loc = (localizer as DateLocalizer | undefined) ?? calendarLocalizer;
    const range = TransposedWeekView.range(date, { localizer: loc });
    return loc.format({ start: range[0], end: range[range.length - 1] }, "dayRangeHeaderFormat");
  },
});

const TransposedDayViewImpl = (props: ViewProps<ClinicCalendarEvent>) => {
  const anchor = props.date instanceof Date ? props.date : parseLocalIsoDate(String(props.date));
  const days = useMemo(
    () => TransposedDayView.range(anchor, { localizer: props.localizer as DateLocalizer }),
    [anchor, props.localizer]
  );
  return (
    <TransposedScheduleGrid
      days={days}
      events={(props.events ?? []) as ClinicCalendarEvent[]}
      isSingleDay
    />
  );
};

export const TransposedDayView: TransposedViewComponent = Object.assign(TransposedDayViewImpl, {
  range(date: Date, { localizer }: { localizer: DateLocalizer }): Date[] {
    return [localizer.startOf(date, "day")];
  },
  navigate(date: Date, action: NavigateAction, { localizer }: { localizer: DateLocalizer }): Date {
    switch (action) {
      case Navigate.PREVIOUS:
        return localizer.add(date, -1, "day");
      case Navigate.NEXT:
        return localizer.add(date, 1, "day");
      default:
        return date;
    }
  },
  title(date: Date, { localizer }: TitleOptions): string {
    const loc = (localizer as DateLocalizer | undefined) ?? calendarLocalizer;
    return loc.format(date, "dayHeaderFormat");
  },
});

function MiniCalendarPanel({
  currentDate,
  todayIso,
  mounted,
  locale,
  appointmentDates,
  onSelectDate,
}: {
  currentDate: Date;
  todayIso: string;
  mounted: boolean;
  locale: Locale;
  appointmentDates: ReadonlySet<string>;
  onSelectDate: (d: Date) => void;
}) {
  const copy = getCalendarCopy(locale);
  const tag = intlLocaleTag(locale);
  const [monthOffset, setMonthOffset] = useState(0);

  const visibleMonthDate = useMemo(() => {
    return new Date(currentDate.getFullYear(), currentDate.getMonth() + monthOffset, 1, 12, 0, 0);
  }, [currentDate, monthOffset]);

  const monthHeading = useMemo(
    () =>
      new Intl.DateTimeFormat(tag, { month: "long", year: "numeric" }).format(
        visibleMonthDate
      ),
    [tag, visibleMonthDate]
  );

  const weekdayHeaders = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(tag, { weekday: "narrow" });
    return Array.from({ length: 7 }, (_, dayIdx) => {
      return fmt.format(new Date(Date.UTC(2026, 10, 15 + dayIdx, 12, 0, 0)));
    });
  }, [tag]);

  const calendarCells = useMemo(() => {
    const year = visibleMonthDate.getFullYear();
    const month = visibleMonthDate.getMonth();
    const firstOfMonth = new Date(year, month, 1, 12, 0, 0);
    const startWeekday = firstOfMonth.getDay();
    const startGrid = new Date(year, month, 1 - startWeekday, 12, 0, 0);
    return Array.from({ length: 42 }, (_, idx) => {
      const cell = new Date(
        startGrid.getFullYear(),
        startGrid.getMonth(),
        startGrid.getDate() + idx,
        12,
        0,
        0
      );
      return {
        date: cell,
        iso: toLocalIsoDate(cell),
        inMonth: cell.getMonth() === month,
      };
    });
  }, [visibleMonthDate]);

  const selectedIso = toLocalIsoDate(currentDate);

  return (
    <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-3.5 shadow-xl ring-1 ring-border/60">
      <div className="mb-2 flex items-center justify-between gap-1">
        <span className="text-sm font-semibold text-foreground">{monthHeading}</span>
        <div className="flex items-center gap-0.5">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={copy.prevMonth}
            onClick={() => setMonthOffset((v) => v - 1)}
            className="min-h-11 min-w-11 rounded-lg"
          >
            <ChevronLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={copy.nextMonth}
            onClick={() => setMonthOffset((v) => v + 1)}
            className="min-h-11 min-w-11 rounded-lg"
          >
            <ChevronRight aria-hidden="true" className="size-4 rtl:rotate-180" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-0.5 text-center text-[11px] font-medium text-muted-foreground">
        {weekdayHeaders.map((hdr, idx) => (
          <div key={idx} className="py-1">
            {hdr}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-0.5">
        {calendarCells.map(({ date, iso, inMonth }) => {
          const isSelected = iso === selectedIso;
          const isToday = mounted && iso === todayIso;
          const hasEvents = appointmentDates.has(iso);
          return (
            <button
              key={iso}
              type="button"
              onClick={() => {
                setMonthOffset(0);
                onSelectDate(date);
              }}
              className={cn(
                "relative flex min-h-11 w-full flex-col items-center justify-center rounded-lg text-xs font-medium tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                !inMonth && "text-muted-foreground",
                inMonth && !isSelected && !isToday && "text-foreground hover:bg-muted",
                isToday && !isSelected && "bg-primary/15 font-semibold text-brand-link",
                isSelected && "bg-primary font-semibold text-primary-foreground"
              )}
            >
              <span>{date.getDate()}</span>
              {hasEvents && (
                <span
                  className={cn(
                    "mt-0.5 size-1 rounded-full",
                    isSelected ? "bg-primary-foreground" : "bg-primary"
                  )}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

type MiniCalendarConfigValue = {
  open: boolean;
  currentDate: Date;
  todayIso: string;
  mounted: boolean;
  locale: Locale;
  appointmentDates: ReadonlySet<string>;
  onSelectDate: (d: Date) => void;
  onClose: () => void;
};

const MiniCalendarContext = createContext<MiniCalendarConfigValue | null>(null);

function CalendarToolbar(props: ToolbarProps<ClinicCalendarEvent>) {
  const ctx = useContext(TransposedConfigContext);
  const miniCal = useContext(MiniCalendarContext);
  const messages = props.localizer.messages;
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const isMiniCalOpen = Boolean(miniCal?.open);
  const onCloseMiniCal = miniCal?.onClose;

  useEffect(() => {
    if (!isMiniCalOpen || !onCloseMiniCal) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        onCloseMiniCal();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseMiniCal();
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMiniCalOpen, onCloseMiniCal]);

  return (
    <div className="relative z-30 rounded-t-2xl border-b border-border bg-card">
      <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => props.onNavigate(Navigate.TODAY)}
            className="min-h-11 rounded-xl px-3.5 font-medium"
          >
            {messages.today}
          </Button>

          <div className="inline-flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={String(messages.previous ?? "Previous")}
              onClick={() => props.onNavigate(Navigate.PREVIOUS)}
              className="min-h-11 min-w-11 rounded-xl"
            >
              <ChevronLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={String(messages.next ?? "Next")}
              onClick={() => props.onNavigate(Navigate.NEXT)}
              className="min-h-11 min-w-11 rounded-xl"
            >
              <ChevronRight aria-hidden="true" className="size-4 rtl:rotate-180" />
            </Button>
          </div>

          {ctx?.showMiniCalendarButton ? (
            <div ref={popoverRef} className="relative inline-flex">
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-expanded={ctx.miniCalOpen}
                aria-haspopup="dialog"
                onClick={ctx.onToggleMiniCalendar}
                className="ms-1 min-h-11 gap-2 rounded-xl px-3.5 text-sm font-semibold tracking-tight text-foreground sm:text-base"
              >
                <CalendarDays aria-hidden="true" className="size-4 text-primary" />
                <span>{props.label}</span>
                <span className="sr-only"> — {ctx.toggleMiniCalendarLabel}</span>
                <ChevronDown
                  aria-hidden="true"
                  className={cn(
                    "size-4 text-muted-foreground transition-transform duration-200",
                    ctx.miniCalOpen && "rotate-180"
                  )}
                />
              </Button>

              <AnimatePresence initial={false}>
                {miniCal?.open && (
                  <motion.div
                    key="mini-calendar-popover"
                    role="dialog"
                    aria-label={ctx.toggleMiniCalendarLabel}
                    data-slot="mini-calendar-popover"
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.16, ease: "easeOut" }}
                    className="absolute start-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2.5rem)]"
                  >
                    <MiniCalendarPanel
                      currentDate={miniCal.currentDate}
                      todayIso={miniCal.todayIso}
                      mounted={miniCal.mounted}
                      locale={miniCal.locale}
                      appointmentDates={miniCal.appointmentDates}
                      onSelectDate={miniCal.onSelectDate}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <h2 className="ms-1 text-base font-semibold tracking-tight text-foreground sm:text-lg">
              {props.label}
            </h2>
          )}
        </div>

        <div
          role="group"
          aria-label={ctx?.dayColumnHeader ?? "Calendar views"}
          className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border bg-muted/50 p-1"
        >
          {CALENDAR_VIEWS_ORDER.map((viewKey) => {
            const isActive = props.view === viewKey;
            const label = ctx?.viewLabels[viewKey] ?? String(messages[viewKey] ?? viewKey);
            return (
              <Button
                key={viewKey}
                type="button"
                variant={isActive ? "default" : "ghost"}
                size="sm"
                onClick={() => props.onView(viewKey)}
                aria-pressed={isActive}
                className={cn(
                  "min-h-11 rounded-lg px-3 text-xs font-semibold sm:text-sm",
                  isActive ? "shadow-xs" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {label}
              </Button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function MonthOrAgendaEvent({ event }: EventProps<ClinicCalendarEvent>) {
  const meta = event.resource;
  return (
    <div className="flex items-center justify-between gap-1 text-xs leading-tight">
      <span className="truncate font-medium">
        {meta.isCheckup && (
          <CalendarCheck2
            aria-label={meta.checkupLabel}
            className="me-1 inline size-3 shrink-0 text-sky-600 dark:text-sky-300"
          />
        )}
        <span className="tabular-nums opacity-85">{meta.formattedTime}</span>{" "}
        {meta.primaryTitle}
      </span>
      {meta.alert?.hasMedicalAlert && (
        <AlertTriangle
          aria-label={meta.medicalAlertLabel}
          className="size-3 shrink-0 text-destructive"
        />
      )}
    </div>
  );
}

function AgendaEventRow({ event }: EventProps<ClinicCalendarEvent>) {
  const meta = event.resource;
  const appt = meta.appointment;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-1">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-foreground">{meta.primaryTitle}</span>
          {meta.isCheckup && (
            <Badge
              variant="outline"
              className="border-sky-500/40 bg-sky-500/12 text-sky-900 dark:text-sky-200"
            >
              <CalendarCheck2 aria-hidden="true" className="size-3" />
              {meta.checkupLabel}
            </Badge>
          )}
          <Badge variant="outline" className={getAppointmentStatusBadgeClass(appt.status)}>
            {meta.statusLabel}
          </Badge>
          {meta.alert?.hasMedicalAlert && (
            <Badge variant="destructive">
              <AlertTriangle aria-hidden="true" className="size-3" />
              {meta.medicalAlertLabel}
            </Badge>
          )}
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {meta.primaryLabel === "service"
            ? meta.showDoctor
              ? meta.doctorName
              : ""
            : `${meta.serviceTitle}${meta.showDoctor ? ` · ${meta.doctorName}` : ""}`}
          {meta.showPhone && appt.phone ? ` · ${appt.phone}` : ""}
        </p>
      </div>
    </div>
  );
}

function CustomDateHeader({ label, onDrillDown, isOffRange }: DateHeaderProps) {
  return (
    <button
      type="button"
      onClick={onDrillDown}
      className={cn(
        "inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-1.5 text-xs font-medium transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring",
        isOffRange ? "text-muted-foreground" : "text-foreground"
      )}
    >
      <span className="tabular-nums">{label}</span>
    </button>
  );
}

const MOBILE_QUERY = "(max-width: 767px)";
function subscribeMobile(listener: () => void) {
  const mq = window.matchMedia(MOBILE_QUERY);
  mq.addEventListener("change", listener);
  return () => mq.removeEventListener("change", listener);
}
function useIsMobileViewport(): boolean {
  return useSyncExternalStore(
    subscribeMobile,
    () => window.matchMedia(MOBILE_QUERY).matches,
    () => false
  );
}

/** Phone-style month grid: compact day tiles with status bars + selected-day list below. */
function MobileMonthView({
  events,
  currentDate,
  todayIso,
  locale,
  onSelectDate,
  onSelectAppointment,
  selectedAppointmentId,
}: {
  events: ClinicCalendarEvent[];
  currentDate: Date;
  todayIso: string;
  locale: Locale;
  onSelectDate: (d: Date) => void;
  onSelectAppointment?: (appointment: Appointment) => void;
  selectedAppointmentId: string | null;
}) {
  const tag = intlLocaleTag(locale);
  const selectedIso = toLocalIsoDate(currentDate);
  const month = currentDate.getMonth();

  const byDay = useMemo(() => {
    const map = new Map<string, ClinicCalendarEvent[]>();
    for (const ev of events) {
      const iso = ev.resource.appointment.date;
      const list = map.get(iso);
      if (list) list.push(ev);
      else map.set(iso, [ev]);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.start.getTime() - b.start.getTime());
    }
    return map;
  }, [events]);

  const weeks = useMemo(() => {
    const first = new Date(currentDate.getFullYear(), month, 1, 12);
    const gridStart = new Date(first);
    gridStart.setDate(1 - first.getDay()); // Sunday-first
    const daysInMonth = new Date(currentDate.getFullYear(), month + 1, 0).getDate();
    const rows = Math.ceil((first.getDay() + daysInMonth) / 7);
    return Array.from({ length: rows }, (_, w) =>
      Array.from({ length: 7 }, (_, d) => {
        const day = new Date(gridStart);
        day.setDate(gridStart.getDate() + w * 7 + d);
        return day;
      })
    );
  }, [currentDate, month]);

  const weekdayFmt = new Intl.DateTimeFormat(tag, { weekday: "narrow" });
  const longFmt = new Intl.DateTimeFormat(tag, { weekday: "short" });
  const selectedEvents = byDay.get(selectedIso) ?? [];

  return (
    <div className="px-3 pb-4 pt-3">
      <div className="mb-1.5 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-muted-foreground">
        {weeks[0].map((day) => (
          <span
            key={day.getDay()}
            className={cn((day.getDay() === 0 || day.getDay() === 6) && "text-destructive")}
          >
            {weekdayFmt.format(day)}
          </span>
        ))}
      </div>
      <div className="grid gap-1">
        {weeks.map((week) => (
          <div key={toLocalIsoDate(week[0])} className="grid grid-cols-7 gap-1">
            {week.map((day) => {
              const iso = toLocalIsoDate(day);
              const dayEvents = byDay.get(iso) ?? [];
              const inMonth = day.getMonth() === month;
              const isToday = iso === todayIso;
              const isSelected = iso === selectedIso;
              const weekend = day.getDay() === 0 || day.getDay() === 6;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => onSelectDate(day)}
                  aria-pressed={isSelected}
                  aria-label={`${day.toLocaleDateString(tag, { dateStyle: "full" })}${
                    dayEvents.length ? `, ${dayEvents.length}` : ""
                  }`}
                  className={cn(
                    "flex min-h-14 flex-col items-center gap-1 rounded-lg border border-transparent px-0.5 py-1.5 transition-colors",
                    dayEvents.length ? "bg-primary/10" : "bg-muted/50",
                    !inMonth && "text-muted-foreground",
                    isSelected && "border-foreground/60"
                  )}
                >
                  <span
                    className={cn(
                      "grid size-6 place-items-center rounded-md text-sm font-semibold tabular-nums",
                      weekend && inMonth && "text-destructive",
                      isToday && "bg-foreground text-background"
                    )}
                  >
                    {day.getDate()}
                  </span>
                  <span className="flex w-full flex-col gap-0.5 px-1">
                    {dayEvents.slice(0, 3).map((ev) => (
                      <span
                        key={ev.id}
                        className={cn(
                          "h-[3px] w-full rounded-full",
                          getAppointmentStatusDotClass(ev.resource.appointment.status)
                        )}
                      />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="mt-5 flex items-baseline gap-2">
        <span className="text-3xl font-bold tabular-nums">{currentDate.getDate()}</span>
        <span className="text-sm font-bold uppercase">{longFmt.format(currentDate)}</span>
        <span className="text-xs text-muted-foreground">({selectedEvents.length})</span>
      </div>
      <ul className="mt-3 space-y-2">
        {selectedEvents.map((ev) => {
          const meta = ev.resource;
          return (
            <li key={ev.id}>
              <button
                type="button"
                onClick={() => onSelectAppointment?.(meta.appointment)}
                className={cn(
                  "flex min-h-11 w-full items-center gap-3 rounded-xl bg-muted/50 px-3 py-2.5 text-start",
                  selectedAppointmentId === ev.id && "ring-2 ring-primary"
                )}
              >
                <span
                  className={cn(
                    "h-9 w-1 shrink-0 rounded-full",
                    getAppointmentStatusDotClass(meta.appointment.status)
                  )}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    <span className="tabular-nums">{meta.formattedTime}</span> · {meta.primaryTitle}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {meta.primaryLabel === "service"
                      ? meta.showDoctor
                        ? meta.doctorName
                        : meta.statusLabel
                      : `${meta.serviceTitle} · ${meta.statusLabel}`}
                  </span>
                </span>
                {meta.alert?.hasMedicalAlert && (
                  <AlertTriangle
                    aria-label={meta.medicalAlertLabel}
                    className="size-4 shrink-0 text-destructive"
                  />
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function normalizePhoneForFilter(value: string): string {
  return value.replace(/[^0-9+]/g, "").toLowerCase();
}

export function ClinicBigCalendar({
  appointments,
  services,
  doctors,
  alertsByEmail,
  selectedAppointmentId = null,
  onSelectAppointment,
  onAppointmentSynced,
  showDoctor = false,
  showPhone = false,
  primaryLabel = "patient",
  showMiniCalendar = true,
  showFilters = true,
  showAccountPhoneFilters = false,
  showGoogleSyncBar = true,
  initialView = "week",
  initialDate,
  workingHoursStartHour = DEFAULT_HOURS_START,
  workingHoursEndHour = DEFAULT_HOURS_END,
  callbackURL,
  title,
  subtitle,
  className,
}: ClinicBigCalendarProps) {
  const { locale, dir, t, formatTime } = useI18n();
  const { mounted, now } = useHydrationSafeNow();
  const isMobile = useIsMobileViewport();
  const copy = useMemo(() => getCalendarCopy(locale), [locale]);

  const anchorDate = useMemo(
    () => (initialDate ? parseLocalIsoDate(initialDate) : SERVER_ANCHOR_DATE),
    [initialDate]
  );

  const [view, setView] = useState<View>(initialView);
  const [userSelectedDate, setUserSelectedDate] = useState<Date | null>(null);
  const [miniCalOpen, setMiniCalOpen] = useState(false);
  const [accountFilter, setAccountFilter] = useState("all");
  const [phoneFilter, setPhoneFilter] = useState("");
  const [doctorFilter, setDoctorFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [googleStatus, setGoogleStatus] = useState<CalendarGoogleStatus>(
    showGoogleSyncBar ? "loading" : "disconnected"
  );
  const [connectingGoogle, setConnectingGoogle] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [googleError, setGoogleError] = useState("");

  useEffect(() => {
    if (!showGoogleSyncBar) return;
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
  }, [showGoogleSyncBar]);

  const effectiveToday = mounted ? now : anchorDate;
  const todayIso = toLocalIsoDate(effectiveToday);
  const currentDate = userSelectedDate ?? (mounted && !initialDate ? effectiveToday : anchorDate);
  const nowMinutesOfDay = mounted ? now.getHours() * 60 + now.getMinutes() : null;

  const serviceMap = useMemo(() => new Map(services.map((s) => [s.id, s])), [services]);
  const doctorMap = useMemo(() => new Map(doctors.map((d) => [d.id, d])), [doctors]);

  // Cancelled appointments are never displayed on active calendars across all 4 dashboards.
  const activeCalendarSource = useMemo(
    () => appointments.filter((a) => a.status !== "cancelled"),
    [appointments]
  );

  const accountOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const appt of activeCalendarSource) {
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
  }, [activeCalendarSource, t.calendarFilters.allAccounts]);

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
      { value: "all", label: t.calendarFilters.allActive },
      { value: "checkup", label: t.calendarFilters.onlyCheckups },
      { value: "confirmed", label: t.status.confirmed },
      { value: "checked_in", label: t.status.checked_in },
      { value: "in_progress", label: t.status.in_progress },
      { value: "completed", label: t.calendarFilters.doneCompleted },
      { value: "no_show", label: t.status.no_show },
    ],
    [t.calendarFilters, t.status]
  );

  const filteredAppointments = useMemo(() => {
    const normalizedPhone = normalizePhoneForFilter(phoneFilter.trim());
    const q = searchQuery.trim().toLowerCase();

    return activeCalendarSource.filter((appt) => {
      if (showAccountPhoneFilters && accountFilter !== "all") {
        if (appt.email.trim().toLowerCase() !== accountFilter.toLowerCase()) return false;
      }
      if (showAccountPhoneFilters && normalizedPhone) {
        const apptPhone = normalizePhoneForFilter(appt.phone ?? "");
        if (!apptPhone.includes(normalizedPhone)) return false;
      }
      if (showDoctor && doctors.length > 1 && doctorFilter !== "all") {
        if (appt.doctorId !== doctorFilter) return false;
      }
      if (categoryFilter === "checkup") {
        if (appt.reasonCategory !== "checkup") return false;
      } else if (categoryFilter !== "all") {
        if (appt.status !== categoryFilter) return false;
      }
      if (q) {
        const srv = serviceMap.get(appt.serviceId);
        const doc = doctorMap.get(appt.doctorId);
        const srvTitle = srv ? localizedService(srv, locale).title : appt.serviceId;
        const docName = doc ? localizedDoctor(doc, locale).name : appt.doctorId;
        const haystack = `${appt.patientName} ${appt.email} ${appt.phone} ${srvTitle} ${docName} ${appt.note ?? ""}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    activeCalendarSource,
    showAccountPhoneFilters,
    accountFilter,
    phoneFilter,
    showDoctor,
    doctors.length,
    doctorFilter,
    categoryFilter,
    searchQuery,
    serviceMap,
    doctorMap,
    locale,
  ]);

  const hasActiveFilters =
    accountFilter !== "all" ||
    Boolean(phoneFilter.trim()) ||
    doctorFilter !== "all" ||
    categoryFilter !== "all" ||
    Boolean(searchQuery.trim());

  const clearFilters = () => {
    setAccountFilter("all");
    setPhoneFilter("");
    setDoctorFilter("all");
    setCategoryFilter("all");
    setSearchQuery("");
  };

  const calendarEvents: ClinicCalendarEvent[] = useMemo(() => {
    return filteredAppointments.map((appt) => {
      const srv = serviceMap.get(appt.serviceId);
      const doc = doctorMap.get(appt.doctorId);
      const serviceTitle = srv ? localizedService(srv, locale).title : appt.serviceId;
      const doctorName = doc ? localizedDoctor(doc, locale).name : appt.doctorId;
      const durationMinutes = srv?.durationMinutes ?? 45;
      const { start, end } = buildWallClockInterval(appt.date, appt.time, durationMinutes);
      const alert = alertsByEmail?.[appt.email.toLowerCase()];
      const statusLabel = t.status[appt.status] ?? appt.status;
      const formattedTime = formatTime(appt.time);
      const isCheckup = appt.reasonCategory === "checkup";

      const primaryTitle = primaryLabel === "service" ? serviceTitle : appt.patientName;

      return {
        id: appt.id,
        title:
          primaryLabel === "service"
            ? `${serviceTitle} · ${doctorName}`
            : `${appt.patientName} · ${serviceTitle}`,
        start,
        end,
        resource: {
          appointment: appt,
          primaryTitle,
          primaryLabel,
          serviceTitle,
          doctorName,
          durationMinutes,
          isCheckup,
          checkupLabel: t.checkups.badge,
          alert,
          showDoctor,
          showPhone,
          isSelected: selectedAppointmentId === appt.id,
          statusLabel,
          formattedTime,
          medicalAlertLabel: copy.medicalAlert,
          confirmedLabel: copy.confirmedByPatient,
          syncedLabel: copy.syncedShort,
        },
      };
    });
  }, [
    filteredAppointments,
    serviceMap,
    doctorMap,
    locale,
    alertsByEmail,
    t.status,
    t.checkups.badge,
    formatTime,
    primaryLabel,
    showDoctor,
    showPhone,
    selectedAppointmentId,
    copy,
  ]);

  const appointmentDates = useMemo(
    () => new Set(filteredAppointments.map((a) => a.date)),
    [filteredAppointments]
  );

  const selectedAppointment = useMemo(
    () =>
      selectedAppointmentId
        ? filteredAppointments.find((a) => a.id === selectedAppointmentId) ?? null
        : null,
    [filteredAppointments, selectedAppointmentId]
  );

  const handleNavigate = useCallback(
    (nextDate: Date, _view: View, action: NavigateAction) => {
      if (action === Navigate.TODAY) {
        setUserSelectedDate(new Date());
      } else {
        setUserSelectedDate(nextDate);
      }
    },
    []
  );

  const handleRequestViewChange = useCallback((nextView: View, nextDate?: Date) => {
    if (nextDate) setUserSelectedDate(nextDate);
    setView(nextView);
  }, []);

  const handleConnectGoogle = async () => {
    setGoogleError("");
    setConnectingGoogle(true);
    const targetUrl =
      callbackURL ||
      (typeof window !== "undefined" ? window.location.pathname : "/");
    const result = await connectGoogleCalendar(targetUrl);
    if (!result.ok) {
      setGoogleError(copy.googleConnectError);
    }
    setConnectingGoogle(false);
  };

  const handleSyncSelected = async () => {
    if (!selectedAppointment) return;
    setGoogleError("");
    setSyncingId(selectedAppointment.id);
    try {
      const srv = serviceMap.get(selectedAppointment.serviceId);
      const doc = doctorMap.get(selectedAppointment.doctorId);
      const result = await syncAppointmentToGoogle({
        appointmentId: selectedAppointment.id,
        date: selectedAppointment.date,
        time: selectedAppointment.time,
        durationMinutes: srv?.durationMinutes ?? 45,
        doctorName: doc?.name,
      });
      onAppointmentSynced?.(selectedAppointment.id, result.eventId);
      if (!result.synced && result.templateUrl) {
        window.open(result.templateUrl, "_blank", "noopener,noreferrer");
      }
    } catch {
      setGoogleError(copy.googleSyncError);
    } finally {
      setSyncingId(null);
    }
  };

  const calendarMessages: Messages<ClinicCalendarEvent> = useMemo(
    () => ({
      today: copy.today,
      previous: copy.previous,
      next: copy.next,
      week: copy.week,
      work_week: copy.work_week,
      day: copy.day,
      month: copy.month,
      agenda: copy.agenda,
      date: copy.date,
      time: copy.time,
      event: copy.event,
      allDay: copy.allDay,
      noEventsInRange: copy.noEventsInRange,
      showMore: copy.showMore,
    }),
    [copy]
  );

  const calendarFormats: Formats = useMemo(() => {
    const tag = intlLocaleTag(locale);
    const monthFmt = new Intl.DateTimeFormat(tag, { month: "long", year: "numeric" });
    const weekdayFmt = new Intl.DateTimeFormat(tag, { weekday: "short" });
    const dayNumFmt = new Intl.DateTimeFormat(tag, { day: "numeric" });
    const dayHeaderFmt = new Intl.DateTimeFormat(tag, {
      weekday: "long",
      month: "short",
      day: "numeric",
    });
    const rangeFmt = new Intl.DateTimeFormat(tag, { month: "short", day: "numeric" });
    const timeFmt = new Intl.DateTimeFormat(tag, { hour: "numeric", minute: "2-digit" });

    return {
      monthHeaderFormat: (d: Date) => monthFmt.format(d),
      weekdayFormat: (d: Date) => weekdayFmt.format(d),
      dateFormat: (d: Date) => dayNumFmt.format(d),
      dayHeaderFormat: (d: Date) => dayHeaderFmt.format(d),
      dayRangeHeaderFormat: ({ start, end }: { start: Date; end: Date }) =>
        `${rangeFmt.format(start)} – ${rangeFmt.format(end)}`,
      agendaHeaderFormat: ({ start, end }: { start: Date; end: Date }) =>
        `${rangeFmt.format(start)} – ${rangeFmt.format(end)}`,
      agendaDateFormat: (d: Date) => dayHeaderFmt.format(d),
      agendaTimeFormat: (d: Date) => timeFmt.format(d),
      agendaTimeRangeFormat: ({ start, end }: { start: Date; end: Date }) =>
        `${timeFmt.format(start)} – ${timeFmt.format(end)}`,
      timeGutterFormat: (d: Date) => timeFmt.format(d),
    };
  }, [locale]);

  const transposedConfig: TransposedConfigValue = useMemo(
    () => ({
      locale,
      dir,
      startHour: workingHoursStartHour,
      endHour: workingHoursEndHour,
      todayIso,
      mounted,
      nowMinutesOfDay,
      selectedAppointmentId,
      viewLabels: {
        week: copy.week,
        work_week: copy.work_week,
        day: copy.day,
        month: copy.month,
        agenda: copy.agenda,
      },
      dayColumnHeader: copy.dayColumnHeader,
      noVisitsDay: copy.noVisitsDay,
      medicalAlertLabel: copy.medicalAlert,
      showMiniCalendarButton: showMiniCalendar,
      miniCalOpen,
      toggleMiniCalendarLabel: t.calendarFilters.toggleMiniCalendar,
      onToggleMiniCalendar: () => setMiniCalOpen((prev) => !prev),
      onSelectAppointment,
      onRequestViewChange: handleRequestViewChange,
    }),
    [
      locale,
      dir,
      workingHoursStartHour,
      workingHoursEndHour,
      todayIso,
      mounted,
      nowMinutesOfDay,
      selectedAppointmentId,
      copy,
      showMiniCalendar,
      miniCalOpen,
      t.calendarFilters.toggleMiniCalendar,
      onSelectAppointment,
      handleRequestViewChange,
    ]
  );

  const miniCalConfig: MiniCalendarConfigValue = useMemo(
    () => ({
      open: miniCalOpen,
      currentDate,
      todayIso,
      mounted,
      locale,
      appointmentDates,
      onSelectDate: (d) => {
        setUserSelectedDate(d);
        setMiniCalOpen(false);
      },
      onClose: () => setMiniCalOpen(false),
    }),
    [miniCalOpen, currentDate, todayIso, mounted, locale, appointmentDates]
  );

  const calendarViews = useMemo(
    () => ({
      week: TransposedWeekView,
      day: TransposedDayView,
      month: true,
      agenda: true,
    }),
    []
  );

  const calendarComponents = useMemo(
    () => ({
      toolbar: CalendarToolbar,
      event: MonthOrAgendaEvent,
      month: { dateHeader: CustomDateHeader },
      agenda: { event: AgendaEventRow },
    }),
    []
  );

  const eventPropGetter = useCallback(
    (event: ClinicCalendarEvent) => {
      const appt = event.resource.appointment;
      return {
        className: cn(
          "border text-foreground",
          getAppointmentCardClasses(
            appt.status,
            selectedAppointmentId === appt.id,
            event.resource.isCheckup
          )
        ),
        style: {
          backgroundColor: "var(--secondary)",
          color: "var(--foreground)",
          borderColor: "var(--border)",
        },
      };
    },
    [selectedAppointmentId]
  );

  return (
    <TransposedConfigContext.Provider value={transposedConfig}>
      <MiniCalendarContext.Provider value={miniCalConfig}>
        <section className={cn("min-w-0 space-y-4", className)}>
          {(title || subtitle) && (
            <div className="flex flex-col gap-1">
              {title && (
                <h2 className="text-xl font-semibold tracking-tight text-foreground">{title}</h2>
              )}
              {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
            </div>
          )}

          {/* Google Calendar Sync & OAuth Status Bar */}
          {showGoogleSyncBar && (
            <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3.5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-subtle text-brand-primary">
                  <CalendarDays aria-hidden="true" className="size-5" />
                </span>
                <div className="min-w-0">
                  {googleStatus === "connected" ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="success" className="text-xs">
                        <CheckCircle2 aria-hidden="true" className="size-3.5" />
                        {copy.googleConnected}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        <Clock aria-hidden="true" className="me-1 inline size-3" />
                        Africa/Cairo
                      </span>
                    </div>
                  ) : (
                    <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                      {copy.googleConnectPrompt}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedAppointment && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={syncingId === selectedAppointment.id}
                    onClick={handleSyncSelected}
                    className="min-h-11 rounded-xl px-3.5 text-xs font-semibold sm:text-sm"
                  >
                    <CalendarPlus aria-hidden="true" className="me-1.5 size-4" />
                    {syncingId === selectedAppointment.id
                      ? copy.syncingGoogle
                      : selectedAppointment.calendarSynced
                      ? copy.syncedShort
                      : copy.syncSelectedGoogle}
                  </Button>
                )}
                {googleStatus !== "connected" && (
                  <Button
                    type="button"
                    variant="accent"
                    size="sm"
                    disabled={connectingGoogle || googleStatus === "loading"}
                    onClick={handleConnectGoogle}
                    className="min-h-11 rounded-xl px-3.5 text-xs font-semibold sm:text-sm"
                  >
                    <CalendarCheck2 aria-hidden="true" className="me-1.5 size-4" />
                    {connectingGoogle ? copy.connectingGoogle : copy.connectGoogle}
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* Unified Calendar Filters Bar */}
          {showFilters && (
            <div className="rounded-2xl border border-border bg-card p-3.5 shadow-xs">
              <div
                className={cn(
                  "grid gap-3",
                  showAccountPhoneFilters
                    ? showDoctor && doctors.length > 1
                      ? "sm:grid-cols-2 lg:grid-cols-4"
                      : "sm:grid-cols-2 lg:grid-cols-3"
                    : showDoctor && doctors.length > 1
                    ? "sm:grid-cols-3"
                    : "sm:grid-cols-2"
                )}
              >
                {showAccountPhoneFilters ? (
                  <>
                    <AppCombobox
                      label={t.calendarFilters.accountLabel}
                      options={accountOptions}
                      value={accountFilter}
                      onValueChange={setAccountFilter}
                      placeholder={t.calendarFilters.accountPlaceholder}
                    />
                    <div className="grid min-w-0 gap-1.5 text-sm font-medium">
                      <Label htmlFor="calendar-phone-filter">{t.calendarFilters.phoneLabel}</Label>
                      <div className="relative">
                        <Phone
                          aria-hidden="true"
                          className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                        />
                        <Input
                          id="calendar-phone-filter"
                          type="search"
                          value={phoneFilter}
                          onChange={(e) => setPhoneFilter(e.target.value)}
                          placeholder={t.calendarFilters.phonePlaceholder}
                          className="min-h-11 ps-9 pe-9"
                        />
                        {phoneFilter && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t.calendarFilters.clearFilters}
                            onClick={() => setPhoneFilter("")}
                            className="absolute end-1 top-1/2 -translate-y-1/2 rounded-lg text-muted-foreground hover:text-foreground"
                          >
                            <X aria-hidden="true" className="size-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="grid min-w-0 gap-1.5 text-sm font-medium">
                    <Label htmlFor="calendar-search-filter">{t.admin.appointments.search}</Label>
                    <div className="relative">
                      <Search
                        aria-hidden="true"
                        className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                      />
                      <Input
                        id="calendar-search-filter"
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={t.calendarFilters.searchPlaceholder}
                        className="min-h-11 ps-9"
                      />
                    </div>
                  </div>
                )}

                {showDoctor && doctors.length > 1 && (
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
                  placeholder={t.calendarFilters.allActive}
                  readOnly
                />
              </div>

              {hasActiveFilters && (
                <div className="mt-2.5 flex justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={clearFilters}
                    className="min-h-11 gap-1.5 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    <X aria-hidden="true" className="size-3.5" />
                    {t.calendarFilters.clearFilters}
                  </Button>
                </div>
              )}
            </div>
          )}

          {googleError && (
            <AlertErrorWithEverything
              description={googleError}
              onDismiss={() => setGoogleError("")}
              dismissLabel={t.doctor.schedule.dismiss}
            />
          )}

          <div className="min-w-0 w-full rounded-2xl border border-border bg-card shadow-xs">
            {isMobile && view === "month" ? (
              <>
                <CalendarToolbar
                  {...({
                    label: new Intl.DateTimeFormat(intlLocaleTag(locale), {
                      month: "long",
                      year: "numeric",
                    }).format(currentDate),
                    view: "month",
                    views: calendarViews,
                    localizer: { messages: calendarMessages },
                    onView: setView,
                    onNavigate: (action: NavigateAction) => {
                      if (action === Navigate.TODAY) return setUserSelectedDate(new Date());
                      const next = new Date(currentDate);
                      next.setDate(1);
                      next.setMonth(next.getMonth() + (action === Navigate.NEXT ? 1 : -1));
                      setUserSelectedDate(next);
                    },
                  } as unknown as ToolbarProps<ClinicCalendarEvent>)}
                />
                <MobileMonthView
                  events={calendarEvents}
                  currentDate={currentDate}
                  todayIso={todayIso}
                  locale={locale}
                  onSelectDate={setUserSelectedDate}
                  onSelectAppointment={onSelectAppointment}
                  selectedAppointmentId={selectedAppointmentId}
                />
              </>
            ) : (
            <ShadcnBigCalendar<ClinicCalendarEvent>
              localizer={calendarLocalizer}
              events={calendarEvents}
              view={view}
              onView={setView}
              date={currentDate}
              onNavigate={handleNavigate}
              getNow={() => effectiveToday}
              culture={locale === "ar" ? "ar" : "en"}
              rtl={dir === "rtl"}
              views={calendarViews}
              messages={calendarMessages}
              formats={calendarFormats}
              popup
              onSelectEvent={(event) => onSelectAppointment?.(event.resource.appointment)}
              onDrillDown={(drillDate) => {
                setUserSelectedDate(drillDate);
                setView("day");
              }}
              eventPropGetter={eventPropGetter}
              components={calendarComponents}
              className={cn(
                "w-full bg-card text-foreground",
                view === "month" &&
                  "[&_.rbc-month-view]:min-h-[560px] [&_.rbc-month-view]:overflow-x-auto [&_.rbc-month-header]:min-w-[680px] [&_.rbc-month-row]:min-w-[680px] [&_.rbc-month-row]:min-h-[112px]",
                view === "agenda" &&
                  "[&_.rbc-agenda-view]:min-h-[300px] [&_.rbc-agenda-view]:overflow-x-auto [&_.rbc-agenda-table]:min-w-[520px]"
              )}
            />
            )}
          </div>
        </section>
      </MiniCalendarContext.Provider>
    </TransposedConfigContext.Provider>
  );
}

export default ClinicBigCalendar;
