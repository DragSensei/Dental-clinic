"use client";

import { CalendarDays, Clock3, Stethoscope } from "lucide-react";
import { Button } from "@/components/ui/button";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";

export function DateChoices({
  dates,
  slots,
  date,
  time,
  assignedDoctorName,
  onDate,
  onTime,
}: {
  dates: string[];
  slots: string[];
  date: string;
  time: string;
  assignedDoctorName: string;
  onDate: (date: string) => void;
  onTime: (time: string) => void;
}) {
  const { formatDate, formatTime, t } = useI18n();
  const prettyDate = (value: string) =>
    formatDate(value, { weekday: "long", month: "long", day: "numeric" });
  return (
    <div>
      <div className="mb-6 flex items-start gap-3 rounded-xl bg-muted p-4 text-sm">
        <CalendarDays aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-brand-primary" />
        <p>{t.booking.dateNote}</p>
      </div>
      {!dates.length && (
        <p role="status" className="mb-5 rounded-xl bg-muted p-4 text-sm leading-6 text-muted-foreground">
          {t.booking.noDates}
        </p>
      )}
      <h3 className="mb-3 font-medium">{t.booking.chooseDate}</h3>
      <div className="flex flex-wrap gap-2">
        {dates.map((value) => (
          <Button
            key={value}
            type="button"
            variant={date === value ? "default" : "outline"}
            aria-pressed={date === value}
            className="min-h-11 rounded-xl px-4 text-sm font-normal"
            onClick={() => onDate(value)}
          >
            {prettyDate(value)}
          </Button>
        ))}
      </div>
      <h3 className="mb-3 mt-7 font-medium">{t.booking.chooseTime}</h3>
      {date ? (
        <>
          <div className="flex flex-wrap gap-2">
            {slots.length ? (
              slots.map((value) => (
                <Button
                  key={value}
                  type="button"
                  variant={time === value ? "default" : "outline"}
                  aria-pressed={time === value}
                  className="min-h-11 rounded-xl px-4 text-sm font-normal"
                  onClick={() => onTime(value)}
                >
                  <Clock3 aria-hidden="true" className="me-1 size-4" />
                  {formatTime(value)}
                </Button>
              ))
            ) : (
              <p role="status" className="text-sm text-muted-foreground">
                {t.booking.noTimes}
              </p>
            )}
          </div>
          {time && assignedDoctorName && (
            <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
              <Stethoscope aria-hidden="true" className="size-4 text-brand-primary" />
              <span>{interpolate(t.booking.autoAssignedNote, { doctor: assignedDoctorName })}</span>
            </p>
          )}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{t.booking.chooseDateFirst}</p>
      )}
    </div>
  );
}
