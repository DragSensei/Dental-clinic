"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  FileText,
  HeartPulse,
  Lock,
  MessageSquareText,
  Phone,
  Pill,
  Save,
  Shield,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { useSession } from "@/data/use-session";
import { useClinic } from "@/data/use-clinic";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import type { PatientIntakeForm } from "@/data/mock/catalog";
import {
  ALLERGIES_LIST,
  MEDICAL_CONDITIONS,
  NONE_REPORTED,
  NO_KNOWN_ALLERGIES,
} from "@/lib/intake-constants";
import { PatientFilesManager } from "@/components/shared/patient-files-manager";
import { cn } from "@/lib/utils";

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";

type IntakeApiResponse = {
  intakeForm: PatientIntakeForm | null;
  canEdit: boolean;
  allowMedicalHistoryEdit: boolean;
  insuranceSectionEnabled: boolean;
  error?: string;
};

export function PatientIntakeForms() {
  const { signedInEmail, name } = useSession();
  const clinic = useClinic();
  const { formatDate, t } = useI18n();

  const translateCondition = (cond: string) =>
    (t.patient.intake.conditionLabels as Record<string, string>)[cond] ||
    (cond === NONE_REPORTED ? t.patient.intake.noneReportedLabel : cond);

  const translateAllergy = (allergy: string) =>
    (t.patient.intake.allergyLabels as Record<string, string>)[allergy] ||
    (allergy === NO_KNOWN_ALLERGIES ? t.patient.intake.noKnownAllergiesLabel : allergy);

  const patientEmail = signedInEmail || "mariam.a@example.com";
  const patientDisplayName = name || "Mariam Ahmed";

  const initialForm = useMemo(
    () => clinic.getPatientIntakeForm(patientEmail),
    [clinic, patientEmail]
  );

  // Server-synced state
  const [serverIntake, setServerIntake] = useState<PatientIntakeForm | null>(
    () => (signedInEmail ? null : initialForm ?? null)
  );
  const [loadingIntake, setLoadingIntake] = useState(() => Boolean(signedInEmail));
  const [canEdit, setCanEdit] = useState<boolean>(
    () => (signedInEmail ? true : !(initialForm?.updatedAt || initialForm?.consentSigned))
  );
  const [allowMedicalHistoryEdit, setAllowMedicalHistoryEdit] = useState(false);
  const [insuranceSectionEnabled, setInsuranceSectionEnabled] = useState(
    () => clinic.insuranceSectionEnabled
  );

  // Form state
  const [phone, setPhone] = useState(() => (signedInEmail ? "" : initialForm?.phone || ""));
  const [emergencyContact, setEmergencyContact] = useState(
    () => (signedInEmail ? "" : initialForm?.emergencyContact || "")
  );
  const [noChangesVerified, setNoChangesVerified] = useState(
    () => (signedInEmail ? false : Boolean(initialForm?.noChangesVerified))
  );
  const [hasInsurance, setHasInsurance] = useState(
    () => (signedInEmail ? false : Boolean(initialForm?.insuranceScaffold?.enabled))
  );
  const [insuranceProvider, setInsuranceProvider] = useState(
    () => (signedInEmail ? "" : initialForm?.insuranceScaffold?.provider || "")
  );
  const [insuranceMemberId, setInsuranceMemberId] = useState(
    () => (signedInEmail ? "" : initialForm?.insuranceScaffold?.memberId || "")
  );
  const [selectedConditions, setSelectedConditions] = useState<string[]>(
    () => (signedInEmail ? [] : [...(initialForm?.conditions || [])])
  );
  const [selectedAllergies, setSelectedAllergies] = useState<string[]>(
    () => (signedInEmail ? [] : [...(initialForm?.allergies || [])])
  );
  const [medications, setMedications] = useState(() =>
    signedInEmail ? "" : initialForm?.medications || ""
  );

  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const applyServerPayload = useCallback((data: IntakeApiResponse, hydrateFields: boolean) => {
    setServerIntake(data.intakeForm);
    setCanEdit(data.canEdit);
    setAllowMedicalHistoryEdit(data.allowMedicalHistoryEdit);
    setInsuranceSectionEnabled(data.insuranceSectionEnabled);

    if (hydrateFields) {
      const form = data.intakeForm;
      setPhone(form?.phone || "");
      setEmergencyContact(form?.emergencyContact || "");
      setNoChangesVerified(Boolean(form?.noChangesVerified));
      setHasInsurance(Boolean(form?.insuranceScaffold?.enabled));
      setInsuranceProvider(form?.insuranceScaffold?.provider || "");
      setInsuranceMemberId(form?.insuranceScaffold?.memberId || "");
      setSelectedConditions([...(form?.conditions || [])]);
      setSelectedAllergies([...(form?.allergies || [])]);
      setMedications(form?.medications || "");
    }
  }, []);

  const refreshIntake = useCallback(
    async (hydrateFields: boolean) => {
      if (!signedInEmail) return;
      try {
        const res = await fetch("/api/patient/intake", {
          cache: "no-store",
          credentials: "include",
        });
        if (!res.ok) return;
        const data = (await res.json()) as IntakeApiResponse;
        applyServerPayload(data, hydrateFields);
      } catch {
        // Keep fallback state if network request fails
      } finally {
        setLoadingIntake(false);
      }
    },
    [signedInEmail, applyServerPayload]
  );

  useEffect(() => {
    if (!signedInEmail) return;
    let active = true;
    fetch("/api/patient/intake", {
      cache: "no-store",
      credentials: "include",
    })
      .then(async (res) => {
        if (!active || !res.ok) return;
        const data = (await res.json()) as IntakeApiResponse;
        if (!active) return;
        applyServerPayload(data, true);
      })
      .catch(() => {
        // Keep fallback state if network request fails
      })
      .finally(() => {
        if (active) setLoadingIntake(false);
      });
    return () => {
      active = false;
    };
  }, [signedInEmail, applyServerPayload]);

  const handleToggleCondition = (condition: string) => {
    setSelectedConditions((prev) =>
      prev.includes(condition) ? prev.filter((c) => c !== condition) : [...prev, condition]
    );
    setSaveSuccess(false);
  };

  const handleToggleAllergy = (allergy: string) => {
    setSelectedAllergies((prev) =>
      prev.includes(allergy) ? prev.filter((a) => a !== allergy) : [...prev, allergy]
    );
    setSaveSuccess(false);
  };

  const handleNoChangesToggle = (checked: boolean) => {
    setNoChangesVerified(checked);
    if (checked) {
      if (selectedConditions.length === 0) {
        setSelectedConditions([NONE_REPORTED]);
      }
      if (selectedAllergies.length === 0) {
        setSelectedAllergies([NO_KNOWN_ALLERGIES]);
      }
      if (!medications) {
        setMedications(NONE_REPORTED);
      }
    } else {
      setSelectedConditions((prev) => prev.filter((c) => c !== NONE_REPORTED));
      setSelectedAllergies((prev) => prev.filter((a) => a !== NO_KNOWN_ALLERGIES));
      setMedications((prev) => (prev === NONE_REPORTED ? "" : prev));
    }
    setSaveSuccess(false);
  };

  const handleSubmit = async () => {
    setValidationError(null);
    setSaveSuccess(false);
    setIsSaving(true);

    try {
      const payload = {
        phone: phone.trim(),
        emergencyContact: emergencyContact.trim(),
        noChangesVerified,
        insuranceScaffold: {
          enabled: insuranceSectionEnabled && hasInsurance,
          providerPlaceholder: insuranceProvider.trim() || "Direct Billing Scaffold (Optional)",
          memberIdPlaceholder: insuranceMemberId.trim() || "ID-00000",
          provider: insuranceSectionEnabled && hasInsurance ? insuranceProvider.trim() : "",
          memberId: insuranceSectionEnabled && hasInsurance ? insuranceMemberId.trim() : "",
        },
        conditions: selectedConditions.length > 0 ? selectedConditions : [NONE_REPORTED],
        allergies: selectedAllergies.length > 0 ? selectedAllergies : [NO_KNOWN_ALLERGIES],
        medications: medications.trim() || NONE_REPORTED,
        consentSigned: true,
        signedByName: patientDisplayName,
      };

      const res = await fetch("/api/patient/intake", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => ({}))) as IntakeApiResponse;

      if (res.status === 403 && data.error === "medical_history_locked") {
        setCanEdit(false);
        setValidationError(t.errors.medical_history_locked);
        return;
      }

      if (!res.ok) {
        setValidationError(t.patient.intake.saveFailedError);
        return;
      }

      applyServerPayload(data, true);
      setSaveSuccess(true);
    } catch {
      setValidationError(t.patient.intake.saveFailedError);
    } finally {
      setIsSaving(false);
    }
  };

  const hasSubmitted = Boolean(serverIntake);
  const receptionConfirmed = Boolean(serverIntake?.receptionConfirmed);
  const updatedAt = serverIntake?.updatedAt || null;
  const receptionistNotes = serverIntake?.receptionistNotes?.trim() || "";

  const updatedByRoleLabel = useMemo(() => {
    const role = serverIntake?.lastUpdatedByRole;
    if (role === "receptionist") return t.patient.intake.updatedByReception;
    if (role === "admin") return t.patient.intake.updatedByAdmin;
    if (role === "patient") return t.patient.intake.updatedByPatient;
    return null;
  }, [
    serverIntake?.lastUpdatedByRole,
    t.patient.intake.updatedByAdmin,
    t.patient.intake.updatedByPatient,
    t.patient.intake.updatedByReception,
  ]);

  const activeConditions = serverIntake?.conditions
    ? [...serverIntake.conditions]
    : selectedConditions;
  const activeAllergies = serverIntake?.allergies
    ? [...serverIntake.allergies]
    : selectedAllergies;

  const hasMedicalAlert =
    (canEdit ? selectedAllergies : activeAllergies).filter((a) => a !== NO_KNOWN_ALLERGIES)
      .length > 0 ||
    (canEdit ? selectedConditions : activeConditions).filter((c) => c !== NONE_REPORTED).length >
      0;

  const levels = useMemo(() => {
    if (insuranceSectionEnabled) {
      return [
        { id: "intake-level-insurance", label: t.patient.intake.levelInsurance },
        { id: "intake-level-medical", label: `2. ${t.patient.intake.levelMedicalHistory}` },
        { id: "intake-level-files", label: `3. ${t.patient.intake.levelFiles}` },
      ];
    }
    return [
      { id: "intake-level-medical", label: `1. ${t.patient.intake.levelMedicalHistory}` },
      { id: "intake-level-files", label: `2. ${t.patient.intake.levelFiles}` },
    ];
  }, [
    insuranceSectionEnabled,
    t.patient.intake.levelFiles,
    t.patient.intake.levelInsurance,
    t.patient.intake.levelMedicalHistory,
  ]);

  const renderSummaryBadges = (items: readonly string[], translate: (v: string) => string) => {
    const visible = items.filter((item) => item !== NONE_REPORTED && item !== NO_KNOWN_ALLERGIES);
    if (items.length === 0 || visible.length === 0) {
      return <span className="text-muted-foreground">{items[0] ? translate(items[0]) : "—"}</span>;
    }
    return visible.map((item) => (
      <Badge key={item} variant="secondary" className="text-xs font-normal">
        {translate(item)}
      </Badge>
    ));
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="w-full space-y-6">
        {/* Header & Status Badges */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="space-y-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {t.patient.intake.title}
              </h1>
              <p className="text-sm text-muted-foreground sm:text-base">
                {t.patient.intake.subtitle}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {receptionConfirmed ? (
                <Badge variant="success" className="gap-1.5 text-xs">
                  <CheckCircle2 aria-hidden="true" className="size-3.5" />
                  {t.patient.intake.receptionConfirmedBadge}
                </Badge>
              ) : hasSubmitted ? (
                <Badge variant="secondary" className="text-xs">
                  {t.patient.intake.receptionPendingBadge}
                </Badge>
              ) : null}

              {updatedAt && (
                <Badge variant="outline" className="text-xs">
                  {t.patient.intake.updatedAt.replace(
                    "{date}",
                    formatDate(updatedAt.slice(0, 10), {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })
                  )}
                </Badge>
              )}

              {updatedByRoleLabel && (
                <Badge variant="outline" className="text-xs">
                  {interpolate(t.patient.intake.lastUpdatedByRole, { role: updatedByRoleLabel })}
                </Badge>
              )}
            </div>
          </div>

          {receptionConfirmed &&
            serverIntake?.receptionConfirmedByName &&
            serverIntake?.receptionConfirmedAt && (
              <p className="text-xs text-muted-foreground">
                {interpolate(t.patient.intake.confirmedByOn, {
                  name: serverIntake.receptionConfirmedByName,
                  date: formatDate(serverIntake.receptionConfirmedAt.slice(0, 10), {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  }),
                })}
              </p>
            )}
        </motion.div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px] xl:items-start">
          <div className="min-w-0 space-y-6">
            {Boolean(signedInEmail) && loadingIntake ? (
              <div role="status" aria-busy="true" className="space-y-4">
                <Skeleton className="h-16 w-full rounded-2xl border border-border" />
                <Skeleton className="h-72 w-full rounded-2xl border border-border" />
              </div>
            ) : (
            <>
            {/* Level Overview Bar */}
            <Card className="border-border bg-card shadow-xs">
              <CardContent className="p-3 sm:p-4">
                <ol
                  className={cn(
                    "m-0 grid list-none gap-2 p-0 text-center text-xs font-medium",
                    levels.length === 3 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-1 sm:grid-cols-2"
                  )}
                >
                  {levels.map((lvl) => (
                    <li key={lvl.id}>
                      <a
                        href={`#${lvl.id}`}
                        className="flex min-h-11 items-center justify-center rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-foreground transition-colors hover:bg-muted"
                      >
                        {lvl.label}
                      </a>
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>

            {/* Save Confirmation Banner */}
            <AnimatePresence initial={false}>
              {saveSuccess && (
                <motion.div
                  key="intake-save-success"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                >
                  <Alert
                    role="status"
                    aria-live="polite"
                    className="border-border bg-brand-subtle text-foreground shadow-xs"
                  >
                    <CheckCircle2 className="size-5 text-brand-primary" />
                    <AlertTitle className="font-semibold text-foreground">
                      {t.patient.intake.submittedPendingTitle}
                    </AlertTitle>
                    <AlertDescription className="text-xs text-muted-foreground sm:text-sm">
                      {t.patient.intake.submittedPendingDesc}
                    </AlertDescription>
                  </Alert>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Editability / Locked Status Banner */}
            {canEdit ? (
              <Alert className="border-border bg-brand-subtle/60 text-foreground">
                <ClipboardList className="size-4 text-brand-primary" />
                <AlertDescription className="text-xs leading-relaxed text-foreground sm:text-sm">
                  {hasSubmitted && allowMedicalHistoryEdit
                    ? t.patient.intake.adminUnlockedNotice
                    : t.patient.intake.oneTimeFillNotice}
                </AlertDescription>
              </Alert>
            ) : (
              <Alert className="border-border bg-muted/50 text-foreground">
                <Lock className="size-4 text-muted-foreground" />
                <AlertTitle className="font-semibold">{t.patient.intake.lockedTitle}</AlertTitle>
                <AlertDescription className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  {t.patient.intake.lockedDesc}
                </AlertDescription>
              </Alert>
            )}

            {/* Validation Error Alert */}
            <AnimatePresence initial={false}>
              {validationError ? (
                <motion.div
                  key="intake-validation-error"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: "easeOut" }}
                >
                  <Alert variant="destructive">
                    <AlertTriangle className="size-4" />
                    <AlertTitle>{t.patient.intake.validationNotice}</AlertTitle>
                    <AlertDescription className="text-xs">{validationError}</AlertDescription>
                  </Alert>
                </motion.div>
              ) : null}
            </AnimatePresence>

            {/* LEVEL 1 (optional): Insurance */}
            {insuranceSectionEnabled && (
              <Card id="intake-level-insurance" className="scroll-mt-24 border-border bg-card shadow-xs">
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <div className="flex size-8 items-center justify-center rounded-lg bg-brand-subtle text-brand-primary">
                      <Shield className="size-4" />
                    </div>
                    <div>
                      <CardTitle className="text-base sm:text-lg">
                        {t.patient.intake.levelInsurance}
                      </CardTitle>
                      <CardDescription className="text-xs sm:text-sm">
                        {t.patient.intake.insurancePlaceholder}
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {canEdit ? (
                    <>
                      <div className="flex items-start justify-between gap-4 rounded-xl bg-muted/40 p-3 sm:p-4">
                        <div className="space-y-1">
                          <Label
                            htmlFor="has-insurance-toggle"
                            className="cursor-pointer text-xs font-medium leading-none sm:text-sm"
                          >
                            {t.patient.intake.hasInsuranceLabel}
                          </Label>
                          <p className="text-xs text-muted-foreground">
                            {t.patient.intake.hasInsuranceHint}
                          </p>
                        </div>
                        <Switch
                          id="has-insurance-toggle"
                          checked={hasInsurance}
                          onCheckedChange={(checked) => {
                            setHasInsurance(checked);
                            setSaveSuccess(false);
                          }}
                          aria-label={t.patient.intake.hasInsuranceLabel}
                        />
                      </div>

                      {hasInsurance && (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="space-y-1.5">
                            <Label htmlFor="insurance-provider" className="text-xs text-muted-foreground">
                              {t.patient.intake.provider}
                            </Label>
                            <Input
                              id="insurance-provider"
                              value={insuranceProvider}
                              onChange={(e) => {
                                setInsuranceProvider(e.target.value);
                                setSaveSuccess(false);
                              }}
                              placeholder={t.patient.intake.providerPlaceholder}
                              className="bg-background text-xs sm:text-sm"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="insurance-member-id" className="text-xs text-muted-foreground">
                              {t.patient.intake.memberId}
                            </Label>
                            <Input
                              id="insurance-member-id"
                              value={insuranceMemberId}
                              onChange={(e) => {
                                setInsuranceMemberId(e.target.value);
                                setSaveSuccess(false);
                              }}
                              placeholder={t.patient.intake.memberIdPlaceholder}
                              className="bg-background text-xs sm:text-sm"
                            />
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="rounded-xl bg-muted/35 p-4 text-xs sm:text-sm">
                      {serverIntake?.insuranceScaffold?.enabled &&
                      (serverIntake.insuranceScaffold.provider ||
                        serverIntake.insuranceScaffold.memberId) ? (
                        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <dt className="text-muted-foreground">{t.patient.intake.provider}</dt>
                            <dd className="mt-1 font-semibold text-foreground">
                              {serverIntake.insuranceScaffold.provider || "—"}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-muted-foreground">{t.patient.intake.memberId}</dt>
                            <dd className="mt-1 font-semibold tabular-nums text-foreground">
                              {serverIntake.insuranceScaffold.memberId || "—"}
                            </dd>
                          </div>
                        </dl>
                      ) : (
                        <p className="text-muted-foreground">{t.patient.intake.insuranceNotProvided}</p>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* LEVEL 2 (or 1): Medical History */}
            <Card id="intake-level-medical" className="scroll-mt-24 border-border bg-card shadow-xs">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <div className="flex size-8 items-center justify-center rounded-lg bg-brand-subtle text-brand-primary">
                    <HeartPulse className="size-4" />
                  </div>
                  <div>
                    <CardTitle className="text-base sm:text-lg">
                      {t.patient.intake.levelMedicalHistory}
                    </CardTitle>
                    <CardDescription className="text-xs sm:text-sm">
                      {t.patient.intake.step2Desc}
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-6">
                {/* Medical Alert Banner */}
                {hasMedicalAlert && (
                  <Alert className="border-border bg-destructive/10 text-foreground shadow-xs">
                    <ShieldAlert className="size-5 text-destructive" />
                    <AlertTitle className="font-semibold text-destructive">
                      {t.patient.intake.medicalAlertTitle}
                    </AlertTitle>
                    <AlertDescription className="text-xs text-muted-foreground sm:text-sm">
                      {t.patient.intake.medicalAlertPrefix}{" "}
                      <strong className="text-foreground">
                        {[
                          ...(canEdit ? selectedAllergies : activeAllergies)
                            .filter((a) => a !== NO_KNOWN_ALLERGIES)
                            .map(translateAllergy),
                          ...(canEdit ? selectedConditions : activeConditions)
                            .filter((c) => c !== NONE_REPORTED)
                            .map(translateCondition),
                        ].join(", ")}
                      </strong>
                      .
                    </AlertDescription>
                  </Alert>
                )}

                {canEdit ? (
                  <>
                    {/* No-changes shortcut */}
                    <div className="flex items-start justify-between gap-4 rounded-xl bg-muted/40 p-3 sm:p-4">
                      <div className="space-y-1">
                        <Label
                          htmlFor="no-changes-toggle"
                          className="cursor-pointer text-xs font-medium leading-none sm:text-sm"
                        >
                          {t.patient.intake.noChanges}
                        </Label>
                        <p className="text-xs text-muted-foreground">
                          {t.patient.intake.noChangesHint}
                        </p>
                      </div>
                      <Switch
                        id="no-changes-toggle"
                        checked={noChangesVerified}
                        onCheckedChange={handleNoChangesToggle}
                        aria-label={t.patient.intake.noChanges}
                      />
                    </div>

                    {noChangesVerified ? (
                      <div className="space-y-4 rounded-xl bg-muted/40 p-4">
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-xs font-semibold text-foreground sm:text-sm">
                            {t.patient.intake.currentSummaryTitle}
                          </p>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => handleNoChangesToggle(false)}
                            className="min-h-11 font-medium"
                          >
                            {t.patient.intake.editBtn}
                          </Button>
                        </div>
                        <dl className="grid gap-4 text-xs sm:text-sm">
                          <div className="space-y-1.5">
                            <dt className="font-medium text-muted-foreground">
                              {t.patient.intake.medicalConditions}
                            </dt>
                            <dd className="flex flex-wrap gap-1.5 text-foreground">
                              {renderSummaryBadges(selectedConditions, translateCondition)}
                            </dd>
                          </div>
                          <div className="space-y-1.5">
                            <dt className="font-medium text-muted-foreground">
                              {t.patient.intake.allergies}
                            </dt>
                            <dd className="flex flex-wrap gap-1.5 text-foreground">
                              {renderSummaryBadges(selectedAllergies, translateAllergy)}
                            </dd>
                          </div>
                          <div className="space-y-1.5">
                            <dt className="font-medium text-muted-foreground">
                              {t.patient.intake.medications}
                            </dt>
                            <dd className="text-foreground">
                              {medications === NONE_REPORTED
                                ? t.patient.intake.noneReportedLabel
                                : medications.trim() || "—"}
                            </dd>
                          </div>
                        </dl>
                      </div>
                    ) : (
                      <>
                        {/* Conditions */}
                        <div className="space-y-3">
                          <span
                            id="intake-conditions-label"
                            className="block text-xs font-medium text-foreground sm:text-sm"
                          >
                            {t.patient.intake.medicalConditions}
                          </span>
                          <div
                            role="group"
                            aria-labelledby="intake-conditions-label"
                            className="flex flex-wrap gap-2"
                          >
                            {MEDICAL_CONDITIONS.map((cond) => {
                              const isSelected = selectedConditions.includes(cond);
                              return (
                                <Button
                                  key={cond}
                                  type="button"
                                  variant={isSelected ? "default" : "outline"}
                                  onClick={() => handleToggleCondition(cond)}
                                  aria-pressed={isSelected}
                                  className="min-h-11 min-w-11 gap-1.5 rounded-lg px-3 py-2 text-xs font-medium sm:text-sm"
                                >
                                  {isSelected ? (
                                    <CheckCircle2 className="size-4 shrink-0" />
                                  ) : (
                                    <div className="size-4 shrink-0 rounded-full border border-current opacity-40" />
                                  )}
                                  <span>{translateCondition(cond)}</span>
                                </Button>
                              );
                            })}
                          </div>
                        </div>

                        <Separator />

                        {/* Allergies */}
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              id="intake-allergies-label"
                              className="block text-xs font-medium text-foreground sm:text-sm"
                            >
                              {t.patient.intake.allergies} {t.patient.intake.allergiesAlertNote}
                            </span>
                            <Badge variant="outline" className="text-xs text-destructive">
                              {t.patient.intake.highPriorityBadge}
                            </Badge>
                          </div>
                          <div
                            role="group"
                            aria-labelledby="intake-allergies-label"
                            className="flex flex-wrap gap-2"
                          >
                            {ALLERGIES_LIST.map((allergy) => {
                              const isSelected = selectedAllergies.includes(allergy);
                              return (
                                <Button
                                  key={allergy}
                                  type="button"
                                  variant={isSelected ? "default" : "outline"}
                                  onClick={() => handleToggleAllergy(allergy)}
                                  aria-pressed={isSelected}
                                  className={cn(
                                    "min-h-11 min-w-11 gap-1.5 rounded-lg px-3 py-2 text-xs font-medium sm:text-sm",
                                    isSelected &&
                                      "border-destructive bg-destructive/15 text-destructive hover:bg-destructive/25"
                                  )}
                                >
                                  {isSelected ? (
                                    <ShieldAlert className="size-4 shrink-0" />
                                  ) : (
                                    <div className="size-4 shrink-0 rounded-full border border-current opacity-40" />
                                  )}
                                  <span>{translateAllergy(allergy)}</span>
                                </Button>
                              );
                            })}
                          </div>
                        </div>

                        <Separator />

                        {/* Medications */}
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5">
                            <Pill className="size-4 text-brand-primary" />
                            <Label
                              htmlFor="medications-input"
                              className="text-xs font-medium sm:text-sm"
                            >
                              {t.patient.intake.medications}
                            </Label>
                          </div>
                          <Textarea
                            id="medications-input"
                            value={medications}
                            onChange={(e) => {
                              setMedications(e.target.value);
                              setSaveSuccess(false);
                            }}
                            placeholder={t.patient.intake.medicationsPlaceholder}
                            rows={3}
                            className="resize-none bg-background text-xs sm:text-sm"
                          />
                        </div>
                      </>
                    )}

                    <Separator />

                    {/* Optional Contact Details */}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="patient-phone" className="text-xs font-medium sm:text-sm">
                          {t.patient.intake.primaryPhoneLabel}
                        </Label>
                        <Input
                          id="patient-phone"
                          value={phone}
                          onChange={(e) => {
                            setPhone(e.target.value);
                            setSaveSuccess(false);
                          }}
                          placeholder="+20 10 1234 5678"
                          className="bg-background"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label
                          htmlFor="emergency-contact"
                          className="text-xs font-medium sm:text-sm"
                        >
                          {t.patient.intake.emergencyContact}
                        </Label>
                        <Input
                          id="emergency-contact"
                          value={emergencyContact}
                          onChange={(e) => {
                            setEmergencyContact(e.target.value);
                            setSaveSuccess(false);
                          }}
                          placeholder={t.patient.intake.emergencyPlaceholder}
                          className="bg-background"
                        />
                      </div>
                    </div>

                    {receptionistNotes && (
                      <div className="rounded-xl border border-brand-border bg-brand-subtle/40 p-4">
                        <div className="flex items-center gap-2 text-xs font-semibold text-foreground sm:text-sm">
                          <MessageSquareText className="size-4 text-brand-primary" />
                          <span>{t.patient.intake.receptionistNotesTitle}</span>
                        </div>
                        <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-foreground sm:text-sm">
                          {receptionistNotes}
                        </p>
                      </div>
                    )}
                  </>
                ) : (
                  /* Read-Only Summary when locked */
                  <div className="space-y-5">
                    <dl className="grid gap-4 rounded-xl bg-muted/35 p-4 text-xs sm:text-sm">
                      <div className="space-y-1.5">
                        <dt className="font-medium text-muted-foreground">
                          {t.patient.intake.medicalConditions}
                        </dt>
                        <dd className="flex flex-wrap gap-1.5 text-foreground">
                          {renderSummaryBadges(activeConditions, translateCondition)}
                        </dd>
                      </div>

                      <div className="space-y-1.5">
                        <dt className="font-medium text-muted-foreground">
                          {t.patient.intake.allergies}
                        </dt>
                        <dd className="flex flex-wrap gap-1.5 text-foreground">
                          {renderSummaryBadges(activeAllergies, translateAllergy)}
                        </dd>
                      </div>

                      <div className="space-y-1.5">
                        <dt className="font-medium text-muted-foreground">
                          {t.patient.intake.medications}
                        </dt>
                        <dd className="text-foreground">
                          {serverIntake?.medications === NONE_REPORTED
                            ? t.patient.intake.noneReportedLabel
                            : serverIntake?.medications?.trim() || "—"}
                        </dd>
                      </div>

                      <Separator />

                      <div className="space-y-2">
                        <dt className="flex items-center gap-1.5 font-medium text-muted-foreground">
                          <Phone className="size-3.5" />
                          <span>{t.patient.intake.contactOnFileTitle}</span>
                        </dt>
                        <dd className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <div>
                            <span className="text-xs text-muted-foreground">
                              {t.patient.intake.primaryPhoneLabel}:{" "}
                            </span>
                            <span className="font-medium tabular-nums text-foreground">
                              {serverIntake?.phone || "—"}
                            </span>
                          </div>
                          <div>
                            <span className="text-xs text-muted-foreground">
                              {t.patient.intake.emergencyContact}:{" "}
                            </span>
                            <span className="font-medium text-foreground">
                              {serverIntake?.emergencyContact || "—"}
                            </span>
                          </div>
                        </dd>
                      </div>
                    </dl>

                    {/* Prominent Notes from Reception Card */}
                    <div className="rounded-xl border border-brand-border bg-brand-subtle/40 p-4">
                      <div className="flex items-center gap-2">
                        <MessageSquareText className="size-4 text-brand-primary" />
                        <h3 className="text-sm font-semibold text-foreground">
                          {t.patient.intake.receptionistNotesTitle}
                        </h3>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t.patient.intake.receptionistNotesDesc}
                      </p>
                      <p className="mt-3 whitespace-pre-wrap rounded-lg bg-background/80 p-3 text-xs leading-relaxed text-foreground sm:text-sm">
                        {receptionistNotes || t.patient.intake.receptionistNotesEmpty}
                      </p>
                    </div>
                  </div>
                )}
              </CardContent>

              {canEdit && (
                <CardFooter className="flex flex-col items-stretch justify-between gap-3 border-t border-border pt-4 sm:flex-row sm:items-center">
                  <p className="text-xs text-muted-foreground">
                    {t.patient.intake.syncedWorkstationNote}
                  </p>
                  <Button
                    type="button"
                    variant="accent"
                    size="lg"
                    onClick={() => void handleSubmit()}
                    disabled={isSaving}
                    className="min-h-11 w-full font-semibold sm:w-auto"
                  >
                    {isSaving ? (
                      <span className="flex items-center gap-2">
                        <Sparkles className="size-4 animate-spin" />
                        {t.patient.intake.savingBtn}
                      </span>
                    ) : (
                      <span className="flex items-center gap-2">
                        <Save className="size-4" />
                        {t.patient.intake.submitMedicalHistoryBtn}
                      </span>
                    )}
                  </Button>
                </CardFooter>
              )}
            </Card>

            {/* LEVEL 3 (or 2): Files & Related Files */}
            <div id="intake-level-files" className="scroll-mt-24 space-y-3">
              {!canEdit && (
                <Alert className="border-border bg-brand-subtle/50 text-foreground">
                  <FileText className="size-4 text-brand-primary" />
                  <AlertDescription className="text-xs leading-relaxed text-foreground sm:text-sm">
                    {t.patient.intake.lockedFilesUploadHint}
                  </AlertDescription>
                </Alert>
              )}

              {signedInEmail && (
                <PatientFilesManager
                  patientEmail={signedInEmail}
                  canUpload
                  canDelete
                  defaultCategory="medical_history"
                  title={t.patient.intake.filesSectionTitle}
                  description={t.patient.intake.filesSectionDesc}
                  onFilesChanged={() => {
                    void refreshIntake(false);
                  }}
                />
              )}
            </div>
            </>
            )}
          </div>

          {/* Right Summary Rail on Desktop */}
          <aside className="space-y-4 xl:sticky xl:top-20">
            <Card className="border-border bg-card shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-bold">{t.patient.intake.title}</CardTitle>
                <CardDescription className="text-xs">
                  {t.patient.intake.contactOnFileTitle}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 pb-6 text-xs">
                <div className="flex flex-col gap-1.5 rounded-xl bg-muted/40 px-3.5 py-2.5">
                  <span className="text-muted-foreground">
                    {t.patient.intake.receptionConfirmedBadge}
                  </span>
                  {receptionConfirmed ? (
                    <Badge variant="success" className="w-fit gap-1">
                      <CheckCircle2 aria-hidden="true" className="size-3" />
                      {t.patient.intake.receptionConfirmedBadge}
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="w-fit">
                      {t.patient.intake.receptionPendingBadge}
                    </Badge>
                  )}
                </div>

                <div className="flex flex-col gap-1 rounded-xl bg-muted/40 px-3.5 py-2.5">
                  <span className="text-muted-foreground">
                    {updatedAt
                      ? t.patient.intake.updatedAt.replace(
                          "{date}",
                          formatDate(updatedAt.slice(0, 10), {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })
                        )
                      : t.patient.intake.updatedAt.replace("{date}", "—")}
                  </span>
                  <span className="font-semibold text-foreground">
                    {updatedByRoleLabel
                      ? interpolate(t.patient.intake.lastUpdatedByRole, {
                          role: updatedByRoleLabel,
                        })
                      : "—"}
                  </span>
                </div>

                <div className="flex flex-col gap-1 rounded-xl bg-muted/40 px-3.5 py-2.5">
                  <span className="text-muted-foreground">
                    {t.patient.intake.receptionistNotesTitle}
                  </span>
                  <span className="line-clamp-3 font-medium text-foreground">
                    {receptionistNotes || t.patient.intake.receptionistNotesEmpty}
                  </span>
                </div>
              </CardContent>
            </Card>
          </aside>
        </div>
      </div>
    </MotionConfig>
  );
}
