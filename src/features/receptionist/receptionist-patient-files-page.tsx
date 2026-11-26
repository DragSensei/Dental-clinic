"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CreditCard,
  Mail,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  UserRound,
} from "lucide-react";
import { motion } from "motion/react";
import { DASHBOARD_EASE, DashboardMotionRoot } from "@/components/shared/dashboard-motion";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatEgp, interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { NO_KNOWN_ALLERGIES, NONE_REPORTED } from "@/lib/intake-constants";
import { ReceptionistIntakeWizard } from "./receptionist-intake-wizard";
import {
  fetchReceptionistIntake,
  fetchReceptionistPatients,
  getCachedReceptionistPatients,
  ReceptionistMedicalHistoryBadge,
  ReceptionistPhoneLink,
  type ReceptionistIntakeResponse,
  type ReceptionistPatientRecord,
} from "./receptionist-shared";

export function ReceptionistPatientFilesFromSearchParams() {
  const searchParams = useSearchParams();
  const patientId = (searchParams.get("patientId") ?? "").trim();
  return <ReceptionistPatientFilesPage key={patientId || "empty"} patientId={patientId} />;
}

export function ReceptionistPatientFilesPage({ patientId }: { patientId: string }) {
  const { locale, t } = useI18n();
  const copy = t.receptionist;
  const chartCopy = t.doctor.chart;
  const normalizedId = patientId.trim();

  const [patient, setPatient] = useState<ReceptionistPatientRecord | null>(() => {
    if (!normalizedId) return null;
    return (
      getCachedReceptionistPatients()?.find(
        (p) => (p.patientId || p.id) === normalizedId
      ) ?? null
    );
  });
  const [intakeData, setIntakeData] = useState<ReceptionistIntakeResponse | null>(null);
  const [intakeLoading, setIntakeLoading] = useState(() => Boolean(normalizedId));

  useEffect(() => {
    if (!normalizedId || patient) return;
    let active = true;
    void fetchReceptionistPatients()
      .then((list) => {
        if (!active) return;
        const found = list.find((p) => (p.patientId || p.id) === normalizedId) ?? null;
        if (found) {
          setPatient(found);
        }
      })
      .catch(() => {
        // Fallback header remains active when directory lookup fails.
      });
    return () => {
      active = false;
    };
  }, [normalizedId, patient]);

  useEffect(() => {
    if (!normalizedId) {
      return;
    }
    let active = true;
    fetchReceptionistIntake({ patientId: normalizedId })
      .then((res) => {
        if (!active) return;
        setIntakeData(res);
      })
      .catch(() => {
        if (!active) return;
        setIntakeData(null);
      })
      .finally(() => {
        if (active) setIntakeLoading(false);
      });
    return () => {
      active = false;
    };
  }, [normalizedId]);

  const intake = patient?.intakeStatus;
  const allergies = intake?.allergies ?? [];
  const conditions = intake?.conditions ?? [];
  const medications = intake?.medications?.trim() ?? "";

  return (
    <DashboardMotionRoot>
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: DASHBOARD_EASE }}
        className="w-full space-y-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {copy.patientFilesTitle}
            </h1>
            <p className="text-sm text-muted-foreground sm:text-base [overflow-wrap:anywhere]">
              {interpolate(copy.patientFilesSubtitle, {
                email: patient?.name || copy.patientsTitle,
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {normalizedId && (
              <Link
                href={`/receptionist/billing?patientId=${encodeURIComponent(normalizedId)}`}
                prefetch
                className={buttonVariants({
                  variant: "outline",
                  className: "min-h-11 gap-2 shrink-0",
                })}
              >
                <CreditCard aria-hidden="true" className="size-4" />
                <span>{copy.openBillingBtn}</span>
              </Link>
            )}
            <Link
              href="/receptionist/patients"
              prefetch
              className={buttonVariants({
                variant: "outline",
                className: "min-h-11 gap-2 shrink-0",
              })}
            >
              <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
              <span>{copy.backToPatients}</span>
            </Link>
          </div>
        </div>

        {patient && (
          <Card className="border-border bg-card shadow-xs">
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    {chartCopy.patientHeaderTitle}
                  </span>
                  <CardTitle className="text-xl sm:text-2xl [overflow-wrap:anywhere]">
                    {patient.name}
                  </CardTitle>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <ReceptionistMedicalHistoryBadge alert={intake} />
                  {intake?.hasIntake && (
                    <Badge
                      variant={intake.consentSigned ? "success" : "secondary"}
                      className="gap-1.5 px-3 py-1 text-xs font-semibold"
                    >
                      <ShieldCheck aria-hidden="true" className="size-3.5" />
                      {intake.consentSigned
                        ? chartCopy.consentSignedBadge
                        : chartCopy.consentPendingBadge}
                    </Badge>
                  )}
                  {patient.hasAccount ? (
                    <Badge variant="success" className="gap-1.5 px-3 py-1 text-xs font-semibold">
                      <UserCheck aria-hidden="true" className="size-3.5" />
                      {copy.registeredBadge}
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="gap-1.5 px-3 py-1 text-xs font-semibold">
                      <UserRound aria-hidden="true" className="size-3.5" />
                      {copy.guestBadge}
                    </Badge>
                  )}
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="flex min-w-0 items-start gap-2.5 rounded-xl bg-muted/40 p-3">
                  <Mail aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-primary" />
                  <div className="min-w-0">
                    <span className="block text-xs text-muted-foreground">
                      {copy.patientEmailTitle}
                    </span>
                    <span className="block text-sm font-medium text-foreground [overflow-wrap:anywhere]">
                      {patient.email}
                    </span>
                  </div>
                </div>

                <div className="flex min-w-0 items-start gap-2.5 rounded-xl bg-muted/40 p-3">
                  <div className="min-w-0">
                    <span className="block text-xs text-muted-foreground">
                      {copy.patientPhoneTitle}
                    </span>
                    {patient.phone ? (
                      <ReceptionistPhoneLink phone={patient.phone} className="px-0" />
                    ) : (
                      <span className="block text-sm font-medium text-foreground">—</span>
                    )}
                  </div>
                </div>

                <div className="flex min-w-0 items-start gap-2.5 rounded-xl bg-muted/40 p-3">
                  <CreditCard
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-brand-primary"
                  />
                  <div className="min-w-0">
                    <span className="block text-xs text-muted-foreground">
                      {copy.unpaidSummaryLabel}
                    </span>
                    <span className="block text-sm font-semibold tabular-nums text-foreground">
                      {formatEgp(patient.unpaidBalanceEgp, locale, copy.currencyEgp)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-3 border-t border-border/70 pt-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Stethoscope aria-hidden="true" className="size-4 text-brand-primary" />
                  <span>{chartCopy.intakeAlertsTitle}</span>
                </div>

                {!intake?.hasIntake ? (
                  <p className="rounded-xl bg-muted/40 p-3.5 text-sm text-muted-foreground">
                    {chartCopy.noIntakeOnFile}
                  </p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1.5 rounded-xl border border-border/70 bg-background/60 p-3.5">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                        {allergies.length > 0 && (
                          <AlertTriangle
                            aria-hidden="true"
                            className="size-3.5 text-brand-primary"
                          />
                        )}
                        {copy.allergiesLabel}
                      </span>
                      {allergies.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {allergies.map((allergy) => (
                            <Badge
                              key={allergy}
                              variant="outline"
                              className="border-brand-border bg-accent text-xs font-medium text-accent-foreground"
                            >
                              {allergy}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">{chartCopy.noneReported}</p>
                      )}
                    </div>

                    <div className="space-y-1.5 rounded-xl border border-border/70 bg-background/60 p-3.5">
                      <span className="block text-xs font-semibold text-muted-foreground">
                        {copy.conditionsLabel}
                      </span>
                      {conditions.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {conditions.map((condition) => (
                            <Badge key={condition} variant="secondary" className="text-xs font-medium">
                              {condition}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">{chartCopy.noneReported}</p>
                      )}
                    </div>

                    <div className="space-y-1.5 rounded-xl border border-border/70 bg-background/60 p-3.5">
                      <span className="block text-xs font-semibold text-muted-foreground">
                        {copy.medicationsLabel}
                      </span>
                      <p className="text-sm text-foreground [overflow-wrap:anywhere]">
                        {medications || (
                          <span className="text-muted-foreground">{chartCopy.noneReported}</span>
                        )}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {!normalizedId ? (
          <Alert>
            <AlertDescription>{copy.patientsEmpty}</AlertDescription>
          </Alert>
        ) : intakeLoading ? (
          <Skeleton
            label={copy.loading}
            className="h-80 w-full rounded-2xl border border-border"
          />
        ) : (
          <ReceptionistIntakeWizard
            key={intakeData?.patientId || normalizedId}
            patientId={intakeData?.patientId || normalizedId}
            patientName={intakeData?.patientName || patient?.name}
            initialIntakeForm={intakeData?.intakeForm ?? null}
            hasAccount={intakeData?.hasAccount ?? patient?.hasAccount ?? false}
            insuranceSectionEnabled={intakeData?.insuranceSectionEnabled ?? true}
            onSaved={(saved) => {
              setIntakeData((prev) =>
                prev ? { ...prev, intakeForm: saved } : prev
              );
              const filteredConditions = saved.conditions.filter((c) => c !== NONE_REPORTED);
              const filteredAllergies = saved.allergies.filter((a) => a !== NO_KNOWN_ALLERGIES);
              setPatient((prev) =>
                prev
                  ? {
                      ...prev,
                      intakeStatus: {
                        ...prev.intakeStatus,
                        hasIntake: true,
                        consentSigned: saved.consentSigned,
                        hasMedicalAlert:
                          filteredConditions.length > 0 || filteredAllergies.length > 0,
                        conditions: filteredConditions,
                        allergies: filteredAllergies,
                        medications: saved.medications,
                        receptionConfirmed: saved.receptionConfirmed,
                        receptionConfirmedAt: saved.receptionConfirmedAt,
                        receptionConfirmedByName: saved.receptionConfirmedByName,
                        updatedAt: saved.updatedAt,
                        lastUpdatedByRole: saved.lastUpdatedByRole,
                        lastUpdatedByName: saved.lastUpdatedByName,
                        receptionistNotes: saved.receptionistNotes,
                      },
                    }
                  : prev
              );
            }}
          />
        )}
      </motion.div>
    </DashboardMotionRoot>
  );
}
