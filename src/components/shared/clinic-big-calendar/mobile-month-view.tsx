"use client";

import { useMemo } from "react";
import { AlertTriangle } from "lucide-react";
import type { Appointment } from "@/data/clinic-contracts";
import type { Locale } from "@/i18n/locales";
import { cn } from "@/lib/utils";
import { buildMonthWeekGrid, intlLocaleTag, toLocalIsoDate } from "./calendar-math";
import { getAppointmentStatusDotClass } from "./calendar-styles";
import type { ClinicCalendarEvent } from "./calendar-types";

/** Phone-style month grid: compact day tiles with status bars + selected-day list below. */
export function MobileMonthView({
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

  const weeks = useMemo(() => buildMonthWeekGrid(currentDate), [currentDate]);

  const weekdayFmt = new Intl.DateTimeFormat(tag, { weekday: "narrow" });
  const longFmt = new Intl.DateTimeFormat(tag, { weekday: "short" });
  const selectedEvents = byDay.get(selectedIso) ?? [];

  return (
    <div className="px-3 pb-4 pt-3">
      <div className="mb-1.5 grid grid-cols-7 gap-1 text-center text-xs font-semibold text-muted-foreground">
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
                // ast-grep-ignore: 09-no-raw-interactive-elements -- calendar month grid day cell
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
                          "h-1 w-full rounded-full",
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
              {
                // ast-grep-ignore: 09-no-raw-interactive-elements -- calendar day agenda appointment item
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
              }
            </li>
          );
        })}
      </ul>
    </div>
  );
}
