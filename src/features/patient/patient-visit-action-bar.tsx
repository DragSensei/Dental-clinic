"use client";

import { CheckCircle2, ExternalLink, RefreshCw, XCircle } from "lucide-react";
import {
  getAppointmentStatusBadgeClass,
  useHydrationSafeNow,
} from "@/components/shared/clinic-big-calendar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Appointment } from "@/data/clinic-contracts";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { getEffectiveAppointmentStatus } from "@/lib/appointment-transitions";

export function PatientVisitActionBar({
  appointment,
  canConfirmAttendance,
  attendanceConfirmWindowHours,
  confirming,
  syncing,
  onConfirmAttendance,
  onSyncCalendar,
  onReschedule,
  onCancel,
  showNonConfirmedStatusBadge = false,
  className = "flex flex-wrap items-center gap-2",
}: {
  appointment: Appointment;
  canConfirmAttendance: boolean;
  attendanceConfirmWindowHours: number;
  confirming: boolean;
  syncing: boolean;
  onConfirmAttendance: () => void;
  onSyncCalendar: () => void;
  onReschedule: () => void;
  onCancel: () => void;
  showNonConfirmedStatusBadge?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  const { mounted, now } = useHydrationSafeNow();
  const effectiveStatus = mounted
    ? getEffectiveAppointmentStatus(appointment, now.getTime())
    : appointment.status;
  const isConfirmedStatus = effectiveStatus === "confirmed";
  const isMissedOrExpired = effectiveStatus === "expired" || effectiveStatus === "no_show";

  return (
    <div className={className}>
      {isConfirmedStatus && !appointment.attendanceConfirmed && (
        canConfirmAttendance ? (
          <Button
            type="button"
            size="sm"
            variant="accent"
            disabled={confirming}
            onClick={onConfirmAttendance}
            className="min-h-11 rounded-xl text-xs font-semibold shadow-xs"
          >
            <CheckCircle2 className="size-4 me-1.5" />
            {t.patient.banners.confirmAttendance}
          </Button>
        ) : (
          <span className="inline-flex min-h-11 items-center rounded-xl border border-border bg-muted/40 px-3 text-xs text-muted-foreground">
            {interpolate(t.patient.overview.confirmWindowLocked, {
              hours: attendanceConfirmWindowHours,
            })}
          </span>
        )
      )}

      {!isMissedOrExpired && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={syncing}
          onClick={onSyncCalendar}
          className="min-h-11 rounded-xl text-xs font-medium"
        >
          <ExternalLink className="size-3.5 me-1 text-primary" />
          {appointment.calendarSynced
            ? t.patient.booking.resyncGoogle
            : t.patient.booking.syncGoogle}
        </Button>
      )}

      {isConfirmedStatus ? (
        <>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onReschedule}
            className="min-h-11 rounded-xl text-xs font-medium"
          >
            <RefreshCw className="size-3.5 me-1" />
            {t.patient.booking.reschedule}
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onCancel}
            className="min-h-11 rounded-xl text-xs font-medium text-destructive hover:bg-destructive/10"
          >
            <XCircle className="size-3.5 me-1" />
            {t.patient.booking.cancelBtn}
          </Button>
        </>
      ) : isMissedOrExpired ? (
        <>
          {showNonConfirmedStatusBadge && (
            <Badge
              variant="outline"
              className={getAppointmentStatusBadgeClass(effectiveStatus)}
            >
              {t.status[effectiveStatus] ?? effectiveStatus}
            </Badge>
          )}
          <Button
            type="button"
            size="sm"
            variant="accent"
            onClick={onReschedule}
            className="min-h-11 rounded-xl text-xs font-semibold shadow-xs"
          >
            <RefreshCw className="size-3.5 me-1" />
            {t.patient.booking.requestRescheduleCta}
          </Button>
        </>
      ) : (
        showNonConfirmedStatusBadge && (
          <Badge
            variant="outline"
            className={getAppointmentStatusBadgeClass(effectiveStatus)}
          >
            {t.status[effectiveStatus] ?? effectiveStatus}
          </Badge>
        )
      )}
    </div>
  );
}
