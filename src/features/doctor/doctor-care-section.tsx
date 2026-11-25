"use client";

import { useId, useMemo, useRef, useState, type FormEvent } from "react";
import { motion } from "motion/react";
import {
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  FileText,
  Info,
  Pill,
  Plus,
  ShieldCheck,
  Stethoscope,
  Trash2,
} from "lucide-react";
import { DASHBOARD_EASE } from "@/components/shared/dashboard-motion";
import {
  type Appointment,
  type Service,
  type VisitCareSummary,
} from "@/data/mock/catalog";
import { localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import { useClinic } from "@/data/use-clinic";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HoldButton } from "@/components/ui/hold-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AppCombobox, type ComboboxOption } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";

export type DoctorCareSectionProps = {
  patientId: string;
  appointments: readonly Appointment[];
  careSummaries: readonly VisitCareSummary[];
  services: readonly Service[];
  onSaved: () => Promise<void> | void;
};

type InstructionRow = {
  key: string;
  text: string;
};

type PrescriptionRow = {
  key: string;
  medication: string;
  dosage: string;
  frequency: string;
  durationDays: string;
  instructions: string;
};

const VISIT_DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
};

const SHORT_DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  month: "short",
  day: "numeric",
  year: "numeric",
};

function isIsoDateString(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isTimeString(value: string): boolean {
  return /^\d{2}:\d{2}$/.test(value);
}

export function DoctorCareSection({
  patientId,
  appointments,
  careSummaries,
  services,
  onSaved,
}: DoctorCareSectionProps) {
  const { locale, formatDate, formatTime, t } = useI18n();
  const clinic = useClinic();
  const whatWasDoneId = useId();
  const nextRowRef = useRef(0);

  const nextKey = (prefix: string) => {
    nextRowRef.current += 1;
    return `${prefix}-${nextRowRef.current}`;
  };

  const eligibleAppointments = useMemo(() => {
    return appointments
      .filter((appt) => appt.status === "in_progress" || appt.status === "completed")
      .sort((a, b) => {
        if (a.status !== b.status) {
          return a.status === "in_progress" ? -1 : 1;
        }
        return `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`);
      });
  }, [appointments]);

  const serviceLookup = useMemo(() => {
    const map = new Map<string, Service>();
    for (const srv of services) map.set(srv.id, srv);
    for (const srv of clinic.services) {
      if (!map.has(srv.id)) map.set(srv.id, srv);
    }
    return map;
  }, [services, clinic.services]);

  const appointmentLookup = useMemo(() => {
    const map = new Map<string, Appointment>();
    for (const appt of appointments) map.set(appt.id, appt);
    return map;
  }, [appointments]);

  const appointmentOptions = useMemo<ComboboxOption[]>(() => {
    return eligibleAppointments.map((appt) => {
      const svc = serviceLookup.get(appt.serviceId);
      const serviceTitle = svc ? localizedService(svc, locale).title : t.doctor.care.unknownService;
      const dateLabel = isIsoDateString(appt.date)
        ? formatDate(appt.date, SHORT_DATE_OPTIONS)
        : appt.date;
      const timeLabel = isTimeString(appt.time) ? formatTime(appt.time) : appt.time;
      const statusLabel =
        appt.status === "in_progress"
          ? t.doctor.care.statusInProgress
          : t.doctor.care.statusCompleted;
      return {
        value: appt.id,
        label: `${dateLabel} · ${timeLabel} — ${serviceTitle} (${statusLabel})`,
      };
    });
  }, [eligibleAppointments, serviceLookup, locale, formatDate, formatTime, t]);

  const [selectedAppointmentId, setSelectedAppointmentId] = useState("");
  const [whatWasDone, setWhatWasDone] = useState("");
  const [instructionRows, setInstructionRows] = useState<InstructionRow[]>([]);
  const [prescriptionRows, setPrescriptionRows] = useState<PrescriptionRow[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const effectiveAppointmentId = eligibleAppointments.some(
    (appt) => appt.id === selectedAppointmentId
  )
    ? selectedAppointmentId
    : (eligibleAppointments[0]?.id ?? "");

  const sortedSummaries = useMemo(() => {
    return [...careSummaries].sort((a, b) => b.visitDate.localeCompare(a.visitDate));
  }, [careSummaries]);

  const handleAddInstruction = (initialText = "") => {
    setSavedNotice(false);
    setInstructionRows((prev) => [...prev, { key: nextKey("inst"), text: initialText }]);
  };

  const handleTogglePreset = (preset: string) => {
    setSavedNotice(false);
    const trimmedPreset = preset.trim();
    const alreadyExists = instructionRows.some(
      (row) => row.text.trim() === trimmedPreset
    );
    if (alreadyExists) return;
    setInstructionRows((prev) => [...prev, { key: nextKey("inst"), text: trimmedPreset }]);
  };

  const handleUpdateInstruction = (key: string, text: string) => {
    setSavedNotice(false);
    setInstructionRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, text } : row))
    );
  };

  const handleRemoveInstruction = (key: string) => {
    setSavedNotice(false);
    setInstructionRows((prev) => prev.filter((row) => row.key !== key));
  };

  const handleAddPrescription = () => {
    setSavedNotice(false);
    setPrescriptionRows((prev) => [
      ...prev,
      {
        key: nextKey("rx"),
        medication: "",
        dosage: "",
        frequency: "",
        durationDays: "5",
        instructions: "",
      },
    ]);
  };

  const handleUpdatePrescription = (
    key: string,
    field: keyof Omit<PrescriptionRow, "key">,
    value: string
  ) => {
    setSavedNotice(false);
    setPrescriptionRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, [field]: value } : row))
    );
  };

  const handleRemovePrescription = (key: string) => {
    setSavedNotice(false);
    setPrescriptionRows((prev) => prev.filter((row) => row.key !== key));
  };

  const resolveApiError = (code?: string): string => {
    if (
      code &&
      code !== "invalid_input" &&
      code in t.errors
    ) {
      return t.errors[code as keyof typeof t.errors];
    }
    return t.doctor.care.saveError;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSavedNotice(false);

    if (!effectiveAppointmentId) {
      setErrorMessage(t.doctor.care.missingAppointment);
      return;
    }

    const trimmedWhatWasDone = whatWasDone.trim();
    if (!trimmedWhatWasDone) {
      setErrorMessage(t.doctor.care.missingWhatWasDone);
      return;
    }

    const parsedPrescriptions: Array<{
      medication: string;
      dosage: string;
      frequency: string;
      durationDays: number;
      instructions: string;
    }> = [];

    for (const row of prescriptionRows) {
      const medication = row.medication.trim();
      const dosage = row.dosage.trim();
      const frequency = row.frequency.trim();
      const instructions = row.instructions.trim();
      const durationDays = Number(row.durationDays.trim());

      if (
        !medication ||
        !dosage ||
        !frequency ||
        !instructions ||
        !Number.isInteger(durationDays) ||
        durationDays < 1 ||
        durationDays > 365
      ) {
        setErrorMessage(t.doctor.care.invalidPrescription);
        return;
      }

      parsedPrescriptions.push({
        medication,
        dosage,
        frequency,
        durationDays,
        instructions,
      });
    }

    const cleanedInstructions = instructionRows
      .map((row) => row.text.trim())
      .filter(Boolean);

    setIsSubmitting(true);
    try {
      const response = await fetch(
        `/api/doctor/patients/care?patientId=${encodeURIComponent(patientId)}`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            appointmentId: effectiveAppointmentId,
            whatWasDone: trimmedWhatWasDone,
            postOpInstructions: cleanedInstructions,
            prescriptions: parsedPrescriptions,
          }),
        }
      );

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        setErrorMessage(resolveApiError(payload.error));
        return;
      }

      setWhatWasDone("");
      setInstructionRows([]);
      setPrescriptionRows([]);
      await onSaved();
      setSavedNotice(true);
    } catch {
      setErrorMessage(t.doctor.care.saveError);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: DASHBOARD_EASE }}
      className="space-y-6"
    >
      <Card className="border-border bg-card shadow-xs">
        <CardHeader className="border-b border-border pb-4">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-subtle text-brand-primary">
              <Stethoscope className="size-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 space-y-1">
              <CardTitle className="text-lg sm:text-xl">{t.doctor.care.title}</CardTitle>
              <CardDescription className="text-sm">{t.doctor.care.subtitle}</CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {eligibleAppointments.length === 0 ? (
            <Alert className="rounded-xl border-border bg-muted/40 p-4">
              <Info className="size-5 text-brand-primary" aria-hidden="true" />
              <AlertTitle className="text-sm font-semibold text-foreground">
                {t.doctor.care.noEligibleVisits}
              </AlertTitle>
              <AlertDescription className="text-sm text-muted-foreground">
                {t.doctor.care.noEligibleVisitsHint}
              </AlertDescription>
            </Alert>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6" noValidate>
              {errorMessage && (
                <AlertErrorWithEverything
                  title={t.doctor.care.errorTitle}
                  description={errorMessage}
                  dismissLabel={t.doctor.care.dismissLabel}
                  onDismiss={() => setErrorMessage(null)}
                />
              )}

              {savedNotice && (
                <Alert className="rounded-xl border-emerald-500/40 bg-emerald-500/10 p-4 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="size-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <AlertTitle className="text-sm font-semibold">{t.doctor.care.saved}</AlertTitle>
                </Alert>
              )}

              <div className="space-y-2">
                <AppCombobox
                  label={t.doctor.care.selectAppointment}
                  options={appointmentOptions}
                  value={effectiveAppointmentId}
                  onValueChange={(nextValue) => {
                    setSavedNotice(false);
                    setSelectedAppointmentId(nextValue);
                  }}
                  placeholder={t.doctor.care.selectAppointmentPlaceholder}
                  emptyMessage={t.doctor.care.noEligibleVisits}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor={whatWasDoneId} className="text-sm font-medium">
                  {t.doctor.care.whatWasDone}
                </Label>
                <Textarea
                  id={whatWasDoneId}
                  value={whatWasDone}
                  onChange={(e) => {
                    setSavedNotice(false);
                    setWhatWasDone(e.target.value);
                  }}
                  placeholder={t.doctor.care.whatWasDonePlaceholder}
                  rows={4}
                  maxLength={4000}
                  className="min-h-28 text-sm bg-background"
                  required
                />
              </div>

              <Separator />

              {/* Post-operative instructions */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="size-4 text-brand-primary" aria-hidden="true" />
                    <span className="text-sm font-semibold text-foreground">
                      {t.doctor.care.postOpInstructions}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleAddInstruction("")}
                    disabled={instructionRows.length >= 30}
                    className="min-h-11 px-3.5 text-sm font-medium"
                  >
                    <Plus className="size-4 me-1.5" aria-hidden="true" />
                    {t.doctor.care.addInstruction}
                  </Button>
                </div>

                {/* Quick presets */}
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-muted-foreground">
                    {t.doctor.care.postOpPresetsLabel}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {t.doctor.care.postOpPresets.map((preset) => {
                      const isAdded = instructionRows.some(
                        (row) => row.text.trim() === preset.trim()
                      );
                      return (
                        <Button
                          key={preset}
                          type="button"
                          variant={isAdded ? "secondary" : "outline"}
                          onClick={() => handleTogglePreset(preset)}
                          disabled={isAdded || instructionRows.length >= 30}
                          className="min-h-11 h-auto py-2 px-3 text-start whitespace-normal text-sm font-normal"
                        >
                          {isAdded ? (
                            <Check className="size-4 shrink-0 me-1.5 text-brand-primary" aria-hidden="true" />
                          ) : (
                            <Plus className="size-4 shrink-0 me-1.5 text-muted-foreground" aria-hidden="true" />
                          )}
                          <span>{preset}</span>
                        </Button>
                      );
                    })}
                  </div>
                </div>

                {instructionRows.length === 0 ? (
                  <p className="rounded-xl bg-muted/40 p-3.5 text-sm text-muted-foreground">
                    {t.doctor.care.noInstructionsAdded}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {instructionRows.map((row, idx) => (
                      <div key={row.key} className="flex items-center gap-2 min-w-0">
                        <Input
                          value={row.text}
                          onChange={(e) => handleUpdateInstruction(row.key, e.target.value)}
                          placeholder={t.doctor.care.instructionPlaceholder}
                          aria-label={`${t.doctor.care.postOpInstructions} #${idx + 1}`}
                          maxLength={500}
                          className="min-w-0 flex-1 text-sm"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          onClick={() => handleRemoveInstruction(row.key)}
                          aria-label={t.doctor.care.removeInstruction}
                          className="min-h-11 min-w-11 shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <Separator />

              {/* Prescriptions */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Pill className="size-4 text-brand-primary" aria-hidden="true" />
                    <span className="text-sm font-semibold text-foreground">
                      {t.doctor.care.prescriptions}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleAddPrescription}
                    disabled={prescriptionRows.length >= 30}
                    className="min-h-11 px-3.5 text-sm font-medium"
                  >
                    <Plus className="size-4 me-1.5" aria-hidden="true" />
                    {t.doctor.care.addPrescription}
                  </Button>
                </div>

                {prescriptionRows.length === 0 ? (
                  <p className="rounded-xl bg-muted/40 p-3.5 text-sm text-muted-foreground">
                    {t.doctor.care.noPrescriptionsAdded}
                  </p>
                ) : (
                  <div className="space-y-4">
                    {prescriptionRows.map((row, idx) => {
                      const medId = `${row.key}-med`;
                      const dosageId = `${row.key}-dosage`;
                      const freqId = `${row.key}-freq`;
                      const daysId = `${row.key}-days`;
                      const instId = `${row.key}-inst`;

                      return (
                        <div
                          key={row.key}
                          className="rounded-xl border border-border bg-muted/25 p-4 space-y-4"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-foreground">
                              #{idx + 1} · {row.medication.trim() || t.doctor.care.medication}
                            </span>
                            <HoldButton
                              variant="destructive"
                              icon={Trash2}
                              holdDuration={1000}
                              holdingLabel={t.doctor.care.removePrescription}
                              completeLabel={t.doctor.care.removePrescription}
                              onHoldComplete={() => handleRemovePrescription(row.key)}
                              className="min-h-11 rounded-xl px-3 text-sm font-medium"
                            >
                              {t.doctor.care.removePrescription}
                            </HoldButton>
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                              <Label htmlFor={medId} className="text-sm">
                                {t.doctor.care.medication}
                              </Label>
                              <Input
                                id={medId}
                                value={row.medication}
                                onChange={(e) =>
                                  handleUpdatePrescription(row.key, "medication", e.target.value)
                                }
                                placeholder={t.doctor.care.medicationPlaceholder}
                                maxLength={200}
                                className="text-sm"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <Label htmlFor={dosageId} className="text-sm">
                                {t.doctor.care.dosage}
                              </Label>
                              <Input
                                id={dosageId}
                                value={row.dosage}
                                onChange={(e) =>
                                  handleUpdatePrescription(row.key, "dosage", e.target.value)
                                }
                                placeholder={t.doctor.care.dosagePlaceholder}
                                maxLength={120}
                                className="text-sm"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <Label htmlFor={freqId} className="text-sm">
                                {t.doctor.care.frequency}
                              </Label>
                              <Input
                                id={freqId}
                                value={row.frequency}
                                onChange={(e) =>
                                  handleUpdatePrescription(row.key, "frequency", e.target.value)
                                }
                                placeholder={t.doctor.care.frequencyPlaceholder}
                                maxLength={120}
                                className="text-sm"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <Label htmlFor={daysId} className="text-sm">
                                {t.doctor.care.durationDays}
                              </Label>
                              <Input
                                id={daysId}
                                type="number"
                                min={1}
                                max={365}
                                step={1}
                                inputMode="numeric"
                                value={row.durationDays}
                                onChange={(e) =>
                                  handleUpdatePrescription(row.key, "durationDays", e.target.value)
                                }
                                className="text-sm tabular-nums"
                              />
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <Label htmlFor={instId} className="text-sm">
                              {t.doctor.care.instructions}
                            </Label>
                            <Input
                              id={instId}
                              value={row.instructions}
                              onChange={(e) =>
                                handleUpdatePrescription(row.key, "instructions", e.target.value)
                              }
                              placeholder={t.doctor.care.instructionsPlaceholder}
                              maxLength={500}
                              className="text-sm"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                <Button
                  type="submit"
                  variant="accent"
                  disabled={isSubmitting}
                  className="min-h-11 px-5 text-sm font-semibold"
                >
                  {isSubmitting ? t.doctor.care.saving : t.doctor.care.saveCareSummary}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      {/* Existing Visit Care Summaries */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-base sm:text-lg font-semibold text-foreground">
            <ClipboardList className="size-5 text-brand-primary" aria-hidden="true" />
            <span>{t.doctor.care.historyTitle}</span>
          </h3>
          <Badge variant="secondary" className="text-xs tabular-nums">
            {sortedSummaries.length}
          </Badge>
        </div>

        {sortedSummaries.length === 0 ? (
          <Card className="border-border bg-card p-6 text-center text-sm text-muted-foreground">
            {t.doctor.care.noHistory}
          </Card>
        ) : (
          <div className="space-y-4">
            {sortedSummaries.map((summary) => {
              const service = serviceLookup.get(summary.serviceId);
              const serviceTitle = service
                ? localizedService(service, locale).title
                : t.doctor.care.unknownService;
              const doctor = clinic.doctors.find((d) => d.id === summary.doctorId);
              const doctorName = doctor ? localizedDoctor(doctor, locale).name : null;
              const linkedAppointment = summary.appointmentId
                ? appointmentLookup.get(summary.appointmentId)
                : undefined;
              const formattedDate = isIsoDateString(summary.visitDate)
                ? formatDate(summary.visitDate, VISIT_DATE_OPTIONS)
                : summary.visitDate;
              const postOpList = summary.postOpInstructions ?? [];
              const rxList = summary.prescriptions ?? [];

              return (
                <Card key={summary.id} className="border-border bg-card shadow-xs overflow-hidden">
                  <CardHeader className="border-b border-border bg-muted/30 pb-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <CardTitle className="text-base sm:text-lg font-bold break-words">
                          {serviceTitle}
                        </CardTitle>
                        <CardDescription className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar className="size-3.5 text-brand-primary" aria-hidden="true" />
                            <span>{formattedDate}</span>
                            {linkedAppointment && isTimeString(linkedAppointment.time) && (
                              <span>· {formatTime(linkedAppointment.time)}</span>
                            )}
                          </span>
                          {doctorName && (
                            <>
                              <span aria-hidden="true">•</span>
                              <span className="font-medium text-foreground">{doctorName}</span>
                            </>
                          )}
                        </CardDescription>
                      </div>

                      <Badge variant="outline" className="text-xs font-mono shrink-0">
                        #{summary.id.slice(-6).toUpperCase()}
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-5 pt-5">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                        <FileText className="size-4 text-brand-primary" aria-hidden="true" />
                        <span>{t.doctor.care.whatWasDone}</span>
                      </div>
                      <p className="rounded-xl bg-muted/40 p-4 text-sm leading-relaxed text-foreground whitespace-pre-wrap break-words">
                        {summary.whatWasDone}
                      </p>
                    </div>

                    {postOpList.length > 0 && (
                      <>
                        <Separator />
                        <div className="space-y-2.5">
                          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                            <ShieldCheck className="size-4 text-brand-primary" aria-hidden="true" />
                            <span>{t.doctor.care.postOpInstructions}</span>
                          </div>
                          <ul className="space-y-2">
                            {postOpList.map((rule, idx) => (
                              <li
                                key={`${summary.id}-postop-${idx}`}
                                className="flex items-start gap-2.5 rounded-lg bg-muted/35 p-3 text-sm text-foreground break-words"
                              >
                                <Check className="size-4 shrink-0 mt-0.5 text-brand-primary" aria-hidden="true" />
                                <span className="min-w-0 break-words">{rule}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </>
                    )}

                    <Separator />

                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                          <Pill className="size-4 text-brand-primary" aria-hidden="true" />
                          <span>{t.doctor.care.prescriptions}</span>
                        </div>
                        {rxList.length > 0 && (
                          <Badge variant="secondary" className="text-xs tabular-nums">
                            {rxList.length}
                          </Badge>
                        )}
                      </div>

                      {rxList.length === 0 ? (
                        <p className="rounded-lg bg-muted/25 p-3.5 text-sm text-muted-foreground">
                          {t.doctor.care.noPrescriptionsRecorded}
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {rxList.map((rx) => (
                            <div
                              key={rx.id}
                              className="rounded-xl bg-muted/40 p-4 space-y-2 min-w-0"
                            >
                              <div className="flex items-start justify-between gap-2 min-w-0">
                                <span className="min-w-0 font-semibold text-sm text-foreground break-words">
                                  {rx.medication}
                                </span>
                                <Badge variant="outline" className="text-xs shrink-0 tabular-nums">
                                  {interpolate(t.doctor.care.durationDaysLabel, {
                                    days: rx.durationDays,
                                  })}
                                </Badge>
                              </div>
                              <p className="text-sm text-foreground break-words">
                                <span className="font-medium">{rx.dosage}</span> · {rx.frequency}
                              </p>
                              <p className="text-sm text-muted-foreground break-words">
                                {rx.instructions}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </motion.div>
  );
}
