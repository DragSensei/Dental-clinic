"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarPlus,
  CheckCircle2,
  CircleX,
  Mail,
  Phone,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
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
import { errorKeyFrom } from "@/i18n/errors";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { getAllowedTransitions } from "@/lib/appointment-transitions";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { useHydrationSafeNow } from "@/components/shared/clinic-big-calendar";
import { DASHBOARD_EASE, DashboardMotionRoot } from "@/components/shared/dashboard-motion";
import { FdiDentalChart } from "@/components/shared/fdi-dental-chart";
import { PatientFilesManager } from "@/components/shared/patient-files-manager";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { DoctorTreatmentPlanEditor } from "./doctor-treatment-plan-editor";
import { DoctorCareSection } from "./doctor-care-section";
import {
  AppointmentStatusBadge,
  clearDoctorOverviewCache,
  getCairoIsoDate,
  transitionDoctorAppointmentStatus,
} from "./doctor-working-hours";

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
    patientId?: string;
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
    <div aria-busy="true" aria-label={t.doctor.chart.loading} className="w-full space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
        <div className="space-y-2.5">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <Skeleton className="h-11 w-40 rounded-lg" />
      </div>
      <Skeleton className="h-44 w-full rounded-2xl border border-border" />
      <Skeleton className="h-[26rem] w-full rounded-2xl border border-border" />
    </div>
  );
}

type FetchChartResult =
  | { kind: "ok"; data: DoctorPatientChartData }
  | { kind: "error"; error: "forbidden" | "not_found" | "missing" | "generic" };

const PATIENT_CHART_TTL_MS = 15_000;
const cachedPatientCharts = new Map<
  string,
  { data: DoctorPatientChartData; fetchedAt: number }
>();
const pendingPatientCharts = new Map<string, Promise<FetchChartResult>>();

export function getCachedDoctorPatientChart(
  patientId: string
): DoctorPatientChartData | null {
  const key = patientId.trim();
  if (!key) return null;
  return cachedPatientCharts.get(key)?.data ?? null;
}

export function clearDoctorPatientChartCache(patientId?: string): void {
  if (patientId) {
    const key = patientId.trim();
    cachedPatientCharts.delete(key);
    pendingPatientCharts.delete(key);
    return;
  }
  cachedPatientCharts.clear();
  pendingPatientCharts.clear();
}

async function fetchDoctorPatientChart(
  patientId: string,
  options?: { force?: boolean }
): Promise<FetchChartResult> {
  const key = patientId.trim();
  if (!key) {
    return { kind: "error", error: "missing" };
  }
  const cached = cachedPatientCharts.get(key);
  if (!options?.force && cached && Date.now() - cached.fetchedAt < PATIENT_CHART_TTL_MS) {
    return { kind: "ok", data: cached.data };
  }
  if (!options?.force) {
    const inflight = pendingPatientCharts.get(key);
    if (inflight) return inflight;
  }

  const request = (async (): Promise<FetchChartResult> => {
    try {
      const res = await fetch(
        `/api/doctor/patients?patientId=${encodeURIComponent(key)}`,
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
      cachedPatientCharts.set(key, { data, fetchedAt: Date.now() });
      return { kind: "ok", data };
    } catch {
      return { kind: "error", error: "generic" };
    }
  })().finally(() => {
    if (pendingPatientCharts.get(key) === request) {
      pendingPatientCharts.delete(key);
    }
  });

  pendingPatientCharts.set(key, request);
  return request;
}

type ChartTab = "chart" | "plan" | "care" | "files";

function resolveInitialChartTab(rawTab?: string): ChartTab {
  if (rawTab === "plan" || rawTab === "care" || rawTab === "files") {
    return rawTab;
  }
  return "chart";
}

export function DoctorPatientChartFromSearchParams() {
  const searchParams = useSearchParams();
  const patientId = (searchParams.get("patientId") ?? "").trim();
  const initialTab = searchParams.get("tab")?.trim() || undefined;
  return <DoctorPatientChart patientId={patientId} initialTab={initialTab} />;
}

export function DoctorPatientChart({
  patientId,
  initialTab,
}: {
  patientId: string;
  initialTab?: string;
}) {
  const normalizedPatientId = patientId.trim();
  const { formatDate, formatTime, t } = useI18n();
  const clinic = useClinic();
  const { services, hydrateClinicData } = clinic;
  const { now } = useHydrationSafeNow();
  const todayIso = useMemo(() => getCairoIsoDate(now), [now]);

  const [chart, setChart] = useState<DoctorPatientChartData | null>(() =>
    getCachedDoctorPatientChart(normalizedPatientId)
  );
  const [isLoading, setIsLoading] = useState(() =>
    Boolean(normalizedPatientId && !getCachedDoctorPatientChart(normalizedPatientId))
  );
  const [loadError, setLoadError] = useState<
    "forbidden" | "not_found" | "missing" | "generic" | null
  >(() => (normalizedPatientId ? null : "missing"));

  const [selectedToothNumber, setSelectedToothNumber] = useState<number>(36);
  const [toothDrafts, setToothDrafts] = useState<Record<number, ToothRecord>>(() =>
    buildToothDraftMap(
      getCachedDoctorPatientChart(normalizedPatientId)?.treatmentPlan ?? null,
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
  const [isUpdatingVisit, setIsUpdatingVisit] = useState(false);
  const [visitNotice, setVisitNotice] = useState("");
  const [visitError, setVisitError] = useState("");
  const [filesCount, setFilesCount] = useState<number | null>(null);

  const applyChartResult = useCallback(
    (result: FetchChartResult, opts?: { keepExisting?: boolean }) => {
      if (result.kind === "error") {
        setLoadError(result.error);
        if (
          result.error === "forbidden" ||
          result.error === "not_found" ||
          result.error === "missing"
        ) {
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
    if (!normalizedPatientId) {
      return;
    }
    let active = true;
    void hydrateClinicData();
    void fetchDoctorPatientChart(normalizedPatientId).then((result) => {
      if (!active) return;
      applyChartResult(result);
    });
    return () => {
      active = false;
    };
  }, [normalizedPatientId, hydrateClinicData, applyChartResult]);

  const handleRetryLoad = useCallback(() => {
    if (!normalizedPatientId) return;
    setIsLoading(true);
    setLoadError(null);
    void fetchDoctorPatientChart(normalizedPatientId, { force: true }).then((result) => {
      applyChartResult(result);
    });
  }, [normalizedPatientId, applyChartResult]);

  const refreshChart = useCallback(async () => {
    if (!normalizedPatientId) return;
    const result = await fetchDoctorPatientChart(normalizedPatientId, { force: true });
    applyChartResult(result, { keepExisting: true });
  }, [normalizedPatientId, applyChartResult]);

  const actionableAppointment = useMemo(() => {
    const appts = chart?.appointments ?? [];
    if (appts.length === 0) return null;

    const inProgress = appts.find((a) => a.status === "in_progress");
    if (inProgress) return inProgress;

    const startable = appts.filter((a) =>
      getAllowedTransitions("doctor", a.status).includes("in_progress")
    );
    if (startable.length === 0) return null;

    return [...startable].sort((a, b) => {
      if (a.status === "checked_in" && b.status !== "checked_in") return -1;
      if (b.status === "checked_in" && a.status !== "checked_in") return 1;
      const aUpcoming = a.date >= todayIso;
      const bUpcoming = b.date >= todayIso;
      if (aUpcoming !== bUpcoming) return aUpcoming ? -1 : 1;
      return aUpcoming
        ? `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)
        : `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`);
    })[0];
  }, [chart?.appointments, todayIso]);

  const handleVisitTransition = async (
    appointmentId: string,
    nextStatus: "in_progress" | "completed"
  ) => {
    setVisitError("");
    setVisitNotice("");
    setIsUpdatingVisit(true);
    try {
      const updated = await transitionDoctorAppointmentStatus(appointmentId, nextStatus);
      clearDoctorOverviewCache();
      setChart((prev) => {
        if (!prev) return prev;
        const next: DoctorPatientChartData = {
          ...prev,
          appointments: prev.appointments.map((item) =>
            item.id === updated.id ? updated : item
          ),
        };
        if (normalizedPatientId) {
          cachedPatientCharts.set(normalizedPatientId, {
            data: next,
            fetchedAt: Date.now(),
          });
        }
        return next;
      });
      setVisitNotice(
        nextStatus === "in_progress"
          ? t.doctor.chart.visitStartedNotice
          : t.doctor.chart.visitCompletedNotice
      );
    } catch (err) {
      const key = errorKeyFrom(err, "invalid_transition");
      setVisitError(t.errors[key] || t.doctor.chart.visitStatusUpdateFailed);
    } finally {
      setIsUpdatingVisit(false);
    }
  };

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
    if (!chart?.patient.hasAccount || !normalizedPatientId) return;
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
        `/api/doctor/patients/teeth?patientId=${encodeURIComponent(normalizedPatientId)}`,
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
      setChart((prev) => {
        if (!prev) return prev;
        const next = { ...prev, treatmentPlan: updatedPlan };
        cachedPatientCharts.set(normalizedPatientId, {
          data: next,
          fetchedAt: Date.now(),
        });
        return next;
      });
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

  const handlePlanSaved = useCallback(
    (updatedPlan: TreatmentPlan) => {
      setChart((prev) => {
        if (!prev) return prev;
        const next = { ...prev, treatmentPlan: updatedPlan };
        if (normalizedPatientId) {
          cachedPatientCharts.set(normalizedPatientId, {
            data: next,
            fetchedAt: Date.now(),
          });
        }
        return next;
      });
    },
    [normalizedPatientId]
  );

  if (isLoading && !chart) {
    return <DoctorPatientChartFallback />;
  }

  if (loadError || !chart) {
    const errorDescription =
      loadError === "missing"
        ? t.doctor.chart.missingPatientError
        : loadError === "forbidden"
        ? t.doctor.chart.forbiddenError
        : loadError === "not_found"
        ? t.doctor.chart.notFoundError
        : t.doctor.chart.genericLoadError;

    return (
      <DashboardMotionRoot>
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: DASHBOARD_EASE }}
          className="w-full space-y-6"
        >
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
            retryLabel={loadError === "missing" ? undefined : t.doctor.chart.retry}
            onRetry={loadError === "missing" ? undefined : handleRetryLoad}
          />
        </motion.div>
      </DashboardMotionRoot>
    );
  }

  const intake = chart.intakeForm;
  const activeAllergies = intake ? filterClinicalItems(intake.allergies) : [];
  const activeConditions = intake ? filterClinicalItems(intake.conditions) : [];
  const rawMedications = intake?.medications?.trim() ?? "";
  const activeMedications =
    rawMedications && !BENIGN_ALERT_PATTERN.test(rawMedications) ? rawMedications : "";

  const conditionLabelsMap = t.patient.intake.conditionLabels as Record<string, string>;
  const allergyLabelsMap = t.patient.intake.allergyLabels as Record<string, string>;
  const localizeCondition = (val: string) => conditionLabelsMap[val] ?? val;
  const localizeAllergy = (val: string) => allergyLabelsMap[val] ?? val;

  const canStartActionable =
    actionableAppointment !== null &&
    getAllowedTransitions("doctor", actionableAppointment.status).includes("in_progress");
  const isVisitInProgress = actionableAppointment?.status === "in_progress";

  return (
    <DashboardMotionRoot>
      <div className="w-full space-y-8">
        {/* Top Page Title, Visit Start/Complete Action & Back Link */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: DASHBOARD_EASE }}
          className="flex flex-wrap items-start justify-between gap-4"
        >
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {t.doctor.chart.title}
            </h1>
            <p className="text-sm text-muted-foreground sm:text-base">
              {t.doctor.chart.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canStartActionable && actionableAppointment && (
              <Button
                type="button"
                variant="accent"
                disabled={isUpdatingVisit}
                onClick={() => void handleVisitTransition(actionableAppointment.id, "in_progress")}
                className="min-h-11 gap-2 rounded-xl px-4 font-semibold"
              >
                <Play aria-hidden="true" className="size-4" />
                <span>
                  {isUpdatingVisit
                    ? t.doctor.schedule.updatingStatus
                    : t.doctor.schedule.startVisit}
                </span>
              </Button>
            )}

            {isVisitInProgress && actionableAppointment && (
              <Button
                type="button"
                variant="default"
                disabled={isUpdatingVisit}
                onClick={() => void handleVisitTransition(actionableAppointment.id, "completed")}
                className="min-h-11 gap-2 rounded-xl px-4 font-semibold"
              >
                <CheckCircle2 aria-hidden="true" className="size-4" />
                <span>
                  {isUpdatingVisit
                    ? t.doctor.schedule.updatingStatus
                    : t.doctor.schedule.completeVisit}
                </span>
              </Button>
            )}

            <Button
              type="button"
              variant={canStartActionable || isVisitInProgress ? "outline" : "accent"}
              onClick={() => setCheckupDialogOpen(true)}
              className="min-h-11 gap-2 rounded-xl px-4 font-semibold"
            >
              <CalendarPlus aria-hidden="true" className="size-4" />
              <span>{t.checkups.cta}</span>
            </Button>

            <Link
              href="/doctor/schedule"
              prefetch
              className={buttonVariants({ variant: "outline", className: "min-h-11 gap-2 shrink-0" })}
            >
              <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
              <span>{t.doctor.chart.backToSchedule}</span>
            </Link>
          </div>
        </motion.div>

        {visitError && (
          <AlertErrorWithEverything
            description={visitError}
            onDismiss={() => setVisitError("")}
            dismissLabel={t.doctor.chart.dismiss}
          />
        )}

        {visitNotice && (
          <Alert className="border-primary/30 bg-brand-subtle text-foreground">
            <CheckCircle2 aria-hidden="true" className="size-4 text-brand-primary" />
            <AlertTitle className="text-sm font-semibold">{visitNotice}</AlertTitle>
          </Alert>
        )}

        {checkupSuccess && (
          <Alert className="border-primary/30 bg-brand-subtle text-foreground">
            <CheckCircle2 aria-hidden="true" className="size-4 text-brand-primary" />
            <AlertTitle className="text-sm font-semibold">{checkupSuccess}</AlertTitle>
          </Alert>
        )}

        {/* Combined Patient Identity + Medical History & Allergies Card (Persistent Across All Categories) */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.26, delay: 0.04, ease: DASHBOARD_EASE }}
        >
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
                  {actionableAppointment && (
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-muted-foreground">
                      <AppointmentStatusBadge status={actionableAppointment.status} />
                      <span className="tabular-nums">
                        {formatDate(actionableAppointment.date, {
                          weekday: "short",
                          month: "short",
                          day: "numeric",
                        })}{" "}
                        · {formatTime(actionableAppointment.time)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {intake && (
                    <Badge
                      variant={intake.consentSigned ? "success" : "secondary"}
                      className="gap-1.5 py-1 px-3 text-xs font-semibold"
                    >
                      <ShieldCheck aria-hidden="true" className="size-3.5" />
                      {intake.consentSigned
                        ? t.doctor.chart.consentSignedBadge
                        : t.doctor.chart.consentPendingBadge}
                    </Badge>
                  )}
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
              </div>
            </CardHeader>

            <CardContent className="space-y-5">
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

              {/* Combined Medical History, Allergies & Medications Summary */}
              <div className="space-y-3 border-t border-border/70 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Stethoscope aria-hidden="true" className="size-4 text-brand-primary" />
                    <span>{t.doctor.chart.intakeAlertsTitle}</span>
                  </div>
                  {intake &&
                    activeAllergies.length === 0 &&
                    activeConditions.length === 0 &&
                    !activeMedications && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                        <CheckCircle2 aria-hidden="true" className="size-3.5 text-brand-primary" />
                        {t.doctor.chart.noAlertsReported}
                      </span>
                    )}
                </div>

                {!intake ? (
                  <p className="rounded-xl bg-muted/40 p-3.5 text-sm text-muted-foreground">
                    {t.doctor.chart.noIntakeOnFile}
                  </p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1.5 rounded-xl border border-border/70 bg-background/60 p-3.5">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                        {activeAllergies.length > 0 && (
                          <AlertTriangle
                            aria-hidden="true"
                            className="size-3.5 text-brand-primary"
                          />
                        )}
                        {t.doctor.chart.allergiesLabel}
                      </span>
                      {activeAllergies.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {activeAllergies.map((allergy) => (
                            <Badge
                              key={allergy}
                              variant="outline"
                              className="border-brand-border bg-accent text-xs font-medium text-accent-foreground"
                            >
                              {localizeAllergy(allergy)}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">{t.doctor.chart.noneReported}</p>
                      )}
                    </div>

                    <div className="space-y-1.5 rounded-xl border border-border/70 bg-background/60 p-3.5">
                      <span className="block text-xs font-semibold text-muted-foreground">
                        {t.doctor.chart.conditionsLabel}
                      </span>
                      {activeConditions.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {activeConditions.map((condition) => (
                            <Badge
                              key={condition}
                              variant="secondary"
                              className="text-xs font-medium"
                            >
                              {localizeCondition(condition)}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">{t.doctor.chart.noneReported}</p>
                      )}
                    </div>

                    <div className="space-y-1.5 rounded-xl border border-border/70 bg-background/60 p-3.5">
                      <span className="block text-xs font-semibold text-muted-foreground">
                        {t.doctor.chart.medicationsLabel}
                      </span>
                      <p className="text-sm text-foreground [overflow-wrap:anywhere]">
                        {activeMedications || (
                          <span className="text-muted-foreground">{t.doctor.chart.noneReported}</span>
                        )}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <Tabs defaultValue={resolveInitialChartTab(initialTab)} className="w-full space-y-6">
          <TabsList className="flex h-auto w-full justify-start gap-1.5 overflow-x-auto rounded-xl border border-border/70 bg-muted/50 p-1.5">
            <TabsTrigger value="chart" className="min-h-11 shrink-0 px-4 text-sm font-medium">
              {t.doctor.chart.tabChart}
            </TabsTrigger>
            <TabsTrigger value="plan" className="min-h-11 shrink-0 px-4 text-sm font-medium">
              {t.doctor.chart.tabPlan}
            </TabsTrigger>
            <TabsTrigger value="care" className="min-h-11 shrink-0 px-4 text-sm font-medium">
              {t.doctor.chart.tabCare}
            </TabsTrigger>
            <TabsTrigger value="files" className="min-h-11 shrink-0 gap-2 px-4 text-sm font-medium">
              <span>{t.doctor.chart.tabFiles}</span>
              {filesCount !== null && (
                <Badge variant="secondary" className="h-5 px-1.5 text-xs tabular-nums">
                  {filesCount}
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="chart" className="mt-0">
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
          </TabsContent>

          <TabsContent value="plan" className="mt-0">
            {/* Treatment Plan Editor */}
            <DoctorTreatmentPlanEditor
              patientId={normalizedPatientId}
              treatmentPlan={chart.treatmentPlan}
              services={services}
              teeth={chartTeethList}
              toothStatusLabels={toothStatusLabels}
              hasAccount={chart.patient.hasAccount}
              onSaved={handlePlanSaved}
            />
          </TabsContent>

          <TabsContent value="care" className="mt-0">
            {/* Visit Care Summaries & Prescriptions */}
            <DoctorCareSection
              patientId={normalizedPatientId}
              appointments={chart.appointments}
              careSummaries={chart.careSummaries}
              services={services}
              onSaved={refreshChart}
            />
          </TabsContent>

          <TabsContent value="files" className="mt-0">
            {/* Uploaded Scans, Radiographs & PDFs */}
            <PatientFilesManager
              patientId={normalizedPatientId}
              patientEmail={chart.patient.email}
              canUpload
              canDelete
              defaultCategory="xray_scan"
              onFilesChanged={setFilesCount}
            />
          </TabsContent>
        </Tabs>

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
    </DashboardMotionRoot>
  );
}
