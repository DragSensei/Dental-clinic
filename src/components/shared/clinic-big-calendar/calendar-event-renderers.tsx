"use client";

import type { DateHeaderProps, EventProps } from "react-big-calendar";
import { AlertTriangle, CalendarCheck2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { getAppointmentStatusBadgeClass } from "./calendar-styles";
import type { ClinicCalendarEvent } from "./calendar-types";

export function MonthOrAgendaEvent({ event }: EventProps<ClinicCalendarEvent>) {
  const meta = event.resource;
  return (
    <div className="flex items-center justify-between gap-1 text-xs leading-tight">
      <span className="truncate font-medium">
        {meta.isCheckup && (
          <CalendarCheck2
            aria-label={meta.checkupLabel}
            className="me-1 inline size-3 shrink-0 text-brand-link"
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

export function AgendaEventRow({ event }: EventProps<ClinicCalendarEvent>) {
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
              className="border-primary/40 bg-primary/15 text-brand-link"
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

export function CustomDateHeader({ label, onDrillDown, isOffRange }: DateHeaderProps) {
  return (
    // ast-grep-ignore: 09-no-raw-interactive-elements -- react-big-calendar custom date header cell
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
