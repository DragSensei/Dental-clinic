"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CalendarPlus, Clock, RefreshCw } from "lucide-react";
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
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import {
  deskBookAppointment,
  fetchAvailabilityDates,
  fetchAvailabilitySlots,
  rescheduleDeskAppointment,
} from "./receptionist-shared";

export function DeskBookAppointmentDialog({
  open,
  onOpenChange,
  services,
  doctors,
  onBooked,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  services: readonly Service[];
  doctors: readonly Doctor[];
  onBooked: (appointment: Appointment) => void;
}) {
  const { locale, formatDate, formatTime, t } = useI18n();
  const copy = t.receptionist;

  const [serviceId, setServiceId] = useState(services[0]?.id ?? "");
  const [doctorId, setDoctorId] = useState("");
  const [dates, setDates] = useState<string[]>([]);
  const [date, setDate] = useState("");
  const [slots, setSlots] = useState<string[]>([]);
  const [time, setTime] = useState("");
  const [patientName, setPatientName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");

  const [loadingDates, setLoadingDates] = useState(false);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const eligibleDoctors = useMemo(
    () => doctors.filter((doc) => doc.serviceIds.includes(serviceId)),
    [doctors, serviceId]
  );

  const effectiveServiceId = services.some((s) => s.id === serviceId)
    ? serviceId
    : services[0]?.id ?? "";

  const effectiveDoctorId = eligibleDoctors.some((d) => d.id === doctorId)
    ? doctorId
    : eligibleDoctors[0]?.id ?? "";

  useEffect(() => {
    if (!open || !effectiveServiceId || !effectiveDoctorId) return;
    let active = true;
    const frame = requestAnimationFrame(() => {
      setLoadingDates(true);
      fetchAvailabilityDates(effectiveServiceId, effectiveDoctorId)
        .then((nextDates) => {
          if (!active) return;
          setDates(nextDates);
          setDate((prev) => (prev && nextDates.includes(prev) ? prev : nextDates[0] ?? ""));
          setTime("");
        })
        .catch(() => {
          if (active) setDates([]);
        })
        .finally(() => {
          if (active) setLoadingDates(false);
        });
    });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
    };
  }, [open, effectiveServiceId, effectiveDoctorId]);

  useEffect(() => {
    if (!open || !effectiveServiceId || !effectiveDoctorId || !date) return;
    let active = true;
    const frame = requestAnimationFrame(() => {
      setLoadingSlots(true);
      fetchAvailabilitySlots(effectiveServiceId, effectiveDoctorId, date)
        .then((nextSlots) => {
          if (!active) return;
          setSlots(nextSlots);
          setTime((prev) => (prev && nextSlots.includes(prev) ? prev : nextSlots[0] ?? ""));
        })
        .catch(() => {
          if (active) setSlots([]);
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
      services.map((s) => ({
        value: s.id,
        label: `${localizedService(s, locale).title} (${s.durationMinutes}m)`,
      })),
    [services, locale]
  );

  const doctorOptions = useMemo(
    () =>
      eligibleDoctors.map((d) => ({
        value: d.id,
        label: localizedDoctor(d, locale).name,
      })),
    [eligibleDoctors, locale]
  );

  const dateOptions = useMemo(
    () =>
      dates.map((d) => ({
        value: d,
        label: formatDate(d, { weekday: "short", month: "short", day: "numeric" }),
      })),
    [dates, formatDate]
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
      setErrorMsg(copy.bookRequiredError);
      return;
    }

    setSubmitting(true);
    try {
      const created = await deskBookAppointment({
        serviceId: effectiveServiceId,
        doctorId: effectiveDoctorId,
        date,
        time,
        patientName: patientName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        note: note.trim() || undefined,
      });
      setPatientName("");
      setEmail("");
      setPhone("");
      setNote("");
      onBooked(created);
      onOpenChange(false);
    } catch (err) {
      const key = errorKeyFrom(err, "submit_failed");
      setErrorMsg(t.errors[key] || copy.bookFailed);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
            <CalendarPlus aria-hidden="true" className="size-5 text-brand-primary" />
            {copy.bookDialogTitle}
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            {copy.bookDialogDesc}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <AppCombobox
              label={copy.selectServiceLabel}
              options={serviceOptions}
              value={effectiveServiceId}
              onValueChange={(val) => {
                setServiceId(val);
                setDoctorId("");
                setDate("");
                setTime("");
              }}
              readOnly
            />

            <AppCombobox
              label={copy.selectDoctorLabel}
              options={doctorOptions}
              value={effectiveDoctorId}
              onValueChange={(val) => {
                setDoctorId(val);
                setDate("");
                setTime("");
              }}
              emptyMessage={copy.noDoctorsForService}
              disabled={doctorOptions.length === 0}
              readOnly
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <AppCombobox
              label={copy.selectDateLabel}
              options={dateOptions}
              value={date}
              onValueChange={(val) => {
                setDate(val);
                setTime("");
              }}
              placeholder={loadingDates ? copy.loadingAvailability : copy.chooseDate}
              emptyMessage={copy.noDatesAvailable}
              disabled={loadingDates || dateOptions.length === 0}
              readOnly
            />

            <AppCombobox
              label={copy.selectTimeLabel}
              options={slotOptions}
              value={time}
              onValueChange={setTime}
              placeholder={loadingSlots ? copy.loadingAvailability : copy.chooseTime}
              emptyMessage={copy.noSlotsAvailable}
              disabled={!date || loadingSlots || slotOptions.length === 0}
              readOnly
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="desk-book-name">{copy.patientNameLabel}</Label>
              <Input
                id="desk-book-name"
                required
                maxLength={120}
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder="Mariam Ahmed"
                className="min-h-11"
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="desk-book-phone">{copy.patientPhoneLabel}</Label>
              <Input
                id="desk-book-phone"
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
            <Label htmlFor="desk-book-email">{copy.patientEmailLabel}</Label>
            <Input
              id="desk-book-email"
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
            <Label htmlFor="desk-book-note">{copy.visitNoteLabel}</Label>
            <Textarea
              id="desk-book-note"
              maxLength={1000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={copy.visitNotePlaceholder}
              className="min-h-20"
            />
          </div>

          {errorMsg && (
            <AlertErrorWithEverything
              description={errorMsg}
              onDismiss={() => setErrorMsg("")}
              dismissLabel={copy.dismiss}
            />
          )}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
              className="min-h-11 rounded-xl text-xs"
            >
              {copy.cancelKeepBtn}
            </Button>
            <Button
              type="submit"
              variant="accent"
              disabled={submitting || !effectiveServiceId || !effectiveDoctorId || !date || !time}
              className="min-h-11 rounded-xl text-xs font-semibold"
            >
              {submitting ? copy.bookingPending : copy.bookSubmit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DeskRescheduleDialog({
  appointment,
  serviceTitle,
  onOpenChange,
  onRescheduled,
}: {
  appointment: Appointment | null;
  serviceTitle: string;
  onOpenChange: (open: boolean) => void;
  onRescheduled: (updated: Appointment) => void;
}) {
  const { formatDate, formatTime, t } = useI18n();
  const copy = t.receptionist;

  const [dates, setDates] = useState<string[]>([]);
  const [date, setDate] = useState("");
  const [slots, setSlots] = useState<string[]>([]);
  const [time, setTime] = useState("");
  const [loadingDates, setLoadingDates] = useState(false);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!appointment) return;
    let active = true;
    const frame = requestAnimationFrame(() => {
      setErrorMsg("");
      setLoadingDates(true);
      fetchAvailabilityDates(appointment.serviceId, appointment.doctorId)
        .then((nextDates) => {
          if (!active) return;
          setDates(nextDates);
          const initialDate = nextDates.includes(appointment.date)
            ? appointment.date
            : nextDates[0] ?? "";
          setDate(initialDate);
          setTime("");
        })
        .catch(() => {
          if (active) setDates([]);
        })
        .finally(() => {
          if (active) setLoadingDates(false);
        });
    });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
    };
  }, [appointment]);

  useEffect(() => {
    if (!appointment || !date) return;
    let active = true;
    const frame = requestAnimationFrame(() => {
      setLoadingSlots(true);
      fetchAvailabilitySlots(appointment.serviceId, appointment.doctorId, date)
        .then((nextSlots) => {
          if (!active) return;
          setSlots(nextSlots);
          setTime(nextSlots[0] ?? "");
        })
        .catch(() => {
          if (active) setSlots([]);
        })
        .finally(() => {
          if (active) setLoadingSlots(false);
        });
    });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
    };
  }, [appointment, date]);

  const dateOptions = useMemo(
    () =>
      dates.map((d) => ({
        value: d,
        label: formatDate(d, { weekday: "short", month: "short", day: "numeric" }),
      })),
    [dates, formatDate]
  );

  const slotOptions = useMemo(
    () =>
      slots.map((s) => ({
        value: s,
        label: formatTime(s),
      })),
    [slots, formatTime]
  );

  const handleSave = async () => {
    if (!appointment || !date || !time) return;
    setErrorMsg("");
    setSaving(true);
    try {
      const updated = await rescheduleDeskAppointment(appointment.id, date, time);
      onRescheduled(updated);
      onOpenChange(false);
    } catch (err) {
      const key = errorKeyFrom(err, "reschedule_failed");
      setErrorMsg(t.errors[key] || copy.rescheduleFailed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={Boolean(appointment)} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
            <RefreshCw aria-hidden="true" className="size-4 text-brand-primary" />
            {copy.rescheduleTitle}
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            {appointment
              ? interpolate(copy.rescheduleDesc, {
                  patient: appointment.patientName,
                  service: serviceTitle,
                })
              : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {appointment && (
            <p className="flex items-center gap-1.5 rounded-xl bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
              <Clock aria-hidden="true" className="size-3.5" />
              <span className="tabular-nums">
                {formatDate(appointment.date, {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                })}{" "}
                · {formatTime(appointment.time)}
              </span>
            </p>
          )}

          <AppCombobox
            label={copy.chooseDate}
            options={dateOptions}
            value={date}
            onValueChange={(val) => {
              setDate(val);
              setTime("");
            }}
            placeholder={loadingDates ? copy.loadingAvailability : copy.chooseDate}
            emptyMessage={copy.noDatesAvailable}
            disabled={loadingDates || dateOptions.length === 0}
            readOnly
          />

          <AppCombobox
            label={copy.chooseTime}
            options={slotOptions}
            value={time}
            onValueChange={setTime}
            placeholder={loadingSlots ? copy.loadingAvailability : copy.chooseTime}
            emptyMessage={copy.noSlotsAvailable}
            disabled={!date || loadingSlots || slotOptions.length === 0}
            readOnly
          />

          {errorMsg && (
            <AlertErrorWithEverything
              description={errorMsg}
              onDismiss={() => setErrorMsg("")}
              dismissLabel={copy.dismiss}
            />
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => onOpenChange(false)}
            className="min-h-11 rounded-xl text-xs"
          >
            {copy.cancelKeepBtn}
          </Button>
          <Button
            type="button"
            variant="accent"
            disabled={saving || !date || !time}
            onClick={handleSave}
            className="min-h-11 rounded-xl text-xs font-semibold"
          >
            {saving ? copy.rescheduling : copy.saveReschedule}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
