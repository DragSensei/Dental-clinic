"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  FolderOpen,
  HeartPulse,
  Info,
  Save,
  Shield,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import {
  IntakeInsuranceFields,
  IntakeMedicalFields,
  toggleNoChangesVerified,
} from "@/components/shared/intake-form-fields";
import { PatientFilesManager } from "@/components/shared/patient-files-manager";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { PatientIntakeForm } from "@/data/clinic-contracts";
import { errorKeyFrom } from "@/i18n/errors";
import { formatShortDate as formatLocaleShortDate, interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { NO_KNOWN_ALLERGIES, NONE_REPORTED } from "@/lib/intake-constants";
import { cn } from "@/lib/utils";
import { saveReceptionistIntake } from "./receptionist-shared";

type WizardStepKey = "insurance" | "medical" | "files";

export type ReceptionistIntakeWizardProps = {
  appointmentId?: string;
  patientId?: string;
  patientName?: string;
  initialIntakeForm?: PatientIntakeForm | null;
  hasAccount?: boolean;
  insuranceSectionEnabled?: boolean;
  onSaved?: (saved: PatientIntakeForm) => void;
};

export function ReceptionistIntakeWizard({
  appointmentId,
  patientId,
  patientName,
  initialIntakeForm = null,
  hasAccount = true,
  insuranceSectionEnabled = true,
  onSaved,
}: ReceptionistIntakeWizardProps) {
  const { locale, t } = useI18n();
  const copy = t.receptionist;
  const intakeCopy = t.patient.intake;

  const showInsurance = insuranceSectionEnabled !== false;
  const steps = useMemo<readonly WizardStepKey[]>(
    () => (showInsurance ? ["insurance", "medical", "files"] : ["medical", "files"]),
    [showInsurance]
  );

  const [savedForm, setSavedForm] = useState<PatientIntakeForm | null>(initialIntakeForm);
  const [insuranceEnabled, setInsuranceEnabled] = useState(() =>
    Boolean(initialIntakeForm?.insuranceScaffold?.enabled)
  );
  const [insuranceProvider, setInsuranceProvider] = useState(
    () => initialIntakeForm?.insuranceScaffold?.provider || ""
  );
  const [insuranceMemberId, setInsuranceMemberId] = useState(
    () => initialIntakeForm?.insuranceScaffold?.memberId || ""
  );
  const [noChangesVerified, setNoChangesVerified] = useState(() =>
    Boolean(initialIntakeForm?.noChangesVerified)
  );
  const [selectedConditions, setSelectedConditions] = useState<string[]>(() => [
    ...(initialIntakeForm?.conditions || []),
  ]);
  const [selectedAllergies, setSelectedAllergies] = useState<string[]>(() => [
    ...(initialIntakeForm?.allergies || []),
  ]);
  const [medications, setMedications] = useState(() => initialIntakeForm?.medications || "");
  const [receptionistNotes, setReceptionistNotes] = useState(
    () => initialIntakeForm?.receptionistNotes || ""
  );

  const [stepIndex, setStepIndex] = useState(0);
  const [savingMode, setSavingMode] = useState<"pending" | "confirmed" | null>(null);
  const [saveNotice, setSaveNotice] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const stepPrevRef = useRef(0);
  const safeStepIndex = Math.min(stepIndex, steps.length - 1);
  const activeStepKey = steps[safeStepIndex];

  useEffect(() => {
    if (stepPrevRef.current === safeStepIndex) return;
    stepPrevRef.current = safeStepIndex;
    const heading = document.getElementById(`receptionist-intake-step-${activeStepKey}-title`);
    if (!heading) return;
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "start",
    });
  }, [activeStepKey, safeStepIndex]);

  const translateCondition = (cond: string) =>
    (intakeCopy.conditionLabels as Record<string, string>)[cond] ||
    (cond === NONE_REPORTED ? intakeCopy.noneReportedLabel : cond);

  const translateAllergy = (allergy: string) =>
    (intakeCopy.allergyLabels as Record<string, string>)[allergy] ||
    (allergy === NO_KNOWN_ALLERGIES ? intakeCopy.noKnownAllergiesLabel : allergy);

  const handleToggleCondition = (condition: string) => {
    setSelectedConditions((prev) =>
      prev.includes(condition) ? prev.filter((c) => c !== condition) : [...prev, condition]
    );
    setSaveNotice(null);
  };

  const handleToggleAllergy = (allergy: string) => {
    setSelectedAllergies((prev) =>
      prev.includes(allergy) ? prev.filter((a) => a !== allergy) : [...prev, allergy]
    );
    setSaveNotice(null);
  };

  const handleNoChangesToggle = (checked: boolean) => {
    const next = toggleNoChangesVerified(checked, {
      conditions: selectedConditions,
      allergies: selectedAllergies,
      medications,
    });
    setNoChangesVerified(next.noChangesVerified);
    setSelectedConditions(next.conditions);
    setSelectedAllergies(next.allergies);
    setMedications(next.medications);
    setSaveNotice(null);
  };

  const handleSave = async (confirmStatus: "pending" | "confirmed") => {
    if (!hasAccount || savingMode) return;
    setSavingMode(confirmStatus);
    setSaveNotice(null);
    try {
      const updated = await saveReceptionistIntake({
        appointmentId,
        patientId,
        phone: savedForm?.phone,
        emergencyContact: savedForm?.emergencyContact,
        noChangesVerified,
        insuranceEnabled: showInsurance ? insuranceEnabled : false,
        insuranceProvider: showInsurance ? insuranceProvider.trim() : undefined,
        insuranceMemberId: showInsurance ? insuranceMemberId.trim() : undefined,
        conditions: selectedConditions.length > 0 ? selectedConditions : [NONE_REPORTED],
        allergies: selectedAllergies.length > 0 ? selectedAllergies : [NO_KNOWN_ALLERGIES],
        medications: medications.trim() || NONE_REPORTED,
        receptionistNotes: receptionistNotes.trim(),
        confirmStatus,
      });
      setSavedForm(updated);
      setSaveNotice({
        type: "success",
        message:
          confirmStatus === "confirmed"
            ? copy.savedConfirmedSuccess
            : copy.savedPendingSuccess,
      });
      onSaved?.(updated);
    } catch (err) {
      const key = errorKeyFrom(err, "submit_failed");
      setSaveNotice({
        type: "error",
        message: t.errors[key] || copy.saveIntakeFailed,
      });
    } finally {
      setSavingMode(null);
    }
  };

  const progressPercent = useMemo(() => {
    let score = 0;
    if (showInsurance) {
      if (!insuranceEnabled || insuranceProvider.trim() || insuranceMemberId.trim()) {
        score += 33;
      }
    }
    if (
      noChangesVerified ||
      selectedConditions.length > 0 ||
      selectedAllergies.length > 0 ||
      medications.trim()
    ) {
      score += showInsurance ? 34 : 50;
    }
    if (savedForm?.receptionConfirmed) {
      score += showInsurance ? 33 : 50;
    }
    return Math.min(100, score);
  }, [
    showInsurance,
    insuranceEnabled,
    insuranceProvider,
    insuranceMemberId,
    noChangesVerified,
    selectedConditions,
    selectedAllergies,
    medications,
    savedForm?.receptionConfirmed,
  ]);

  const stepLabels: Record<WizardStepKey, string> = {
    insurance: copy.levelInsurance,
    medical: copy.levelMedicalHistory,
    files: copy.levelFiles,
  };

  const formatShortDate = (iso?: string) => {
    if (!iso) return copy.medicalHistoryNeverUpdated;
    return formatLocaleShortDate(iso.slice(0, 10), locale);
  };

  const statusBadge = savedForm?.receptionConfirmed ? (
    <Badge variant="success" className="text-xs">
      <CheckCircle2 aria-hidden="true" className="size-3.5" />
      {copy.medicalHistoryConfirmedBadge}
    </Badge>
  ) : savedForm ? (
    <Badge
      variant="outline"
      className="border-brand-border bg-accent text-xs text-accent-foreground"
    >
      <Clock aria-hidden="true" className="size-3.5 text-brand-primary" />
      {copy.medicalHistoryPendingBadge}
    </Badge>
  ) : (
    <Badge variant="outline" className="text-xs text-muted-foreground">
      {copy.medicalHistoryNotFilledBadge}
    </Badge>
  );

  const actionButtons = (
    <div className="flex flex-wrap items-center gap-2.5">
      <Button
        type="button"
        variant="outline"
        size="lg"
        disabled={!hasAccount || Boolean(savingMode)}
        onClick={() => void handleSave("pending")}
        className="min-h-11 gap-2 rounded-xl font-semibold"
      >
        {savingMode === "pending" ? (
          <>
            <Sparkles aria-hidden="true" className="size-4 animate-spin" />
            <span>{copy.savingIntake}</span>
          </>
        ) : (
          <>
            <Save aria-hidden="true" className="size-4" />
            <span>{copy.saveLeavePendingBtn}</span>
          </>
        )}
      </Button>

      <Button
        type="button"
        variant="accent"
        size="lg"
        disabled={!hasAccount || Boolean(savingMode)}
        onClick={() => void handleSave("confirmed")}
        className="min-h-11 gap-2 rounded-xl font-semibold"
      >
        {savingMode === "confirmed" ? (
          <>
            <Sparkles aria-hidden="true" className="size-4 animate-spin" />
            <span>{copy.savingIntake}</span>
          </>
        ) : (
          <>
            <CheckCircle2 aria-hidden="true" className="size-4" />
            <span>{copy.saveConfirmBtn}</span>
          </>
        )}
      </Button>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <section aria-label={copy.medicalHistoryTitle} className="w-full space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              {copy.medicalHistoryTitle}
              {patientName ? ` · ${patientName}` : ""}
            </h2>
            <p className="text-xs text-muted-foreground sm:text-sm">
              {copy.medicalHistorySubtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {statusBadge}
            <Badge variant="outline" className="text-xs tabular-nums">
              {interpolate(copy.medicalHistoryLastUpdated, {
                date: formatShortDate(savedForm?.updatedAt),
              })}
            </Badge>
          </div>
        </div>

        {!hasAccount && (
          <Alert className="border-border bg-muted/50 text-foreground">
            <Info aria-hidden="true" className="size-4 text-muted-foreground" />
            <AlertTitle className="font-semibold">{copy.guestIntakeUnavailableTitle}</AlertTitle>
            <AlertDescription className="text-xs sm:text-sm text-muted-foreground">
              {copy.guestIntakeUnavailableDesc}
            </AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px] xl:items-start">
          <div className="min-w-0 space-y-5">
            {/* Progress & Step Pill Bar */}
            <Card className="border-border bg-card shadow-xs">
              <CardContent className="space-y-3 p-4 sm:p-5">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <span className="font-semibold text-foreground">
                    {intakeCopy.progressHeader}
                  </span>
                  <span className="font-medium text-brand-primary tabular-nums">
                    {interpolate(intakeCopy.progressPercent, { percent: progressPercent })}
                  </span>
                </div>
                <Progress
                  aria-label={intakeCopy.progressHeader}
                  value={progressPercent}
                  className="h-2.5 w-full bg-muted"
                />
                <ol
                  className={cn(
                    "m-0 grid list-none gap-2 p-0 pt-1 text-center text-sm text-muted-foreground",
                    showInsurance ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-1 sm:grid-cols-2"
                  )}
                >
                  {steps.map((key, idx) => {
                    const isCurrent = idx === safeStepIndex;
                    const isDone = idx < safeStepIndex;
                    return (
                      <li key={key}>
                        <Button
                          type="button"
                          variant="ghost"
                          aria-current={isCurrent ? "step" : undefined}
                          onClick={() => setStepIndex(idx)}
                          className={cn(
                            "relative flex min-h-11 w-full items-center justify-center gap-1.5 overflow-hidden rounded-lg px-2 py-2 text-sm leading-tight",
                            isCurrent
                              ? "font-semibold text-brand-primary"
                              : isDone
                              ? "font-medium text-foreground hover:bg-muted"
                              : "font-normal text-muted-foreground hover:bg-muted"
                          )}
                        >
                          {isCurrent && (
                            <motion.span
                              layoutId="receptionist-intake-step-pill"
                              transition={{ type: "spring", stiffness: 420, damping: 32 }}
                              className="pointer-events-none absolute inset-0 rounded-lg bg-primary/10 ring-1 ring-primary/25"
                            />
                          )}
                          <span className="relative z-10 flex items-center gap-1.5">
                            {isDone && (
                              <CheckCircle2
                                aria-hidden="true"
                                className="size-3.5 shrink-0 text-brand-primary"
                              />
                            )}
                            <span>
                              {idx + 1}. {stepLabels[key]}
                            </span>
                          </span>
                        </Button>
                      </li>
                    );
                  })}
                </ol>
              </CardContent>
            </Card>

            {/* Save Feedback Banner */}
            <AnimatePresence initial={false}>
              {saveNotice && (
                <motion.div
                  key={`intake-notice-${saveNotice.type}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: "easeOut" }}
                >
                  <Alert
                    className={cn(
                      "shadow-xs",
                      saveNotice.type === "error"
                        ? "border-destructive/40 bg-destructive/10 text-foreground"
                        : "border-border bg-brand-subtle text-foreground"
                    )}
                  >
                    {saveNotice.type === "error" ? (
                      <ShieldAlert aria-hidden="true" className="size-4 text-destructive" />
                    ) : (
                      <CheckCircle2 aria-hidden="true" className="size-4 text-brand-primary" />
                    )}
                    <AlertDescription className="text-xs sm:text-sm">
                      {saveNotice.message}
                    </AlertDescription>
                  </Alert>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Step Panels */}
            <AnimatePresence mode="wait" initial={false}>
              {activeStepKey === "insurance" && (
                <motion.div
                  key="receptionist-step-insurance"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: "easeOut" }}
                >
                  <Card className="border-border bg-card shadow-xs">
                    <CardHeader>
                      <div className="flex items-center gap-2.5">
                        <div className="flex size-8 items-center justify-center rounded-lg bg-brand-subtle text-brand-primary">
                          <Shield aria-hidden="true" className="size-4" />
                        </div>
                        <div>
                          <CardTitle
                            id="receptionist-intake-step-insurance-title"
                            tabIndex={-1}
                            className="scroll-mt-24 text-base sm:text-lg"
                          >
                            {copy.levelInsurance}
                          </CardTitle>
                          <CardDescription className="text-xs sm:text-sm">
                            {copy.hasInsuranceHint}
                          </CardDescription>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-5">
                      <IntakeInsuranceFields
                        idPrefix="receptionist"
                        enabled={insuranceEnabled}
                        onEnabledChange={(checked) => {
                          setInsuranceEnabled(checked);
                          setSaveNotice(null);
                        }}
                        provider={insuranceProvider}
                        onProviderChange={(value) => {
                          setInsuranceProvider(value);
                          setSaveNotice(null);
                        }}
                        memberId={insuranceMemberId}
                        onMemberIdChange={(value) => {
                          setInsuranceMemberId(value);
                          setSaveNotice(null);
                        }}
                        disabled={!hasAccount}
                        alwaysShowInputs
                        labels={{
                          hasInsuranceLabel: copy.hasInsuranceToggle,
                          hasInsuranceHint: copy.hasInsuranceHint,
                          providerLabel: copy.insuranceProviderLabel,
                          providerPlaceholder: intakeCopy.providerPlaceholder,
                          memberIdLabel: copy.insuranceMemberIdLabel,
                          memberIdPlaceholder: intakeCopy.memberIdPlaceholder,
                        }}
                      />
                    </CardContent>
                    <CardFooter className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                      {actionButtons}
                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        onClick={() => setStepIndex(safeStepIndex + 1)}
                        className="min-h-11 gap-2 rounded-xl font-semibold"
                      >
                        <span>{intakeCopy.continueBtn}</span>
                        <ArrowRight aria-hidden="true" className="size-4 rtl:rotate-180" />
                      </Button>
                    </CardFooter>
                  </Card>
                </motion.div>
              )}

              {activeStepKey === "medical" && (
                <motion.div
                  key="receptionist-step-medical"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: "easeOut" }}
                >
                  <Card className="border-border bg-card shadow-xs">
                    <CardHeader>
                      <div className="flex items-center gap-2.5">
                        <div className="flex size-8 items-center justify-center rounded-lg bg-brand-subtle text-brand-primary">
                          <HeartPulse aria-hidden="true" className="size-4" />
                        </div>
                        <div>
                          <CardTitle
                            id="receptionist-intake-step-medical-title"
                            tabIndex={-1}
                            className="scroll-mt-24 text-base sm:text-lg"
                          >
                            {copy.levelMedicalHistory}
                          </CardTitle>
                          <CardDescription className="text-xs sm:text-sm">
                            {intakeCopy.step2Desc}
                          </CardDescription>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-6">
                      <IntakeMedicalFields
                        idPrefix="receptionist"
                        noChangesVerified={noChangesVerified}
                        onNoChangesChange={handleNoChangesToggle}
                        conditions={selectedConditions}
                        onToggleCondition={handleToggleCondition}
                        allergies={selectedAllergies}
                        onToggleAllergy={handleToggleAllergy}
                        medications={medications}
                        onMedicationsChange={(value) => {
                          setMedications(value);
                          setSaveNotice(null);
                        }}
                        notes={receptionistNotes}
                        onNotesChange={(value) => {
                          setReceptionistNotes(value);
                          setSaveNotice(null);
                        }}
                        translateCondition={translateCondition}
                        translateAllergy={translateAllergy}
                        disabled={!hasAccount}
                        labels={{
                          noChanges: intakeCopy.noChanges,
                          noChangesHint: intakeCopy.noChangesHint,
                          medicalAlertTitle: intakeCopy.medicalAlertTitle,
                          medicalAlertPrefix: intakeCopy.medicalAlertPrefix,
                          medicalConditions: intakeCopy.medicalConditions,
                          allergies: intakeCopy.allergies,
                          allergiesAlertNote: intakeCopy.allergiesAlertNote,
                          highPriorityBadge: intakeCopy.highPriorityBadge,
                          medications: intakeCopy.medications,
                          medicationsPlaceholder: intakeCopy.medicationsPlaceholder,
                          noneReportedLabel: intakeCopy.noneReportedLabel,
                          noKnownAllergiesLabel: intakeCopy.noKnownAllergiesLabel,
                          notesLabel: copy.receptionistNotesLabel,
                          notesPlaceholder: copy.receptionistNotesPlaceholder,
                          notesHint: copy.receptionistNotesPatientVisibleHint,
                        }}
                      />
                    </CardContent>
                    <CardFooter className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                      <div className="flex flex-wrap items-center gap-2">
                        {safeStepIndex > 0 && (
                          <Button
                            type="button"
                            variant="outline"
                            size="lg"
                            onClick={() => setStepIndex(safeStepIndex - 1)}
                            className="min-h-11 gap-2 rounded-xl font-semibold"
                          >
                            <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
                            <span>{intakeCopy.backBtn}</span>
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="lg"
                          onClick={() => setStepIndex(safeStepIndex + 1)}
                          className="min-h-11 gap-2 rounded-xl font-semibold"
                        >
                          <span>{intakeCopy.continueBtn}</span>
                          <ArrowRight aria-hidden="true" className="size-4 rtl:rotate-180" />
                        </Button>
                      </div>
                      {actionButtons}
                    </CardFooter>
                  </Card>
                </motion.div>
              )}

              {activeStepKey === "files" && (
                <motion.div
                  key="receptionist-step-files"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: "easeOut" }}
                  className="space-y-4"
                >
                  <Card className="border-border bg-card shadow-xs">
                    <CardHeader className="pb-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex size-8 items-center justify-center rounded-lg bg-brand-subtle text-brand-primary">
                          <FolderOpen aria-hidden="true" className="size-4" />
                        </div>
                        <div>
                          <CardTitle
                            id="receptionist-intake-step-files-title"
                            tabIndex={-1}
                            className="scroll-mt-24 text-base sm:text-lg"
                          >
                            {copy.levelFiles}
                          </CardTitle>
                          <CardDescription className="text-xs sm:text-sm">
                            {intakeCopy.filesSectionDesc}
                          </CardDescription>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="pt-0">
                      {patientId ? (
                        <PatientFilesManager
                          patientId={patientId}
                          canUpload
                          canDelete
                          defaultCategory="medical_history"
                        />
                      ) : null}
                    </CardContent>
                    <CardFooter className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        onClick={() => setStepIndex(Math.max(0, safeStepIndex - 1))}
                        className="min-h-11 gap-2 rounded-xl font-semibold"
                      >
                        <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
                        <span>{intakeCopy.backBtn}</span>
                      </Button>
                      {actionButtons}
                    </CardFooter>
                  </Card>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Sticky Desktop Summary Rail */}
          <aside className="space-y-4 xl:sticky xl:top-20">
            <Card className="border-border bg-card shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-bold">{copy.medicalHistoryTitle}</CardTitle>
                <CardDescription className="text-xs">
                  {interpolate(intakeCopy.progressPercent, { percent: progressPercent })}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex flex-col gap-1.5 rounded-xl bg-muted/40 px-3.5 py-2.5">
                  <span className="text-muted-foreground">{copy.colStatus}</span>
                  <div>{statusBadge}</div>
                </div>

                <div className="flex flex-col gap-1 rounded-xl bg-muted/40 px-3.5 py-2.5">
                  <span className="text-muted-foreground">
                    {interpolate(copy.medicalHistoryLastUpdated, {
                      date: formatShortDate(savedForm?.updatedAt),
                    })}
                  </span>
                  {savedForm?.lastUpdatedByRole && (
                    <span className="font-semibold text-foreground">
                      {interpolate(copy.updatedByLabel, {
                        role: savedForm.lastUpdatedByRole,
                      })}
                      {savedForm.lastUpdatedByName ? ` (${savedForm.lastUpdatedByName})` : ""}
                    </span>
                  )}
                </div>

                {savedForm?.receptionConfirmed && savedForm.receptionConfirmedAt && (
                  <div className="flex flex-col gap-1 rounded-xl bg-brand-subtle/60 px-3.5 py-2.5 text-foreground">
                    <span className="font-medium">
                      {interpolate(copy.medicalHistoryConfirmedOn, {
                        date: formatShortDate(savedForm.receptionConfirmedAt),
                        name: savedForm.receptionConfirmedByName || copy.defaultUserName,
                      })}
                    </span>
                  </div>
                )}

                {showInsurance && (
                  <div className="flex flex-col gap-1 rounded-xl bg-muted/40 px-3.5 py-2.5">
                    <span className="text-muted-foreground">{copy.levelInsurance}</span>
                    <span className="font-semibold text-foreground break-words">
                      {insuranceEnabled
                        ? insuranceProvider.trim() || copy.hasInsuranceToggle
                        : copy.noVisitRecorded}
                    </span>
                  </div>
                )}

                <div className="flex flex-col gap-1.5 rounded-xl bg-muted/40 px-3.5 py-2.5">
                  <span className="text-muted-foreground">{copy.conditionsLabel}</span>
                  <div className="flex flex-wrap gap-1">
                    {selectedConditions.filter((c) => c !== NONE_REPORTED).length > 0 ? (
                      selectedConditions
                        .filter((c) => c !== NONE_REPORTED)
                        .map((item) => (
                          <Badge key={item} variant="secondary" className="text-xs">
                            {translateCondition(item)}
                          </Badge>
                        ))
                    ) : (
                      <span className="text-muted-foreground">{intakeCopy.noneReportedLabel}</span>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 rounded-xl bg-muted/40 px-3.5 py-2.5">
                  <span className="text-muted-foreground">{copy.allergiesLabel}</span>
                  <div className="flex flex-wrap gap-1">
                    {selectedAllergies.filter((a) => a !== NO_KNOWN_ALLERGIES).length > 0 ? (
                      selectedAllergies
                        .filter((a) => a !== NO_KNOWN_ALLERGIES)
                        .map((item) => (
                          <Badge
                            key={item}
                            variant="outline"
                            className="border-brand-border bg-accent text-xs text-accent-foreground"
                          >
                            {translateAllergy(item)}
                          </Badge>
                        ))
                    ) : (
                      <span className="text-muted-foreground">
                        {intakeCopy.noKnownAllergiesLabel}
                      </span>
                    )}
                  </div>
                </div>
              </CardContent>
              <CardFooter className="flex flex-col items-stretch gap-2 border-t border-border pt-4">
                <Button
                  type="button"
                  variant="outline"
                  disabled={!hasAccount || Boolean(savingMode)}
                  onClick={() => void handleSave("pending")}
                  className="min-h-11 w-full gap-2 rounded-xl text-sm font-semibold"
                >
                  <Save aria-hidden="true" className="size-4" />
                  <span>{copy.saveLeavePendingBtn}</span>
                </Button>
                <Button
                  type="button"
                  variant="accent"
                  disabled={!hasAccount || Boolean(savingMode)}
                  onClick={() => void handleSave("confirmed")}
                  className="min-h-11 w-full gap-2 rounded-xl text-sm font-semibold"
                >
                  <CheckCircle2 aria-hidden="true" className="size-4" />
                  <span>{copy.saveConfirmBtn}</span>
                </Button>
              </CardFooter>
            </Card>
          </aside>
        </div>
      </section>
    </MotionConfig>
  );
}
