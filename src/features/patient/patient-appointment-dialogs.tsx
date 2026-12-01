"use client";

import { CancelAppointmentDialog } from "@/components/shared/cancel-appointment-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import type { Appointment, Doctor, Service } from "@/data/clinic-contracts";
import { localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";

export function PatientRescheduleDialog({
  target,
  onClose,
  services,
  doctors,
  rescheduleDate,
  onDateChange,
  rescheduleTime,
  onTimeChange,
  getAvailableDates,
  getAvailableSlots,
  pending,
  onSubmit,
}: {
  target: Appointment | null;
  onClose: () => void;
  services: readonly Service[];
  doctors: readonly Doctor[];
  rescheduleDate: string;
  onDateChange: (dateStr: string) => void;
  rescheduleTime: string;
  onTimeChange: (timeStr: string) => void;
  getAvailableDates: (serviceId: string, doctorId: string) => string[];
  getAvailableSlots: (serviceId: string, doctorId: string, date: string) => string[];
  pending: boolean;
  onSubmit: () => void;
}) {
  const { locale, formatDate, formatTime, t } = useI18n();

  return (
    <Dialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="rounded-3xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold">
            {t.patient.booking.rescheduleDialogTitle}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {target && (
              <span>
                {interpolate(t.patient.booking.rescheduleDialogDesc, {
                  service: (() => {
                    const srv = services.find((s) => s.id === target.serviceId);
                    return srv ? localizedService(srv, locale).title : t.patient.overview.careDefaultDone;
                  })(),
                  doctor: (() => {
                    const doc = doctors.find((d) => d.id === target.doctorId);
                    return doc ? localizedDoctor(doc, locale).name : "Dr. Clinician";
                  })(),
                })}
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        {target && (
          <div className="space-y-4 py-2">
            {/* Select Date */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground">{t.patient.booking.selectNewDateLabel}</p>
              <div className="flex flex-wrap gap-2">
                {getAvailableDates(target.serviceId, target.doctorId).map((d) => (
                  <Button
                    key={d}
                    type="button"
                    size="sm"
                    variant={rescheduleDate === d ? "default" : "outline"}
                    onClick={() => {
                      onDateChange(d);
                      onTimeChange("");
                    }}
                    className="min-h-11 rounded-xl text-xs"
                  >
                    {formatDate(d, { month: "short", day: "numeric" })}
                  </Button>
                ))}
              </div>
            </div>

            {/* Select Slot */}
            {rescheduleDate && (
              <div className="space-y-2 pt-2">
                <p className="text-xs font-semibold text-muted-foreground">{t.patient.booking.selectNewSlotLabel}</p>
                <div className="grid grid-cols-4 gap-2">
                  {getAvailableSlots(target.serviceId, target.doctorId, rescheduleDate).map((tSlot) => (
                    <Button
                      key={tSlot}
                      type="button"
                      size="sm"
                      variant={rescheduleTime === tSlot ? "default" : "outline"}
                      onClick={() => onTimeChange(tSlot)}
                      className="min-h-11 rounded-xl text-xs font-semibold"
                    >
                      {formatTime(tSlot)}
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <DialogFooter className="pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="min-h-11 rounded-xl text-xs"
          >
            {t.patient.booking.cancelBtn}
          </Button>
          <Button
            type="button"
            variant="accent"
            disabled={pending || !rescheduleDate || !rescheduleTime}
            onClick={onSubmit}
            className="min-h-11 rounded-xl text-xs font-bold"
          >
            {pending ? t.patient.booking.savingBtn : t.patient.booking.saveNewTimingBtn}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PatientCancelDialog({
  target,
  onClose,
  simulateUnder24h,
  onSimulateChange,
  policyResult,
  pending,
  onHoldComplete,
}: {
  target: Appointment | null;
  onClose: () => void;
  simulateUnder24h: boolean;
  onSimulateChange: (checked: boolean) => void;
  policyResult: { allowed: boolean; hoursRemaining: number };
  pending: boolean;
  onHoldComplete: () => void;
}) {
  const { t } = useI18n();

  return (
    <CancelAppointmentDialog
      open={Boolean(target)}
      onOpenChange={(open) => !open && onClose()}
      title={
        !policyResult.allowed
          ? t.patient.booking.cancelBlocked
          : t.patient.booking.cancelAllowed
      }
      description={
        !policyResult.allowed
          ? interpolate(t.patient.booking.cancelBlockedNote, {
              hours: policyResult.hoursRemaining,
            })
          : interpolate(t.patient.booking.cancelConfirmInline, {
              date: target?.date ?? "",
              time: target?.time ?? "",
            })
      }
      extraContent={
        <div className="my-2 flex items-center justify-between rounded-2xl border border-dashed border-border/80 bg-muted/40 p-3">
          <div className="space-y-0.5">
            <span className="text-xs font-semibold text-foreground">
              {t.patient.booking.qaSimTitle}
            </span>
            <p className="text-xs text-muted-foreground">
              {t.patient.booking.qaSimDesc}
            </p>
          </div>
          <Switch
            checked={simulateUnder24h}
            onCheckedChange={onSimulateChange}
            aria-label={t.patient.booking.qaSimAria}
          />
        </div>
      }
      blockedNotice={
        !policyResult.allowed ? t.patient.overview.clinicDeskNotice : undefined
      }
      warningTitle={t.patient.overview.cancelWarningTitle}
      warningDescription={t.patient.overview.cancelWarningDesc}
      keepLabel={t.patient.overview.keepAppointment}
      holdLabel={t.patient.overview.holdToCancel}
      holdingLabel={t.patient.overview.keepHoldingCancel}
      completeLabel={t.patient.overview.appointmentCancelled}
      pending={pending}
      onHoldComplete={onHoldComplete}
    />
  );
}
