"use client";

import { useContext, useMemo, type ComponentType } from "react";
import {
  Navigate,
  type DateLocalizer,
  type NavigateAction,
  type TitleOptions,
  type ViewProps,
  type ViewStatic,
} from "react-big-calendar";
import { AlertTriangle, CalendarCheck2, CheckCircle2, Phone, Stethoscope } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { calendarLocalizer } from "./calendar-copy";
import { TransposedConfigContext } from "./calendar-contexts";
import {
  computeNowOffsetPct,
  computeVisibleHourRange,
  DEFAULT_HOURS_END,
  DEFAULT_HOURS_START,
  formatHourHeading,
  intlLocaleTag,
  layoutDayEvents,
  parseLocalIsoDate,
  toLocalIsoDate,
} from "./calendar-math";
import {
  getAppointmentCardClasses,
  getAppointmentStatusBadgeClass,
  getAppointmentStatusDotClass,
} from "./calendar-styles";
import {
  HOUR_COL_WIDTH_PX,
  LANE_HEIGHT_PX,
  type ClinicCalendarEvent,
} from "./calendar-types";

export function TransposedScheduleGrid({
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

  const { minHour, maxHour } = useMemo(
    () => computeVisibleHourRange(events, baseStart, baseEnd),
    [baseStart, baseEnd, events]
  );

  const hours = useMemo(
    () => Array.from({ length: maxHour - minHour }, (_, i) => minHour + i),
    [minHour, maxHour]
  );

  const trackWidthPx = hours.length * HOUR_COL_WIDTH_PX;
  const nowOffsetPct = computeNowOffsetPct(mounted, nowMinutesOfDay, minHour, maxHour);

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
                <span className="text-xs text-muted-foreground tabular-nums">:30</span>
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
                  {
                    // ast-grep-ignore: 09-no-raw-interactive-elements -- custom sticky calendar day cell layout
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
                        <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-secondary px-1.5 py-0.5 text-xs font-semibold text-secondary-foreground tabular-nums">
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
                  }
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
                      // ast-grep-ignore: 09-no-raw-interactive-elements -- positioned calendar appointment block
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
                                className="inline-flex items-center gap-0.5 rounded-full bg-primary/20 px-1.5 py-0.5 text-xs font-semibold text-brand-link"
                              >
                                <CalendarCheck2 aria-hidden="true" className="size-2.5 shrink-0" />
                              </span>
                            )}
                            {meta.alert?.hasMedicalAlert && (
                              <span
                                title={meta.medicalAlertLabel}
                                className="inline-flex size-4 items-center justify-center rounded-full bg-destructive/15 text-destructive"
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

                        <div className="flex w-full items-center gap-1.5 text-xs text-muted-foreground">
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

                        <div className="flex w-full items-center justify-between gap-1.5 text-xs">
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
                              <Badge variant="success" className="gap-0.5 border-transparent bg-transparent p-0 font-normal">
                                <CheckCircle2 aria-hidden="true" className="size-3 shrink-0" />
                                <span>{meta.syncedLabel}</span>
                              </Badge>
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
