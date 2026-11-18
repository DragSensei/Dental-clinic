"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarPlus,
  CheckCircle2,
  CircleX,
  Mail,
  Phone,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
} from "lucide-react";
import {
  fdiToothLabels,
  fdiToothNumbers,
  type Appointment,
  type PatientIntakeForm,
  type ToothRecord,
  type ToothStatus,
  type TreatmentPlan,
  type VisitCareSummary,
} from "@/data/mock/catalog";
import { useClinic } from "@/data/use-clinic";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { FdiDentalChart } from "@/components/shared/fdi-dental-chart";
import { ScheduleCheckupDialog } from "@/components/shared/schedule-checkup-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AppCombobox, type ComboboxOption } from "@/components/ui/combobox";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { DoctorTreatmentPlanEditor } from "./doctor-treatment-plan-editor";
import { DoctorCareSection } from "./doctor-care-section";

const TOOTH_STATUS_ORDER: readonly ToothStatus[] = [
  "healthy",
  "urgent",
  "restorative",
  "elective",
  "treated",
] as const;

const PHASE_ORDER_VALUES = ["none", "1", "2", "3"] as const;

const toothStatusBadgeVariants: Record<
  ToothStatus,
  "destructive" | "secondary" | "outline" | "success" | "default"
> = {
  urgent: "destructive",
  restorative: "secondary",
  elective: "default",
  treated: "success",
  healthy: "outline",
};

const BENIGN_ALERT_PATTERN =
  /^(?:none|none reported|none currently|no known allerg(?:y|ies)|.*:\s*no (?:known )?allerg(?:y|ies)|n\/a)$/i;

function filterClinicalItems(items: readonly string[]): string[] {
  return items
    .map((item) => item.trim())
    .filter((item) => Boolean(item) && !BENIGN_ALERT_PATTERN.test(item));
}

export type DoctorPatientChartData = {
  patient: {
    id?: string;
    email: string;
    name: string;
    phone: string;
    hasAccount: boolean;
  };
  intakeForm: PatientIntakeForm | null;
  treatmentPlan: TreatmentPlan | null;
  appointments: Appointment[];
  careSummaries: VisitCareSummary[];
};

function createHealthyToothRecord(
  toothNumber: number,
  defaultCondition: string,
  defaultTreatment: string
): ToothRecord {
  return {
    toothNumber,
    label: fdiToothLabels[toothNumber] ?? `Tooth #${toothNumber}`,
    status: "healthy",
    condition: defaultCondition,
    proposedTreatment: defaultTreatment,
  };
}

function buildToothDraftMap(
  plan: TreatmentPlan | null,
  defaultCondition: string,
  defaultTreatment: string
): Record<number, ToothRecord> {
  const map: Record<number, ToothRecord> = {};
  for (const num of fdiToothNumbers) {
    map[num] = createHealthyToothRecord(num, defaultCondition, defaultTreatment);
  }
  if (plan?.teeth) {
    for (const tooth of plan.teeth) {
      map[tooth.toothNumber] = {
        ...tooth,
        label: tooth.label || fdiToothLabels[tooth.toothNumber] || `Tooth #${tooth.toothNumber}`,
      };
    }
  }
  return map;
}

export function DoctorPatientChartFallback() {
  const { t } = useI18n();
  return (
    <div aria-busy="true" aria-label={t.doctor.chart.loading} className="max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
        <div className="space-y-2.5">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <Skeleton className="h-11 w-40 rounded-lg" />
      </div>
      <Skeleton className="h-32 w-full rounded-2xl border border-border" />
      <Skeleton className="h-44 w-full rounded-2xl border border-border" />
      <Skeleton className="h-[26rem] w-full rounded-2xl border border-border" />
    </div>
  );
}

type FetchChartResult =
  | { kind: "ok"; data: DoctorPatientChartData }
  | { kind: "error"; error: "forbidden" | "not_found" | "generic" };

async function fetchDoctorPatientChart(
  patientEmail: string
): Promise<FetchChartResult> {
  try {
    const res = await fetch(
      `/api/doctor/patients/${encodeURIComponent(patientEmail)}`,
      {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      }
    );

    if (res.status === 403) {
      return { kind: "error", error: "forbidden" };
    }
    if (res.status === 404 || res.status === 400) {
      return { kind: "error", error: "not_found" };
    }
    if (!res.ok) {
      return { kind: "error", error: "generic" };
    }

    const data = (await res.json()) as DoctorPatientChartData;
    return { kind: "ok", data };
  } catch {
    return { kind: "error", error: "generic" };
  }
}

export function DoctorPatientChart({ patientEmail }: { patientEmail: string }) {
  const { locale, t } = useI18n();
  const clinic = useClinic();
  const { services, hydrateClinicData } = clinic;

  const [chart, setChart] = useState<DoctorPatientChartData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<"forbidden" | "not_found" | "generic" | null>(null);

  const [selectedToothNumber, setSelectedToothNumber] = useState<number>(36);
  const [toothDrafts, setToothDrafts] = useState<Record<number, ToothRecord>>(() =>
    buildToothDraftMap(
      null,
      t.patient.treatment.healthyConditionDefault,
      t.patient.treatment.healthyTreatmentDefault
    )
  );
  const [dirtyToothNumbers, setDirtyToothNumbers] = useState<number[]>([]);
  const [isSavingTeeth, setIsSavingTeeth] = useState(false);
  const [teethError, setTeethError] = useState<string | null>(null);
  const [teethSavedNotice, setTeethSavedNotice] = useState<string | null>(null);
  const [checkupDialogOpen, setCheckupDialogOpen] = useState(false);
  const [checkupSuccess, setCheckupSuccess] = useState("");

  const applyChartResult = useCallback(
    (result: FetchChartResult, opts?: { keepExisting?: boolean }) => {
      if (result.kind === "error") {
        setLoadError(result.error);
        if (result.error === "forbidden" || result.error === "not_found") {
          setChart(null);
        }
        setIsLoading(false);
        return;
      }

      const data = result.data;
      setLoadError(null);
      setChart(data);
      setToothDrafts(
        buildToothDraftMap(
          data.treatmentPlan,
          t.patient.treatment.healthyConditionDefault,
          t.patient.treatment.healthyTreatmentDefault
        )
      );
      setDirtyToothNumbers([]);
      setSelectedToothNumber((prev) => {
        if (prev && fdiToothNumbers.includes(prev)) {
          if (!opts?.keepExisting && data.treatmentPlan?.teeth?.length) {
            const priorityTooth = data.treatmentPlan.teeth.find(
              (item) => item.status !== "healthy"
            );
            return priorityTooth ? priorityTooth.toothNumber : prev;
          }
          return prev;
        }
        return 36;
      });
      setIsLoading(false);
    },
    [
      t.patient.treatment.healthyConditionDefault,
      t.patient.treatment.healthyTreatmentDefault,
    ]
  );

  useEffect(() => {
    let active = true;
    void hydrateClinicData();
    void fetchDoctorPatientChart(patientEmail).then((result) => {
      if (!active) return;
      applyChartResult(result);
    });
    return () => {
      active = false;
    };
  }, [patientEmail, hydrateClinicData, applyChartResult]);

  const handleRetryLoad = useCallback(() => {
    setIsLoading(true);
    setLoadError(null);
    void fetchDoctorPatientChart(patientEmail).then((result) => {
      applyChartResult(result);
    });
  }, [patientEmail, applyChartResult]);

  const refreshChart = useCallback(async () => {
    const result = await fetchDoctorPatientChart(patientEmail);
    applyChartResult(result, { keepExisting: true });
  }, [patientEmail, applyChartResult]);

  const toothStatusLabels = useMemo<Record<ToothStatus, string>>(
    () => ({
      healthy: t.patient.treatment.statusHealthy,
      urgent: t.patient.treatment.statusUrgent,
      restorative: t.patient.treatment.statusRestorative,
      elective: t.patient.treatment.statusElective,
      treated: t.patient.treatment.statusTreated,
    }),
    [t]
  );

  const toothStatusOptions = useMemo<ComboboxOption[]>(
    () =>
      TOOTH_STATUS_ORDER.map((status) => ({
        value: status,
        label: toothStatusLabels[status],
      })),
    [toothStatusLabels]
  );

  const phaseOrderOptions = useMemo<ComboboxOption[]>(() => {
    const labels: Record<(typeof PHASE_ORDER_VALUES)[number], string> = {
      none: t.doctor.chart.phaseNone,
      "1": t.doctor.chart.phaseOption1,
      "2": t.doctor.chart.phaseOption2,
      "3": t.doctor.chart.phaseOption3,
    };
    return PHASE_ORDER_VALUES.map((val) => ({
      value: val,
      label: labels[val],
    }));
  }, [t]);

  const chartTeethList = useMemo<ToothRecord[]>(
    () => fdiToothNumbers.map((num) => toothDrafts[num]),
    [toothDrafts]
  );

  const activeTooth =
    toothDrafts[selectedToothNumber] ??
    createHealthyToothRecord(
      selectedToothNumber,
      t.patient.treatment.healthyConditionDefault,
      t.patient.treatment.healthyTreatmentDefault
    );

  const updateSelectedTooth = (patch: Partial<ToothRecord>) => {
    setTeethError(null);
    setTeethSavedNotice(null);
    setToothDrafts((prev) => ({
      ...prev,
      [selectedToothNumber]: {
        ...prev[selectedToothNumber],
        ...patch,
      },
    }));
    setDirtyToothNumbers((prev) =>
      prev.includes(selectedToothNumber) ? prev : [...prev, selectedToothNumber]
    );
  };

  const handleResetToothToHealthy = () => {
    updateSelectedTooth({
      status: "healthy",
      condition: t.patient.treatment.healthyConditionDefault,
      proposedTreatment: t.patient.treatment.healthyTreatmentDefault,
      phaseOrder: undefined,
      xrayNote: "",
    });
  };

  const handleSaveTeeth = async () => {
    if (!chart?.patient.hasAccount) return;
    setTeethError(null);
    setTeethSavedNotice(null);

    const targetNumbers =
      dirtyToothNumbers.length > 0 ? dirtyToothNumbers : [selectedToothNumber];

    const payloadTeeth = [];
    for (const num of targetNumbers) {
      const record = toothDrafts[num];
      const condition = record?.condition?.trim() ?? "";
      const proposedTreatment = record?.proposedTreatment?.trim() ?? "";
      if (!condition || !proposedTreatment) {
        setSelectedToothNumber(num);
        setTeethError(
          interpolate(t.doctor.chart.toothFieldsRequiredError, { number: num })
        );
        return;
      }
      payloadTeeth.push({
        toothNumber: num,
        status: record.status,
        label: record.label || fdiToothLabels[num] || `Tooth #${num}`,
        condition,
        proposedTreatment,
        phaseOrder: record.phaseOrder ?? null,
        xrayNote: record.xrayNote?.trim() || null,
      });
    }

    setIsSavingTeeth(true);
    try {
      const res = await fetch(
        `/api/doctor/patients/${encodeURIComponent(patientEmail)}/teeth`,
        {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payloadTeeth),
        }
      );

      const body = (await res.json().catch(() => ({}))) as {
        treatmentPlan?: TreatmentPlan;
        error?: string;
      };

      if (!res.ok || !body.treatmentPlan) {
        if (body.error && body.error in t.errors) {
          setTeethError(t.errors[body.error as keyof typeof t.errors]);
        } else {
          setTeethError(t.doctor.chart.saveTeethFailed);
        }
        return;
      }

      const updatedPlan = body.treatmentPlan;
      setChart((prev) => (prev ? { ...prev, treatmentPlan: updatedPlan } : prev));
      setToothDrafts(
        buildToothDraftMap(
          updatedPlan,
          t.patient.treatment.healthyConditionDefault,
          t.patient.treatment.healthyTreatmentDefault
        )
      );
      setDirtyToothNumbers([]);
      setTeethSavedNotice(t.doctor.chart.teethSavedNotice);
    } catch {
      setTeethError(t.doctor.chart.saveTeethFailed);
    } finally {
      setIsSavingTeeth(false);
    }
  };

  const handlePlanSaved = useCallback((updatedPlan: TreatmentPlan) => {
    setChart((prev) => (prev ? { ...prev, treatmentPlan: updatedPlan } : prev));
  }, []);

  if (isLoading && !chart) {
    return <DoctorPatientChartFallback />;
  }

  if (loadError || !chart) {
    const errorDescription =
      loadError === "forbidden"
        ? t.doctor.chart.forbiddenError
        : loadError === "not_found"
        ? t.doctor.chart.notFoundError
        : t.doctor.chart.genericLoadError;

    return (
      <div className="max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {t.doctor.chart.title}
          </h1>
          <Link
            href="/doctor/schedule"
            className={buttonVariants({ variant: "outline", className: "min-h-11 gap-2" })}
          >
            <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
            <span>{t.doctor.chart.backToSchedule}</span>
          </Link>
        </div>

        <AlertErrorWithEverything
          title={t.doctor.chart.loadErrorTitle}
          description={errorDescription}
          retryLabel={t.doctor.chart.retry}
          onRetry={handleRetryLoad}
        />
      </div>
    );
  }

  const intake = chart.intakeForm;
  const activeAllergies = intake ? filterClinicalItems(intake.allergies) : [];
  const activeConditions = intake ? filterClinicalItems(intake.conditions) : [];
  const rawMedications = intake?.medications?.trim() ?? "";
  const activeMedications =
    rawMedications && !BENIGN_ALERT_PATTERN.test(rawMedications) ? rawMedications : "";
  const hasHighRiskAlert =
    activeAllergies.length > 0 || activeConditions.length > 0 || Boolean(activeMedications);

  const conditionLabelsMap = t.patient.intake.conditionLabels as Record<string, string>;
  const allergyLabelsMap = t.patient.intake.allergyLabels as Record<string, string>;
  const localizeCondition = (val: string) => conditionLabelsMap[val] ?? val;
  const localizeAllergy = (val: string) => allergyLabelsMap[val] ?? val;

  return (
    <div className="max-w-7xl space-y-8">
      {/* Top Page Title & Back Link */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {t.doctor.chart.title}
          </h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            {t.doctor.chart.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="accent"
            onClick={() => setCheckupDialogOpen(true)}
            className="min-h-11 gap-2 rounded-xl px-4 font-semibold"
          >
            <CalendarPlus aria-hidden="true" className="size-4" />
            <span>{t.checkups.cta}</span>
          </Button>
          <Link
            href="/doctor/schedule"
            className={buttonVariants({ variant: "outline", className: "min-h-11 gap-2 shrink-0" })}
          >
            <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
            <span>{t.doctor.chart.backToSchedule}</span>
          </Link>
        </div>
      </div>

      {checkupSuccess && (
        <Alert className="border-primary/30 bg-brand-subtle text-foreground">
          <CheckCircle2 aria-hidden="true" className="size-4 text-brand-primary" />
          <AlertTitle className="text-sm font-semibold">{checkupSuccess}</AlertTitle>
        </Alert>
      )}

      {/* Patient Identity Header Card */}
      <Card className="border-border bg-card shadow-xs">
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {t.doctor.chart.patientHeaderTitle}
              </span>
              <CardTitle className="text-xl sm:text-2xl [overflow-wrap:anywhere]">
                {chart.patient.name}
              </CardTitle>
            </div>

            {chart.patient.hasAccount ? (
              <Badge variant="success" className="gap-1.5 py-1 px-3 text-xs font-semibold">
                <UserCheck aria-hidden="true" className="size-3.5" />
                {t.doctor.chart.accountRegisteredBadge}
              </Badge>
            ) : (
              <Badge variant="secondary" className="gap-1.5 py-1 px-3 text-xs font-semibold">
                <UserX aria-hidden="true" className="size-3.5" />
                {t.doctor.chart.guestPatientBadge}
              </Badge>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="flex items-start gap-2.5 rounded-xl bg-muted/40 p-3 min-w-0">
              <Mail aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-primary" />
              <div className="min-w-0">
                <span className="block text-xs text-muted-foreground">
                  {t.doctor.chart.emailLabel}
                </span>
                <span className="block text-sm font-medium text-foreground [overflow-wrap:anywhere]">
                  {chart.patient.email}
                </span>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl bg-muted/40 p-3 min-w-0">
              <Phone aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-primary" />
              <div className="min-w-0">
                <span className="block text-xs text-muted-foreground">
                  {t.doctor.chart.phoneLabel}
                </span>
                <span dir="ltr" className="block text-sm font-medium text-foreground tabular-nums">
                  {chart.patient.phone || "—"}
                </span>
              </div>
            </div>

            {intake?.emergencyContact && (
              <div className="flex items-start gap-2.5 rounded-xl bg-muted/40 p-3 min-w-0">
                <ShieldAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-primary" />
                <div className="min-w-0">
                  <span className="block text-xs text-muted-foreground">
                    {t.doctor.chart.emergencyContactLabel}
                  </span>
                  <span className="block text-sm font-medium text-foreground [overflow-wrap:anywhere]">
                    {intake.emergencyContact}
                  </span>
                </div>
              </div>
            )}
          </div>

          {!chart.patient.hasAccount && (
            <Alert className="border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200">
              <AlertTriangle aria-hidden="true" className="size-4 text-amber-600 dark:text-amber-400" />
              <AlertTitle className="text-sm font-semibold">
                {t.doctor.chart.guestPatientBadge}
              </AlertTitle>
              <AlertDescription className="text-xs sm:text-sm text-amber-800/90 dark:text-amber-200/90">
                {t.doctor.chart.guestReadOnlyNotice}
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* Medical Alerts & Intake Summary */}
      <Card className="border-border bg-card shadow-xs">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-lg sm:text-xl">
              {t.doctor.chart.intakeAlertsTitle}
            </CardTitle>
            {intake && (
              <Badge
                variant={intake.consentSigned ? "success" : "secondary"}
                className="gap-1.5 text-xs"
              >
                <ShieldCheck aria-hidden="true" className="size-3.5" />
                {intake.consentSigned
                  ? t.doctor.chart.consentSignedBadge
                  : t.doctor.chart.consentPendingBadge}
              </Badge>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {!intake ? (
            <p className="rounded-xl bg-muted/40 p-4 text-sm text-muted-foreground">
              {t.doctor.chart.noIntakeOnFile}
            </p>
          ) : (
            <>
              {hasHighRiskAlert ? (
                <Alert
                  variant="destructive"
                  className="border-destructive/50 bg-destructive/10 text-destructive"
                >
                  <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
                  <div>
                    <AlertTitle className="text-sm font-bold text-destructive">
                      {t.doctor.chart.highRiskAlertTitle}
                    </AlertTitle>
                    <AlertDescription className="mt-1.5 space-y-1 text-xs sm:text-sm text-destructive/90">
                      {activeAllergies.length > 0 && (
                        <p>
                          <strong>{t.doctor.chart.allergiesLabel}:</strong>{" "}
                          {activeAllergies.map(localizeAllergy).join(locale === "ar" ? "، " : ", ")}
                        </p>
                      )}
                      {activeConditions.length > 0 && (
                        <p>
                          <strong>{t.doctor.chart.conditionsLabel}:</strong>{" "}
                          {activeConditions.map(localizeCondition).join(locale === "ar" ? "، " : ", ")}
                        </p>
                      )}
                      {activeMedications && (
                        <p>
                          <strong>{t.doctor.chart.medicationsLabel}:</strong> {activeMedications}
                        </p>
                      )}
                    </AlertDescription>
                  </div>
                </Alert>
              ) : (
                <Alert className="border-brand-border bg-brand-subtle/40 text-foreground">
                  <CheckCircle2 aria-hidden="true" className="size-4 text-brand-primary" />
                  <AlertTitle className="text-sm font-medium">
                    {t.doctor.chart.noAlertsReported}
                  </AlertTitle>
                </Alert>
              )}

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-border/70 bg-background/60 p-3.5 space-y-1">
                  <span className="text-xs font-semibold text-muted-foreground block">
                    {t.doctor.chart.allergiesLabel}
                  </span>
                  <p className="text-sm text-foreground [overflow-wrap:anywhere]">
                    {activeAllergies.length > 0
                      ? activeAllergies.map(localizeAllergy).join(locale === "ar" ? "، " : ", ")
                      : t.doctor.chart.noneReported}
                  </p>
                </div>

                <div className="rounded-xl border border-border/70 bg-background/60 p-3.5 space-y-1">
                  <span className="text-xs font-semibold text-muted-foreground block">
                    {t.doctor.chart.conditionsLabel}
                  </span>
                  <p className="text-sm text-foreground [overflow-wrap:anywhere]">
                    {activeConditions.length > 0
                      ? activeConditions.map(localizeCondition).join(locale === "ar" ? "، " : ", ")
                      : t.doctor.chart.noneReported}
                  </p>
                </div>

                <div className="rounded-xl border border-border/70 bg-background/60 p-3.5 space-y-1">
                  <span className="text-xs font-semibold text-muted-foreground block">
                    {t.doctor.chart.medicationsLabel}
                  </span>
                  <p className="text-sm text-foreground [overflow-wrap:anywhere]">
                    {activeMedications || t.doctor.chart.noneReported}
                  </p>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* FDI 32-Tooth Chart + Selected Tooth Editor */}
      <Card className="border-border bg-card shadow-xs">
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle className="text-lg sm:text-xl">
                {t.doctor.chart.toothChartTitle}
              </CardTitle>
              <CardDescription className="text-xs sm:text-sm">
                {t.doctor.chart.toothChartSubtitle}
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {dirtyToothNumbers.length > 0 && (
                <Badge variant="accent" className="text-xs font-semibold">
                  {interpolate(t.doctor.chart.unsavedTeethCount, {
                    count: dirtyToothNumbers.length,
                  })}
                </Badge>
              )}
              <Badge variant="outline" className="text-xs">
                {t.patient.treatment.fdiStandardBadge}
              </Badge>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          <FdiDentalChart
            teeth={chartTeethList}
            selectedToothNumber={selectedToothNumber}
            onSelectTooth={(num) => {
              setSelectedToothNumber(num);
              setTeethError(null);
            }}
            statusLabels={toothStatusLabels}
            upperArchLabel={t.patient.treatment.upperJaw}
            lowerArchLabel={t.patient.treatment.lowerJaw}
            upperRightLabel={t.patient.treatment.upperRightQ1}
            upperLeftLabel={t.patient.treatment.upperLeftQ2}
            lowerRightLabel={t.patient.treatment.lowerRightQ4}
            lowerLeftLabel={t.patient.treatment.lowerLeftQ3}
            legendTitle={t.patient.treatment.legendLabel}
            defaultCondition={t.patient.treatment.healthyConditionDefault}
            formatToothTitle={(num, label) =>
              label
                ? `${interpolate(t.doctor.chart.toothNumber, { number: num })} — ${label}`
                : interpolate(t.doctor.chart.toothNumber, { number: num })
            }
          />

          {/* Interactive Selected Tooth Record Editor */}
          <div className="space-y-4 rounded-2xl border border-border bg-brand-subtle/25 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-3">
              <div className="space-y-1">
                <span className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {t.doctor.chart.toothEditorTitle}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base sm:text-lg font-bold text-foreground">
                    {interpolate(t.doctor.chart.toothNumber, {
                      number: selectedToothNumber,
                    })}
                    {activeTooth.label ? ` — ${activeTooth.label}` : ""}
                  </h3>
                  <Badge variant={toothStatusBadgeVariants[activeTooth.status]}>
                    {toothStatusLabels[activeTooth.status]}
                  </Badge>
                  {activeTooth.phaseOrder && (
                    <Badge variant="outline" className="text-xs">
                      {interpolate(t.doctor.chart.phaseBadgeShort, {
                        order: activeTooth.phaseOrder,
                      })}
                    </Badge>
                  )}
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!chart.patient.hasAccount || isSavingTeeth}
                onClick={handleResetToothToHealthy}
                className="min-h-11 gap-1.5 text-xs"
              >
                <RotateCcw aria-hidden="true" className="size-3.5" />
                <span>{t.doctor.chart.resetToothDefaults}</span>
              </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <AppCombobox
                label={t.doctor.chart.toothStatus}
                options={toothStatusOptions}
                value={activeTooth.status}
                readOnly
                disabled={!chart.patient.hasAccount || isSavingTeeth}
                onValueChange={(next) => {
                  if (
                    next === "healthy" ||
                    next === "urgent" ||
                    next === "restorative" ||
                    next === "elective" ||
                    next === "treated"
                  ) {
                    updateSelectedTooth({ status: next });
                  }
                }}
              />

              <AppCombobox
                label={t.doctor.chart.phaseAssignmentLabel}
                options={phaseOrderOptions}
                value={activeTooth.phaseOrder ? String(activeTooth.phaseOrder) : "none"}
                readOnly
                disabled={!chart.patient.hasAccount || isSavingTeeth}
                onValueChange={(next) => {
                  if (!next || next === "none") {
                    updateSelectedTooth({ phaseOrder: undefined });
                  } else {
                    const parsed = Number.parseInt(next, 10);
                    if (parsed === 1 || parsed === 2 || parsed === 3) {
                      updateSelectedTooth({ phaseOrder: parsed });
                    }
                  }
                }}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="tooth-condition" className="text-sm font-medium">
                  {t.doctor.chart.condition}
                </Label>
                <Textarea
                  id="tooth-condition"
                  rows={2}
                  maxLength={500}
                  disabled={!chart.patient.hasAccount || isSavingTeeth}
                  value={activeTooth.condition}
                  placeholder={t.doctor.chart.conditionPlaceholder}
                  onChange={(e) => updateSelectedTooth({ condition: e.target.value })}
                  className="bg-background"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tooth-proposed-treatment" className="text-sm font-medium">
                  {t.doctor.chart.proposedTreatment}
                </Label>
                <Textarea
                  id="tooth-proposed-treatment"
                  rows={2}
                  maxLength={500}
                  disabled={!chart.patient.hasAccount || isSavingTeeth}
                  value={activeTooth.proposedTreatment}
                  placeholder={t.doctor.chart.proposedTreatmentPlaceholder}
                  onChange={(e) =>
                    updateSelectedTooth({ proposedTreatment: e.target.value })
                  }
                  className="bg-background"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tooth-xray-note" className="text-sm font-medium">
                {t.doctor.chart.xrayNote}
              </Label>
              <Textarea
                id="tooth-xray-note"
                rows={2}
                maxLength={1000}
                disabled={!chart.patient.hasAccount || isSavingTeeth}
                value={activeTooth.xrayNote ?? ""}
                placeholder={t.doctor.chart.xrayNotePlaceholder}
                onChange={(e) => updateSelectedTooth({ xrayNote: e.target.value })}
                className="bg-background"
              />
            </div>

            {teethError && (
              <Alert variant="destructive">
                <CircleX aria-hidden="true" className="size-4" />
                <AlertTitle>{t.doctor.chart.loadErrorTitle}</AlertTitle>
                <AlertDescription className="text-xs sm:text-sm">
                  {teethError}
                </AlertDescription>
              </Alert>
            )}

            {teethSavedNotice && (
              <Alert className="border-brand-border bg-brand-subtle text-foreground">
                <CheckCircle2 aria-hidden="true" className="size-4 text-brand-primary" />
                <AlertTitle className="text-sm font-semibold">
                  {teethSavedNotice}
                </AlertTitle>
              </Alert>
            )}
          </div>
        </CardContent>

        <CardFooter className="justify-end border-t border-border/60 pt-4">
          <Button
            type="button"
            variant="accent"
            disabled={!chart.patient.hasAccount || isSavingTeeth}
            onClick={() => void handleSaveTeeth()}
            className="min-h-11 font-semibold"
          >
            {isSavingTeeth ? t.doctor.chart.saving : t.doctor.chart.saveTeeth}
          </Button>
        </CardFooter>
      </Card>

      {/* Treatment Plan Editor */}
      <DoctorTreatmentPlanEditor
        patientEmail={patientEmail}
        treatmentPlan={chart.treatmentPlan}
        services={services}
        hasAccount={chart.patient.hasAccount}
        onSaved={handlePlanSaved}
      />

      {/* Visit Care Summaries & Prescriptions (Owned by D3) */}
      <DoctorCareSection
        patientEmail={patientEmail}
        appointments={chart.appointments}
        careSummaries={chart.careSummaries}
        services={services}
        onSaved={refreshChart}
      />

      <ScheduleCheckupDialog
        open={checkupDialogOpen}
        onOpenChange={setCheckupDialogOpen}
        services={services}
        doctors={clinic.doctors}
        fixedDoctorId={chart.appointments[0]?.doctorId}
        defaultPatient={{
          name: chart.patient.name,
          email: chart.patient.email,
          phone: chart.patient.phone,
        }}
        apiEndpoint="/api/doctor/checkups"
        onScheduled={(created) => {
          setCheckupSuccess(
            interpolate(t.checkups.successNotice, {
              patient: created.patientName,
              date: created.date,
              time: created.time,
            })
          );
          void refreshChart();
        }}
      />
    </div>
  );
}
