"use client";

import { AlertTriangle, Ban } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { HoldButton } from "@/components/ui/hold-button";
import { Switch } from "@/components/ui/switch";
import type { Appointment, Doctor, Service } from "@/data/mock/catalog";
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
    <Dialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="rounded-3xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-bold">
            {!policyResult.allowed ? (
              <>
                <Ban className="size-5 text-destructive" />
                {t.patient.booking.cancelBlocked}
              </>
            ) : (
              <>
                <AlertTriangle className="size-5 text-destructive" />
                {t.patient.booking.cancelAllowed}
              </>
            )}
          </DialogTitle>
          <DialogDescription className="text-xs pt-1 leading-relaxed">
            {!policyResult.allowed ? (
              <span>
                {interpolate(t.patient.booking.cancelBlockedNote, {
                  hours: policyResult.hoursRemaining,
                })}
              </span>
            ) : (
              <span>
                {interpolate(t.patient.booking.cancelConfirmInline, {
                  date: target?.date ?? "",
                  time: target?.time ?? "",
                })}
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        {/* Test Harness QA Toggle: Simulate <24h Window */}
        <div className="my-2 rounded-2xl border border-dashed border-border/80 bg-muted/40 p-3 flex items-center justify-between">
          <div className="space-y-0.5">
            <span className="text-xs font-semibold text-foreground">{t.patient.booking.qaSimTitle}</span>
            <p className="text-xs text-muted-foreground">{t.patient.booking.qaSimDesc}</p>
          </div>
          <Switch
            checked={simulateUnder24h}
            onCheckedChange={onSimulateChange}
            aria-label={t.patient.booking.qaSimAria}
          />
        </div>

        {!policyResult.allowed && (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive font-medium">
            {t.patient.overview.clinicDeskNotice}
          </div>
        )}

        {policyResult.allowed && (
          <Alert variant="destructive" className="border-destructive/30 bg-destructive/10 text-destructive my-1">
            <AlertTriangle className="size-4 text-destructive" />
            <AlertTitle className="text-xs font-semibold">
              {t.patient.overview.cancelWarningTitle}
            </AlertTitle>
            <AlertDescription className="text-xs text-destructive/90 mt-1 leading-relaxed">
              {t.patient.overview.cancelWarningDesc}
            </AlertDescription>
          </Alert>
        )}

        <DialogFooter className="gap-2 sm:gap-0 pt-3">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="min-h-11 rounded-xl text-xs"
          >
            {t.patient.overview.keepAppointment}
          </Button>
          {policyResult.allowed && (
            <HoldButton
              variant="destructive"
              holdDuration={1500}
              disabled={pending}
              holdingLabel={t.patient.overview.keepHoldingCancel}
              completeLabel={t.patient.overview.appointmentCancelled}
              onHoldComplete={onHoldComplete}
              className="min-h-11 rounded-xl text-xs font-semibold"
            >
              {t.patient.overview.holdToCancel}
            </HoldButton>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
