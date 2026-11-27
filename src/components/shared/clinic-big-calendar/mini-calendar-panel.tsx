"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/locales";
import { cn } from "@/lib/utils";
import { getCalendarCopy } from "./calendar-copy";
import { buildMiniCalendarCells, intlLocaleTag, toLocalIsoDate } from "./calendar-math";

export function MiniCalendarPanel({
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

  const calendarCells = useMemo(
    () => buildMiniCalendarCells(visibleMonthDate),
    [visibleMonthDate]
  );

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

      <div className="grid grid-cols-7 gap-0.5 text-center text-xs font-medium text-muted-foreground">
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
            // ast-grep-ignore: 09-no-raw-interactive-elements -- compact mini-calendar day cell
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
