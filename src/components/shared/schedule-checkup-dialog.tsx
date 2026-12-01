"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CalendarCheck2, Clock } from "lucide-react";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { Button } from "@/components/ui/button";
import { AppCombobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Appointment, Doctor, Service } from "@/data/clinic-contracts";
import { localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import { errorKeyFrom } from "@/i18n/errors";
import { useI18n } from "@/i18n/locale-provider";
import { ClinicError, type ClinicErrorCode } from "@/lib/clinic-errors";

function addMonthsIso(months: number): string {
  const base = new Date();
  base.setHours(12, 0, 0, 0);
  base.setMonth(base.getMonth() + months);
  // Nudge past Friday (clinic standard closed day)
  if (base.getDay() === 5) {
    base.setDate(base.getDate() + 1);
  }
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, "0");
  const d = String(base.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDaysIso(days: number): string {
  const base = new Date();
  base.setHours(12, 0, 0, 0);
  base.setDate(base.getDate() + days);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, "0");
  const d = String(base.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function ScheduleCheckupDialog({
  open,
  onOpenChange,
  services,
  doctors,
  fixedDoctorId,
  defaultPatient,
  apiEndpoint,
  onScheduled,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  services: readonly Service[];
  doctors: readonly Doctor[];
  fixedDoctorId?: string;
  defaultPatient?: {
    name?: string;
    email?: string;
    phone?: string;
  };
  apiEndpoint: "/api/doctor/checkups" | "/api/receptionist/appointments";
  onScheduled: (appointment: Appointment) => void;
}) {
  const { locale, formatTime, t } = useI18n();
  const copy = t.checkups;

  const minDateIso = useMemo(() => addDaysIso(1), []);
  const maxDateIso = useMemo(() => addDaysIso(365), []);

  const eligibleServices = useMemo(() => {
    if (!fixedDoctorId) return services;
    const doc = doctors.find((d) => d.id === fixedDoctorId);
    if (!doc) return services;
    const filtered = services.filter((s) => doc.serviceIds.includes(s.id));
    return filtered.length > 0 ? filtered : services;
  }, [services, doctors, fixedDoctorId]);

  const defaultServiceId = useMemo(() => {
    const checkupSvc = eligibleServices.find((s) => s.id === "service-1");
    return checkupSvc?.id ?? eligibleServices[0]?.id ?? "";
  }, [eligibleServices]);

  const [serviceId, setServiceId] = useState(defaultServiceId);
  const [doctorId, setDoctorId] = useState(fixedDoctorId ?? "");
  const [date, setDate] = useState(() => addMonthsIso(1));
  const [slots, setSlots] = useState<string[]>([]);
  const [time, setTime] = useState("");
  const [patientName, setPatientName] = useState(defaultPatient?.name ?? "");
  const [email, setEmail] = useState(defaultPatient?.email ?? "");
  const [phone, setPhone] = useState(defaultPatient?.phone ?? "");
  const [note, setNote] = useState("");

  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      setErrorMsg("");
      if (defaultPatient?.name) setPatientName(defaultPatient.name);
      if (defaultPatient?.email) setEmail(defaultPatient.email);
      if (defaultPatient?.phone) setPhone(defaultPatient.phone);
      if (!serviceId && defaultServiceId) setServiceId(defaultServiceId);
    });
    return () => cancelAnimationFrame(frame);
  }, [open, defaultPatient?.name, defaultPatient?.email, defaultPatient?.phone, serviceId, defaultServiceId]);

  const effectiveServiceId = eligibleServices.some((s) => s.id === serviceId)
    ? serviceId
    : defaultServiceId;

  const eligibleDoctors = useMemo(
    () =>
      fixedDoctorId
        ? doctors.filter((d) => d.id === fixedDoctorId)
        : doctors.filter((d) => d.serviceIds.includes(effectiveServiceId)),
    [doctors, fixedDoctorId, effectiveServiceId]
  );

  const effectiveDoctorId = fixedDoctorId
    ? fixedDoctorId
    : eligibleDoctors.some((d) => d.id === doctorId)
    ? doctorId
    : eligibleDoctors[0]?.id ?? "";

  useEffect(() => {
    if (!open || !effectiveServiceId || !effectiveDoctorId || !date) return;
    let active = true;
    const frame = requestAnimationFrame(() => {
      setLoadingSlots(true);
      const params = new URLSearchParams({
        serviceId: effectiveServiceId,
        doctorId: effectiveDoctorId,
        date,
        extended: "1",
      });
      fetch(`/api/availability?${params.toString()}`, { credentials: "include" })
        .then((res) => res.json())
        .then((body: { slots?: string[] }) => {
          if (!active) return;
          const nextSlots = Array.isArray(body.slots) ? body.slots : [];
          setSlots(nextSlots);
          setTime((prev) => (prev && nextSlots.includes(prev) ? prev : nextSlots[0] ?? ""));
        })
        .catch(() => {
          if (active) {
            setSlots([]);
            setTime("");
          }
        })
        .finally(() => {
          if (active) setLoadingSlots(false);
        });
    });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
    };
  }, [open, effectiveServiceId, effectiveDoctorId, date]);

  const serviceOptions = useMemo(
    () =>
      eligibleServices.map((s) => ({
        value: s.id,
        label: `${localizedService(s, locale).title} (${s.durationMinutes}m)`,
      })),
    [eligibleServices, locale]
  );

  const doctorOptions = useMemo(
    () =>
      eligibleDoctors.map((d) => ({
        value: d.id,
        label: localizedDoctor(d, locale).name,
      })),
    [eligibleDoctors, locale]
  );

  const slotOptions = useMemo(
    () =>
      slots.map((slot) => ({
        value: slot,
        label: formatTime(slot),
      })),
    [slots, formatTime]
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (
      !effectiveServiceId ||
      !effectiveDoctorId ||
      !date ||
      !time ||
      !patientName.trim() ||
      !email.trim() ||
      !phone.trim()
    ) {
      setErrorMsg(copy.requiredError);
      return;
    }

    setSubmitting(true);
    try {
      const payload =
        apiEndpoint === "/api/doctor/checkups"
          ? {
              serviceId: effectiveServiceId,
              date,
              time,
              patientName: patientName.trim(),
              email: email.trim().toLowerCase(),
              phone: phone.trim(),
              note: note.trim() || undefined,
            }
          : {
              serviceId: effectiveServiceId,
              doctorId: effectiveDoctorId,
              date,
              time,
              patientName: patientName.trim(),
              email: email.trim().toLowerCase(),
              phone: phone.trim(),
              note: note.trim() || undefined,
              reasonCategory: "checkup",
            };

      const res = await fetch(apiEndpoint, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => ({}))) as {
        appointment?: Appointment;
        error?: ClinicErrorCode;
      };
      if (!res.ok || !body.appointment) {
        throw new ClinicError(body.error ?? "request_failed");
      }

      if (!defaultPatient) {
        setPatientName("");
        setEmail("");
        setPhone("");
      }
      setNote("");
      onScheduled(body.appointment);
      onOpenChange(false);
    } catch (err) {
      const key = errorKeyFrom(err, "submit_failed");
      setErrorMsg(t.errors[key] || copy.failedError);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
            <CalendarCheck2 aria-hidden="true" className="size-5 text-brand-primary" />
            {copy.dialogTitle}
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            {copy.dialogDesc}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className={fixedDoctorId ? "grid gap-4" : "grid gap-4 sm:grid-cols-2"}>
            <AppCombobox
              label={copy.serviceLabel}
              options={serviceOptions}
              value={effectiveServiceId}
              onValueChange={(val) => {
                setServiceId(val);
                if (!fixedDoctorId) setDoctorId("");
                setTime("");
              }}
              readOnly
            />

            {!fixedDoctorId && (
              <AppCombobox
                label={copy.doctorLabel}
                options={doctorOptions}
                value={effectiveDoctorId}
                onValueChange={(val) => {
                  setDoctorId(val);
                  setTime("");
                }}
                disabled={doctorOptions.length === 0}
                readOnly
              />
            )}
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="checkup-date-input">{copy.dateLabel}</Label>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: copy.quickOneMonth, months: 1 },
                  { label: copy.quickThreeMonths, months: 3 },
                  { label: copy.quickSixMonths, months: 6 },
                ].map((preset) => (
                  <Button
                    key={preset.months}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setDate(addMonthsIso(preset.months));
                      setTime("");
                    }}
                    className="min-h-9 rounded-lg px-2.5 text-xs"
                  >
                    {preset.label}
                  </Button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="checkup-date-input"
                type="date"
                min={minDateIso}
                max={maxDateIso}
                required
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setTime("");
                }}
                className="min-h-11 tabular-nums"
              />

              <AppCombobox
                label={copy.timeLabel}
                hideLabel
                options={slotOptions}
                value={time}
                onValueChange={setTime}
                placeholder={loadingSlots ? copy.loadingSlots : copy.timeLabel}
                emptyMessage={copy.noSlots}
                disabled={!date || loadingSlots || slotOptions.length === 0}
                readOnly
              />
            </div>

            {!loadingSlots && date && slots.length === 0 && (
              <p className="text-xs text-muted-foreground">{copy.noSlots}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="checkup-patient-name">{copy.patientNameLabel}</Label>
              <Input
                id="checkup-patient-name"
                required
                maxLength={120}
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder="Mariam Ahmed"
                className="min-h-11"
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="checkup-patient-phone">{copy.patientPhoneLabel}</Label>
              <Input
                id="checkup-patient-phone"
                type="tel"
                required
                maxLength={24}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+20 10 1234 5678"
                className="min-h-11"
              />
            </div>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="checkup-patient-email">{copy.patientEmailLabel}</Label>
            <Input
              id="checkup-patient-email"
              type="email"
              required
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="patient@example.com"
              className="min-h-11"
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="checkup-note">{copy.noteLabel}</Label>
            <Textarea
              id="checkup-note"
              rows={2}
              maxLength={1000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={copy.notePlaceholder}
            />
          </div>

          {errorMsg && (
            <AlertErrorWithEverything
              description={errorMsg}
              onDismiss={() => setErrorMsg("")}
              dismissLabel={t.receptionist.dismiss}
            />
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="min-h-11 rounded-xl"
            >
              {t.patient.booking.cancelBtn}
            </Button>
            <Button
              type="submit"
              variant="accent"
              disabled={submitting || !time}
              className="min-h-11 rounded-xl px-5 font-semibold"
            >
              <Clock aria-hidden="true" className="me-1.5 size-4" />
              {submitting ? copy.submitting : copy.submitCta}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
