"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CalendarCheck2,
  CheckCircle2,
  CircleX,
  Clock,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  fdiToothLabels,
  fdiToothNumbers,
  type Service,
  type TreatmentPhase,
  type TreatmentPlan,
} from "@/data/mock/catalog";
import { localizedService } from "@/data/mock/localized-copy";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HoldButton } from "@/components/ui/hold-button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AppCombobox, type ComboboxOption } from "@/components/ui/combobox";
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

const PHASE_ORDERS: readonly (1 | 2 | 3)[] = [1, 2, 3] as const;
const PHASE_PRIORITIES: readonly TreatmentPhase["priority"][] = [
  "urgent",
  "restorative",
  "elective",
] as const;

type PhaseDraft = {
  clientKey: string;
  id?: string;
  order: 1 | 2 | 3;
  priority: TreatmentPhase["priority"];
  title: string;
  description: string;
  toothNumber?: number;
  serviceId: string;
  durationMinutes: string;
  totalFeeEgp: string;
  outOfPocketEgp: string;
  insuranceScaffoldNote: string;
  scheduledAppointmentId?: string;
};

let nextDraftCounter = 1;
function createClientKey(): string {
  nextDraftCounter += 1;
  return `draft-phase-${nextDraftCounter}`;
}

function toDraftPhases(plan: TreatmentPlan | null): PhaseDraft[] {
  if (!plan || plan.phases.length === 0) return [];
  return plan.phases.map((phase) => ({
    clientKey: phase.id || createClientKey(),
    id: phase.id,
    order: phase.order,
    priority: phase.priority,
    title: phase.title,
    description: phase.description,
    toothNumber: phase.toothNumber,
    serviceId: phase.serviceId,
    durationMinutes: String(phase.durationMinutes),
    totalFeeEgp: String(phase.totalFeeEgp),
    outOfPocketEgp: String(phase.outOfPocketEgp),
    insuranceScaffoldNote: phase.insuranceScaffoldNote ?? "",
    scheduledAppointmentId: phase.scheduledAppointmentId,
  }));
}

function parseStrictInt(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export type DoctorTreatmentPlanEditorProps = {
  patientEmail: string;
  treatmentPlan: TreatmentPlan | null;
  services: readonly Service[];
  hasAccount: boolean;
  onSaved: (updatedPlan: TreatmentPlan) => void;
};

export function DoctorTreatmentPlanEditor(props: DoctorTreatmentPlanEditorProps) {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const planSyncKey = useMemo(() => {
    const plan = props.treatmentPlan;
    if (!plan) return `${props.patientEmail}:empty`;
    const phasesSig = plan.phases
      .map(
        (p) =>
          `${p.id}:${p.order}:${p.priority}:${p.title}:${p.serviceId}:${p.durationMinutes}:${p.totalFeeEgp}:${p.outOfPocketEgp}:${p.scheduledAppointmentId ?? ""}`
      )
      .join("|");
    return `${props.patientEmail}:${plan.id}:${plan.status}:${plan.approvedAt ?? ""}:${phasesSig}`;
  }, [props.patientEmail, props.treatmentPlan]);

  return (
    <DoctorTreatmentPlanForm
      key={planSyncKey}
      {...props}
      errorMessage={errorMessage}
      successMessage={successMessage}
      setErrorMessage={setErrorMessage}
      setSuccessMessage={setSuccessMessage}
    />
  );
}

function DoctorTreatmentPlanForm({
  patientEmail,
  treatmentPlan,
  services,
  hasAccount,
  onSaved,
  errorMessage,
  successMessage,
  setErrorMessage,
  setSuccessMessage,
}: DoctorTreatmentPlanEditorProps & {
  errorMessage: string | null;
  successMessage: string | null;
  setErrorMessage: (msg: string | null) => void;
  setSuccessMessage: (msg: string | null) => void;
}) {
  const { locale, formatDate, t } = useI18n();
  const [draftPhases, setDraftPhases] = useState<PhaseDraft[]>(() =>
    toDraftPhases(treatmentPlan)
  );
  const [isSaving, setIsSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const isApproved = treatmentPlan?.status === "approved";

  const orderOptions = useMemo<ComboboxOption[]>(
    () =>
      PHASE_ORDERS.map((order) => ({
        value: String(order),
        label: interpolate(t.doctor.chart.phaseNumberTitle, { order }),
      })),
    [t]
  );

  const priorityOptions = useMemo<ComboboxOption[]>(() => {
    const labels: Record<TreatmentPhase["priority"], string> = {
      urgent: t.doctor.chart.priorityUrgent,
      restorative: t.doctor.chart.priorityRestorative,
      elective: t.doctor.chart.priorityElective,
    };
    return PHASE_PRIORITIES.map((priority) => ({
      value: priority,
      label: labels[priority],
    }));
  }, [t]);

  const serviceOptions = useMemo<ComboboxOption[]>(
    () =>
      services.map((service) => ({
        value: service.id,
        label: `${localizedService(service, locale).title} (${service.durationMinutes}m)`,
      })),
    [services, locale]
  );

  const toothOptions = useMemo<ComboboxOption[]>(
    () => [
      { value: "none", label: t.doctor.chart.toothGeneralArch },
      ...fdiToothNumbers.map((num) => ({
        value: String(num),
        label: `#${num}${fdiToothLabels[num] ? ` — ${fdiToothLabels[num]}` : ""}`,
      })),
    ],
    [t]
  );

  const totals = useMemo(() => {
    let totalFee = 0;
    let totalOutOfPocket = 0;
    for (const phase of draftPhases) {
      totalFee += parseStrictInt(phase.totalFeeEgp) ?? 0;
      totalOutOfPocket += parseStrictInt(phase.outOfPocketEgp) ?? 0;
    }
    return { totalFee, totalOutOfPocket };
  }, [draftPhases]);

  const updatePhase = (clientKey: string, patch: Partial<PhaseDraft>) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setDraftPhases((prev) =>
      prev.map((item) => (item.clientKey === clientKey ? { ...item, ...patch } : item))
    );
  };

  const handleAddPhase = () => {
    if (!hasAccount || draftPhases.length >= 20) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    const defaultService = services[0];
    const nextOrder = Math.min(3, draftPhases.length + 1) as 1 | 2 | 3;
    const defaultPriority: TreatmentPhase["priority"] =
      nextOrder === 1 ? "urgent" : nextOrder === 2 ? "restorative" : "elective";

    setDraftPhases((prev) => [
      ...prev,
      {
        clientKey: createClientKey(),
        order: nextOrder,
        priority: defaultPriority,
        title: "",
        description: "",
        serviceId: defaultService?.id ?? "service-1",
        durationMinutes: String(defaultService?.durationMinutes ?? 45),
        totalFeeEgp: "0",
        outOfPocketEgp: "0",
        insuranceScaffoldNote: "",
      },
    ]);
  };

  const handleRemovePhase = (clientKey: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setDraftPhases((prev) => prev.filter((item) => item.clientKey !== clientKey));
  };

  const handleMovePhase = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= draftPhases.length) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    setDraftPhases((prev) => {
      const next = [...prev];
      const current = { ...next[index] };
      const target = { ...next[targetIndex] };
      if (current.order !== target.order) {
        const currentOrder = current.order;
        current.order = target.order;
        target.order = currentOrder;
      }
      next[index] = target;
      next[targetIndex] = current;
      return next;
    });
  };

  const buildValidatedPayload = () => {
    const payloadPhases = [];
    for (const phase of draftPhases) {
      const title = phase.title.trim();
      const description = phase.description.trim();
      const duration = parseStrictInt(phase.durationMinutes);
      const totalFee = parseStrictInt(phase.totalFeeEgp);
      const outOfPocket = parseStrictInt(phase.outOfPocketEgp);

      if (
        !title ||
        !description ||
        !phase.serviceId ||
        duration === null ||
        duration < 15 ||
        duration > 180 ||
        totalFee === null ||
        totalFee < 0 ||
        totalFee > 1_000_000 ||
        outOfPocket === null ||
        outOfPocket < 0 ||
        outOfPocket > 1_000_000
      ) {
        return null;
      }

      payloadPhases.push({
        ...(phase.id ? { id: phase.id } : {}),
        order: phase.order,
        priority: phase.priority,
        title,
        description,
        toothNumber: phase.toothNumber ?? null,
        serviceId: phase.serviceId,
        durationMinutes: duration,
        totalFeeEgp: totalFee,
        outOfPocketEgp: outOfPocket,
        insuranceScaffoldNote: phase.insuranceScaffoldNote.trim() || null,
      });
    }
    return payloadPhases;
  };

  const submitPlan = async () => {
    const validatedPhases = buildValidatedPayload();
    if (!validatedPhases) {
      setErrorMessage(t.doctor.chart.phaseValidationError);
      setConfirmOpen(false);
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await fetch(
        `/api/doctor/patients/${encodeURIComponent(patientEmail)}/treatment-plan`,
        {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phases: validatedPhases }),
        }
      );

      const body = (await res.json().catch(() => ({}))) as {
        treatmentPlan?: TreatmentPlan;
        approvalReset?: boolean;
        error?: string;
      };

      if (!res.ok) {
        if (res.status === 409 && body.error === "phase_invoiced") {
          setErrorMessage(t.doctor.chart.phaseInvoicedError);
        } else if (body.error && body.error in t.errors) {
          setErrorMessage(t.errors[body.error as keyof typeof t.errors]);
        } else {
          setErrorMessage(t.doctor.chart.savePlanFailed);
        }
        setConfirmOpen(false);
        return;
      }

      if (body.treatmentPlan) {
        onSaved(body.treatmentPlan);
      }
      setConfirmOpen(false);
      setSuccessMessage(
        body.approvalReset ? t.doctor.chart.approvalResetNotice : t.doctor.chart.saved
      );
    } catch {
      setErrorMessage(t.doctor.chart.savePlanFailed);
      setConfirmOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveClick = () => {
    if (!hasAccount) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    const validatedPhases = buildValidatedPayload();
    if (!validatedPhases) {
      setErrorMessage(t.doctor.chart.phaseValidationError);
      return;
    }

    if (isApproved) {
      setConfirmOpen(true);
      return;
    }

    void submitPlan();
  };

  const approvedDateText = treatmentPlan?.approvedAt
    ? formatDate(treatmentPlan.approvedAt.slice(0, 10), {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "";

  return (
    <Card className="border-border bg-card shadow-xs">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="text-lg sm:text-xl">
              {t.doctor.chart.treatmentPlanTitle}
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm">
              {t.doctor.chart.treatmentPlanSubtitle}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isApproved ? (
              <Badge variant="success" className="gap-1.5 py-1 px-3 text-xs font-semibold">
                <ShieldCheck aria-hidden="true" className="size-3.5" />
                {t.doctor.chart.planStatusApproved}
              </Badge>
            ) : (
              <Badge variant="secondary" className="gap-1.5 py-1 px-3 text-xs font-semibold">
                <Clock aria-hidden="true" className="size-3.5 text-brand-primary" />
                {t.doctor.chart.planStatusProposed}
              </Badge>
            )}
          </div>
        </div>

        {isApproved && treatmentPlan?.signedByName && (
          <p className="text-xs text-muted-foreground">
            {interpolate(t.doctor.chart.approvedByMeta, {
              name: treatmentPlan.signedByName,
              date: approvedDateText || "—",
            })}
          </p>
        )}
      </CardHeader>

      <CardContent className="space-y-5">
        {isApproved && (
          <Alert className="border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200">
            <AlertTriangle aria-hidden="true" className="size-4 text-amber-600 dark:text-amber-400" />
            <AlertTitle className="text-sm font-semibold">
              {t.doctor.chart.planStatusApproved}
            </AlertTitle>
            <AlertDescription className="text-xs sm:text-sm text-amber-800/90 dark:text-amber-200/90">
              {t.doctor.chart.approvalResetWarning}
            </AlertDescription>
          </Alert>
        )}

        {draftPhases.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center text-sm text-muted-foreground">
            {t.doctor.chart.noPhasesYet}
          </div>
        ) : (
          <div className="space-y-4">
            {draftPhases.map((phase, index) => {
              const idPrefix = `phase-${phase.clientKey}`;
              return (
                <div
                  key={phase.clientKey}
                  className="space-y-4 rounded-xl border border-border bg-background/60 p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="info" className="text-xs font-semibold">
                        {interpolate(t.doctor.chart.phaseNumberTitle, { order: phase.order })}
                      </Badge>
                      <Badge
                        variant={
                          phase.priority === "urgent"
                            ? "destructive"
                            : phase.priority === "restorative"
                            ? "secondary"
                            : "default"
                        }
                        className="text-xs"
                      >
                        {phase.priority === "urgent"
                          ? t.doctor.chart.priorityUrgent
                          : phase.priority === "restorative"
                          ? t.doctor.chart.priorityRestorative
                          : t.doctor.chart.priorityElective}
                      </Badge>
                      {phase.scheduledAppointmentId && (
                        <Badge variant="success" className="gap-1 text-xs">
                          <CalendarCheck2 aria-hidden="true" className="size-3" />
                          {t.doctor.chart.scheduledBadge}
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={t.doctor.chart.movePhaseUp}
                        title={t.doctor.chart.movePhaseUp}
                        disabled={index === 0 || isSaving || !hasAccount}
                        onClick={() => handleMovePhase(index, -1)}
                        className="min-h-11 min-w-11 px-2.5"
                      >
                        <ArrowUp aria-hidden="true" className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={t.doctor.chart.movePhaseDown}
                        title={t.doctor.chart.movePhaseDown}
                        disabled={index === draftPhases.length - 1 || isSaving || !hasAccount}
                        onClick={() => handleMovePhase(index, 1)}
                        className="min-h-11 min-w-11 px-2.5"
                      >
                        <ArrowDown aria-hidden="true" className="size-4" />
                      </Button>
                      <HoldButton
                        variant="destructive"
                        icon={Trash2}
                        holdDuration={1200}
                        disabled={isSaving || !hasAccount}
                        holdingLabel={t.doctor.chart.removePhase}
                        completeLabel={t.doctor.chart.removePhase}
                        onHoldComplete={() => handleRemovePhase(phase.clientKey)}
                        className="min-h-11 gap-1.5 rounded-xl px-3 text-xs font-semibold"
                      >
                        {t.doctor.chart.removePhase}
                      </HoldButton>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <AppCombobox
                      label={t.doctor.chart.phaseOrderLabel}
                      options={orderOptions}
                      value={String(phase.order)}
                      readOnly
                      disabled={isSaving || !hasAccount}
                      onValueChange={(next) => {
                        const parsed = Number.parseInt(next, 10);
                        if (parsed === 1 || parsed === 2 || parsed === 3) {
                          updatePhase(phase.clientKey, { order: parsed });
                        }
                      }}
                    />

                    <AppCombobox
                      label={t.doctor.chart.phasePriorityLabel}
                      options={priorityOptions}
                      value={phase.priority}
                      readOnly
                      disabled={isSaving || !hasAccount}
                      onValueChange={(next) => {
                        if (next === "urgent" || next === "restorative" || next === "elective") {
                          updatePhase(phase.clientKey, { priority: next });
                        }
                      }}
                    />

                    <AppCombobox
                      label={t.doctor.chart.phaseToothLabel}
                      options={toothOptions}
                      value={phase.toothNumber ? String(phase.toothNumber) : "none"}
                      disabled={isSaving || !hasAccount}
                      onValueChange={(next) => {
                        if (!next || next === "none") {
                          updatePhase(phase.clientKey, { toothNumber: undefined });
                        } else {
                          const num = Number.parseInt(next, 10);
                          if (Number.isInteger(num)) {
                            updatePhase(phase.clientKey, { toothNumber: num });
                          }
                        }
                      }}
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor={`${idPrefix}-title`} className="text-sm font-medium">
                        {t.doctor.chart.phaseTitleLabel}
                      </Label>
                      <Input
                        id={`${idPrefix}-title`}
                        value={phase.title}
                        maxLength={200}
                        disabled={isSaving || !hasAccount}
                        placeholder={t.doctor.chart.phaseTitlePlaceholder}
                        onChange={(e) => updatePhase(phase.clientKey, { title: e.target.value })}
                        className="min-h-11 bg-background"
                      />
                    </div>

                    <AppCombobox
                      label={t.doctor.chart.phaseServiceLabel}
                      options={serviceOptions}
                      value={phase.serviceId}
                      disabled={isSaving || !hasAccount}
                      onValueChange={(nextServiceId) => {
                        if (!nextServiceId) return;
                        const selectedService = services.find((s) => s.id === nextServiceId);
                        updatePhase(phase.clientKey, {
                          serviceId: nextServiceId,
                          ...(selectedService
                            ? { durationMinutes: String(selectedService.durationMinutes) }
                            : {}),
                        });
                      }}
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label htmlFor={`${idPrefix}-duration`} className="text-sm font-medium">
                        {t.doctor.chart.phaseDurationLabel}
                      </Label>
                      <Input
                        id={`${idPrefix}-duration`}
                        type="number"
                        inputMode="numeric"
                        min={15}
                        max={180}
                        value={phase.durationMinutes}
                        disabled={isSaving || !hasAccount}
                        onChange={(e) =>
                          updatePhase(phase.clientKey, { durationMinutes: e.target.value })
                        }
                        className="min-h-11 bg-background tabular-nums"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor={`${idPrefix}-total-fee`} className="text-sm font-medium">
                        {t.doctor.chart.phaseTotalFeeLabel}
                      </Label>
                      <Input
                        id={`${idPrefix}-total-fee`}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={1000000}
                        value={phase.totalFeeEgp}
                        disabled={isSaving || !hasAccount}
                        onChange={(e) =>
                          updatePhase(phase.clientKey, { totalFeeEgp: e.target.value })
                        }
                        className="min-h-11 bg-background tabular-nums"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor={`${idPrefix}-oop`} className="text-sm font-medium">
                        {t.doctor.chart.phaseOutOfPocketLabel}
                      </Label>
                      <Input
                        id={`${idPrefix}-oop`}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={1000000}
                        value={phase.outOfPocketEgp}
                        disabled={isSaving || !hasAccount}
                        onChange={(e) =>
                          updatePhase(phase.clientKey, { outOfPocketEgp: e.target.value })
                        }
                        className="min-h-11 bg-background tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor={`${idPrefix}-insurance`} className="text-sm font-medium">
                      {t.doctor.chart.phaseInsuranceNoteLabel}
                    </Label>
                    <Input
                      id={`${idPrefix}-insurance`}
                      value={phase.insuranceScaffoldNote}
                      maxLength={500}
                      disabled={isSaving || !hasAccount}
                      placeholder={t.doctor.chart.phaseInsuranceNotePlaceholder}
                      onChange={(e) =>
                        updatePhase(phase.clientKey, { insuranceScaffoldNote: e.target.value })
                      }
                      className="min-h-11 bg-background"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor={`${idPrefix}-description`} className="text-sm font-medium">
                      {t.doctor.chart.phaseDescriptionLabel}
                    </Label>
                    <Textarea
                      id={`${idPrefix}-description`}
                      value={phase.description}
                      maxLength={2000}
                      rows={3}
                      disabled={isSaving || !hasAccount}
                      placeholder={t.doctor.chart.phaseDescriptionPlaceholder}
                      onChange={(e) =>
                        updatePhase(phase.clientKey, { description: e.target.value })
                      }
                      className="bg-background"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={!hasAccount || isSaving || draftPhases.length >= 20}
            onClick={handleAddPhase}
            className="min-h-11 gap-1.5"
          >
            <Plus aria-hidden="true" className="size-4" />
            <span>{t.doctor.chart.addPhase}</span>
          </Button>
          {draftPhases.length >= 20 && (
            <span className="text-xs text-muted-foreground">
              {t.doctor.chart.maxPhasesReached}
            </span>
          )}
        </div>

        {/* Clinical Estimate Totals */}
        <div className="rounded-xl border border-border bg-muted/35 p-4 space-y-2">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <span className="block text-xs text-muted-foreground">
                {t.doctor.chart.estimateTotalLabel}
              </span>
              <span className="text-lg font-bold text-foreground tabular-nums">
                {totals.totalFee.toLocaleString(locale === "ar" ? "ar-EG" : "en-US", {
                  numberingSystem: "latn",
                })}{" "}
                {t.patient.overview.currencyEgp}
              </span>
            </div>
            <div>
              <span className="block text-xs text-muted-foreground">
                {t.doctor.chart.estimateOutOfPocketLabel}
              </span>
              <span className="text-lg font-bold text-brand-primary tabular-nums">
                {totals.totalOutOfPocket.toLocaleString(locale === "ar" ? "ar-EG" : "en-US", {
                  numberingSystem: "latn",
                })}{" "}
                {t.patient.overview.currencyEgp}
              </span>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            {t.doctor.chart.clinicalEstimateDisclaimer}
          </p>
        </div>

        {errorMessage && (
          <Alert variant="destructive">
            <CircleX aria-hidden="true" className="size-4" />
            <AlertTitle>{t.doctor.chart.loadErrorTitle}</AlertTitle>
            <AlertDescription className="text-xs sm:text-sm">
              {errorMessage}
            </AlertDescription>
          </Alert>
        )}

        {successMessage && (
          <Alert className="border-brand-border bg-brand-subtle text-foreground">
            <CheckCircle2 aria-hidden="true" className="size-4 text-brand-primary" />
            <AlertTitle className="text-sm font-semibold">{successMessage}</AlertTitle>
          </Alert>
        )}
      </CardContent>

      <CardFooter className="justify-end border-t border-border/60 pt-4">
        <Button
          type="button"
          variant="accent"
          disabled={!hasAccount || isSaving}
          onClick={handleSaveClick}
          className="min-h-11 font-semibold"
        >
          {isSaving ? t.doctor.chart.saving : t.doctor.chart.savePlan}
        </Button>
      </CardFooter>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
              <AlertTriangle aria-hidden="true" className="size-5 text-amber-600 dark:text-amber-400" />
              {t.doctor.chart.confirmResetTitle}
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm leading-relaxed">
              {t.doctor.chart.approvalResetWarning}
            </DialogDescription>
          </DialogHeader>

          {treatmentPlan?.signedByName && (
            <div className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
              {interpolate(t.doctor.chart.approvedByMeta, {
                name: treatmentPlan.signedByName,
                date: approvedDateText || "—",
              })}
            </div>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={isSaving}
              onClick={() => setConfirmOpen(false)}
              className="min-h-11"
            >
              {t.doctor.chart.cancel}
            </Button>
            <Button
              type="button"
              variant="accent"
              disabled={isSaving}
              onClick={() => void submitPlan()}
              className="min-h-11 font-semibold"
            >
              {isSaving ? t.doctor.chart.saving : t.doctor.chart.confirmResetAction}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
