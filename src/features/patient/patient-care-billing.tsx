"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { MotionConfig, motion } from "motion/react";
import {
  Clock,
  FileText,
  Pill,
  Printer,
  Receipt,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { hydrateClinicData, hydratePatientData } from "@/data/clinic-repository";
import type { PatientInvoice, VisitCareSummary } from "@/data/clinic-contracts";
import { localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import { useClinic } from "@/data/use-clinic";
import { useSession } from "@/data/use-session";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { findNextActivePatientAppointment } from "@/lib/clinic-view-filters";
import { cn } from "@/lib/utils";
import { PatientCheckoutDialog, PatientReceiptDialog } from "./patient-billing-dialogs";
import { PatientBillingKpiGrid } from "./patient-billing-kpis";
import {
  ConsultationAwareEmptyCard,
  PatientSectionHeader,
  useResolvedConsultationDetails,
} from "./patient-consultation-shared";
import {
  computePatientBillingKpis,
  findDefaultPayableInvoice,
  formatVisitSummaryShortId,
  getPatientVisitSummaries,
  isHhmmTimeString,
  isIsoDateString,
  resolvePatientEmail,
} from "./patient-helpers";
import { PatientInvoiceCard } from "./patient-invoice-card";
import { PrescriptionPrintDialog } from "./patient-prescription-dialog";

const defaultDateOpts: Intl.DateTimeFormatOptions = {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
};

const shortDateOpts: Intl.DateTimeFormatOptions = {
  month: "short",
  day: "numeric",
  year: "numeric",
};

// ============================================================================
// Workflow #5: Part A — PatientCareView
// ============================================================================

export function PatientCareView() {
  const { signedInEmail, name } = useSession();
  const clinic = useClinic();
  const { locale, formatDate, formatTime, t } = useI18n();

  const { email: patientEmail, normalizedEmail: normalizedPatientEmail } =
    resolvePatientEmail(signedInEmail);
  const patientDisplayName = name || t.patient.nav.defaultUserName;

  const [careLoadedForEmail, setCareLoadedForEmail] = useState<string | null>(null);

  useEffect(() => {
    if (!signedInEmail) return;
    const targetEmail = signedInEmail.trim().toLowerCase();
    let active = true;
    void Promise.all([hydrateClinicData(), hydratePatientData(targetEmail)]).finally(() => {
      if (active) setCareLoadedForEmail(targetEmail);
    });
    return () => {
      active = false;
    };
  }, [signedInEmail]);

  const visitSummaries = useMemo(
    () => getPatientVisitSummaries(clinic.visitSummaries, normalizedPatientEmail),
    [clinic.visitSummaries, normalizedPatientEmail]
  );

  const isHydratingCare =
    Boolean(signedInEmail) &&
    careLoadedForEmail !== normalizedPatientEmail &&
    visitSummaries.length === 0;

  const nextAppointment = useMemo(
    () => findNextActivePatientAppointment(clinic.appointments, patientEmail),
    [clinic.appointments, patientEmail]
  );
  const { doctorName: nextDoctorName } = useResolvedConsultationDetails(nextAppointment);

  const safeVisitDateLabel = (visitDate: string, opts: Intl.DateTimeFormatOptions) =>
    isIsoDateString(visitDate) ? formatDate(visitDate, opts) : visitDate;

  const [activePrescriptionVisit, setActivePrescriptionVisit] = useState<VisitCareSummary | null>(null);
  const activePrescriptionDoctor = activePrescriptionVisit
    ? clinic.doctors.find((d) => d.id === activePrescriptionVisit.doctorId)
    : undefined;

  const [checkedRules, setCheckedRules] = useState<Record<string, boolean>>({});
  const toggleRule = (ruleKey: string) => {
    setCheckedRules((prev) => ({ ...prev, [ruleKey]: !prev[ruleKey] }));
  };

  const handlePrint = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="w-full space-y-8">
        <PatientSectionHeader
          title={t.patient.care.title}
          subtitle={t.patient.care.subtitle}
        />

        {isHydratingCare ? (
          <Skeleton label={t.system.loading} className="h-24 w-full rounded-2xl border border-border" />
        ) : visitSummaries.length === 0 ? (
          <ConsultationAwareEmptyCard
            hasConsultation={Boolean(nextAppointment)}
            emptyIcon={<Stethoscope aria-hidden="true" className="mx-auto mb-3 size-10 text-brand-primary opacity-60" />}
            title={nextAppointment ? t.patient.care.consultationBookedTitle : t.patient.care.emptyTitle}
            description={
              nextAppointment
                ? interpolate(t.patient.care.consultationBookedDesc, {
                    doctor: nextDoctorName,
                    date: formatDate(nextAppointment.date, shortDateOpts),
                    time: formatTime(nextAppointment.time),
                  })
                : t.patient.care.emptyDesc
            }
            viewAppointmentLabel={t.patient.treatment.viewAppointmentCta}
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            {visitSummaries.map((visit, index) => {
              const doctor = clinic.doctors.find((d) => d.id === visit.doctorId);
              const localizedDoc = doctor ? localizedDoctor(doctor, locale) : null;
              const doctorLabel = localizedDoc
                ? `${localizedDoc.name} (${localizedDoc.specialty})`
                : t.admin.unknownDoctor;
              const service = clinic.services.find((s) => s.id === visit.serviceId);
              const serviceTitle = service
                ? localizedService(service, locale).title
                : t.patient.overview.careDefaultDone;
              const linkedAppointment = visit.appointmentId
                ? clinic.appointments.find((a) => a.id === visit.appointmentId)
                : undefined;

              const postOpRules = visit.postOpInstructions ?? [];
              const prescriptions = visit.prescriptions ?? [];
              const hasPrescriptions = prescriptions.length > 0;

              return (
                <motion.div
                  key={visit.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.22,
                    delay: Math.min(index * 0.05, 0.18),
                    ease: "easeOut",
                  }}
                  whileHover={{ y: -3 }}
                >
                  <Card className="border-border bg-card shadow-xs overflow-hidden transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-md">
                    <CardHeader className="bg-muted/30 border-b border-border pb-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="text-xs font-semibold">
                              {interpolate(t.patient.care.visitSummaryBadge, {
                                id: formatVisitSummaryShortId(visit.id),
                              })}
                            </Badge>
                            <Badge variant="success" className="text-xs">
                              {t.patient.care.completedVisitBadge}
                            </Badge>
                          </div>
                          <CardTitle className="text-lg sm:text-xl font-bold pt-1 break-words">
                            {serviceTitle}
                          </CardTitle>
                          <CardDescription className="text-xs sm:text-sm flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span>
                              {safeVisitDateLabel(visit.visitDate, defaultDateOpts)}
                              {linkedAppointment && isHhmmTimeString(linkedAppointment.time)
                                ? ` · ${formatTime(linkedAppointment.time)}`
                                : ""}
                            </span>
                            <span>•</span>
                            <span className="font-medium text-foreground">
                              {interpolate(t.patient.care.doctorSigned, { name: doctorLabel })}
                            </span>
                          </CardDescription>
                        </div>

                        {hasPrescriptions && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setActivePrescriptionVisit(visit)}
                            className="min-h-11 font-medium"
                          >
                            <Printer className="size-3.5 me-1.5" />
                            {t.patient.care.printSummary}
                          </Button>
                        )}
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-6 pt-5">
                      {/* What Was Done */}
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                          <FileText className="size-4 text-brand-primary" />
                          <span>{t.patient.care.whatWasDone}</span>
                        </div>
                        <div className="rounded-xl bg-muted/40 p-4 text-xs sm:text-sm leading-relaxed text-foreground whitespace-pre-wrap break-words">
                          {visit.whatWasDone}
                        </div>
                      </div>

                      {postOpRules.length > 0 && (
                        <>
                          <Separator />

                          {/* Post-Op Instructions Checklist */}
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                                <ShieldCheck className="size-4 text-brand-primary" />
                                <span>{t.patient.care.postOpRules}</span>
                              </div>
                              <span className="text-xs text-muted-foreground">
                                {t.patient.care.checkOffHint}
                              </span>
                            </div>

                            <div className="space-y-2">
                              {postOpRules.map((rule, idx) => {
                                const ruleKey = `${visit.id}-rule-${idx}`;
                                const isChecked = Boolean(checkedRules[ruleKey]);

                                return (
                                  <motion.div key={ruleKey} whileTap={{ scale: 0.99 }}>
                                    <Label
                                      htmlFor={ruleKey}
                                      className={cn(
                                        "min-h-11 w-full text-start flex items-start gap-3 rounded-lg p-3 text-xs sm:text-sm font-normal leading-snug transition-colors cursor-pointer",
                                        isChecked
                                          ? "bg-muted/20 text-muted-foreground line-through"
                                          : "bg-muted/40 text-foreground hover:bg-muted/70"
                                      )}
                                    >
                                      <Checkbox
                                        id={ruleKey}
                                        checked={isChecked}
                                        onCheckedChange={() => toggleRule(ruleKey)}
                                        className="mt-0.5"
                                      />
                                      <span className="min-w-0 leading-snug break-words">{rule}</span>
                                    </Label>
                                  </motion.div>
                                );
                              })}
                            </div>
                          </div>
                        </>
                      )}

                      <Separator />

                      {/* e-Prescriptions */}
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                            <Pill className="size-4 text-brand-primary" />
                            <span>{t.patient.care.prescriptions}</span>
                          </div>
                          {hasPrescriptions && (
                            <Badge variant="secondary" className="text-xs">
                              {interpolate(t.patient.care.activeRxBadge, { count: prescriptions.length })}
                            </Badge>
                          )}
                        </div>

                        {hasPrescriptions ? (
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {prescriptions.map((rx) => (
                              <div
                                key={rx.id}
                                className="rounded-xl bg-muted/40 p-4 space-y-2 transition-colors hover:bg-muted/55 min-w-0"
                              >
                                <div className="flex items-start justify-between gap-2 min-w-0">
                                  <span className="min-w-0 font-bold text-sm text-foreground break-words">
                                    {rx.medication}
                                  </span>
                                  <Badge variant="outline" className="text-xs shrink-0">
                                    {interpolate(t.patient.care.duration, { days: rx.durationDays })}
                                  </Badge>
                                </div>
                                <div className="space-y-1 text-xs text-muted-foreground">
                                  <p className="text-foreground break-words">
                                    <strong>{interpolate(t.patient.care.dosage, { dosage: rx.dosage })}</strong> •{" "}
                                    {interpolate(t.patient.care.frequency, { frequency: rx.frequency })}
                                  </p>
                                  <p className="italic text-muted-foreground pt-0.5 break-words">
                                    {interpolate(t.patient.care.instructions, { instructions: rx.instructions })}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="rounded-lg bg-muted/20 p-4 text-center text-xs text-muted-foreground">
                            {t.patient.care.noRxRequired}
                          </div>
                        )}
                      </div>
                    </CardContent>

                    <CardFooter className="bg-muted/20 border-t border-border py-3 px-6 flex justify-between items-center text-xs text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <Clock className="size-3.5" />
                        {t.patient.care.chartArchivedNote}
                      </span>
                      {hasPrescriptions && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setActivePrescriptionVisit(visit)}
                          className="min-h-11 text-xs font-semibold text-brand-primary hover:text-brand-hover"
                        >
                          {t.patient.care.printRxBtn}
                        </Button>
                      )}
                    </CardFooter>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        )}

        <PrescriptionPrintDialog
          visit={activePrescriptionVisit}
          doctor={activePrescriptionDoctor}
          patientDisplayName={patientDisplayName}
          patientEmail={patientEmail}
          visitDateLabel={
            activePrescriptionVisit
              ? safeVisitDateLabel(activePrescriptionVisit.visitDate, shortDateOpts)
              : ""
          }
          onClose={() => setActivePrescriptionVisit(null)}
          onPrint={handlePrint}
        />
      </div>
    </MotionConfig>
  );
}

// ============================================================================
// Workflow #5: Part B — PatientBillingView
// ============================================================================

function BillingLoadingFallback() {
  const { t } = useI18n();
  return (
    <Skeleton label={t.patient.billing.loading} className="h-24 w-full rounded-2xl border border-border" />
  );
}

export function PatientBillingView() {
  return (
    <MotionConfig reducedMotion="user">
      <Suspense fallback={<BillingLoadingFallback />}>
        <PatientBillingViewContent />
      </Suspense>
    </MotionConfig>
  );
}

function PatientBillingViewContent() {
  const { signedInEmail, name } = useSession();
  const clinic = useClinic();
  const { locale, formatDate, formatTime, t } = useI18n();
  const searchParams = useSearchParams();

  const { email: patientEmail, normalizedEmail: normalizedPatientEmail } =
    resolvePatientEmail(signedInEmail);
  const patientDisplayName = name || t.patient.nav.defaultUserName;

  useEffect(() => {
    if (!signedInEmail) return;
    void hydratePatientData(signedInEmail);
  }, [signedInEmail]);

  const invoices = clinic.getPatientInvoices(patientEmail);
  const nextAppointment = useMemo(
    () => findNextActivePatientAppointment(clinic.appointments, patientEmail),
    [clinic.appointments, patientEmail]
  );
  const { doctorName: nextDoctorName } = useResolvedConsultationDetails(nextAppointment);
  const isHydratingBilling =
    Boolean(signedInEmail) &&
    !clinic.hydratedPatientEmails[normalizedPatientEmail] &&
    invoices.length === 0;

  const defaultPayableInvoice = useMemo(
    () => findDefaultPayableInvoice(invoices),
    [invoices]
  );

  const [checkoutInvoice, setCheckoutInvoice] = useState<PatientInvoice | null>(() => {
    if (searchParams.get("pay") === "1" && defaultPayableInvoice?.status === "balance_due") {
      return defaultPayableInvoice;
    }
    return null;
  });
  const [paymentMethod, setPaymentMethod] = useState<"card" | "mobile_wallet">("card");
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [receiptInvoice, setReceiptInvoice] = useState<PatientInvoice | null>(null);

  const kpis = useMemo(() => computePatientBillingKpis(invoices), [invoices]);

  const handleCompletePayment = async () => {
    if (!checkoutInvoice) return;
    setIsProcessingPayment(true);
    try {
      const updated = await clinic.payPatientInvoice(checkoutInvoice.id, paymentMethod, patientEmail);
      setCheckoutInvoice(null);
      setReceiptInvoice(updated);
    } catch (err) {
      console.error("Payment error:", err);
    } finally {
      setIsProcessingPayment(false);
    }
  };

  const handlePrintReceipt = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  if (isHydratingBilling) {
    return <BillingLoadingFallback />;
  }

  return (
    <div className="w-full space-y-8">
      <PatientSectionHeader
        title={t.patient.billing.title}
        subtitle={t.patient.billing.subtitle}
      />

      <PatientBillingKpiGrid
        totalBilled={kpis.totalBilled}
        paidToDate={kpis.paidToDate}
        remainingBalance={kpis.remainingBalance}
        nextInstallment={kpis.nextInstallment}
      />

      {/* Invoices List */}
      <div className="space-y-6">
        <h2 className="text-lg font-semibold text-foreground">
          {t.patient.billing.itemizedHeading}
        </h2>

        {invoices.length === 0 ? (
          <ConsultationAwareEmptyCard
            hasConsultation={Boolean(nextAppointment)}
            emptyIcon={<Receipt aria-hidden="true" className="mx-auto mb-3 size-10 text-brand-primary opacity-60" />}
            title={nextAppointment ? t.patient.billing.consultationBookedTitle : t.patient.billing.emptyTitle}
            description={
              nextAppointment
                ? interpolate(t.patient.billing.consultationBookedDesc, {
                    doctor: nextDoctorName,
                    date: formatDate(nextAppointment.date, shortDateOpts),
                    time: formatTime(nextAppointment.time),
                  })
                : t.patient.billing.emptyDesc
            }
            viewAppointmentLabel={t.patient.treatment.viewAppointmentCta}
          />
        ) : (
          invoices.map((inv, index) => {
            const doctor = clinic.doctors.find((d) => d.id === inv.doctorId);
            const doctorName = doctor ? localizedDoctor(doctor, locale).name : t.brand.name;

            return (
              <PatientInvoiceCard
                key={inv.id}
                invoice={inv}
                doctorName={doctorName}
                index={index}
                onSelectReceipt={setReceiptInvoice}
                onSelectPay={setCheckoutInvoice}
              />
            );
          })
        )}
      </div>

      <PatientCheckoutDialog
        invoice={checkoutInvoice}
        paymentMethod={paymentMethod}
        onPaymentMethodChange={setPaymentMethod}
        isProcessing={isProcessingPayment}
        onClose={() => setCheckoutInvoice(null)}
        onSubmit={() => void handleCompletePayment()}
      />

      <PatientReceiptDialog
        invoice={receiptInvoice}
        patientDisplayName={patientDisplayName}
        patientEmail={patientEmail}
        onClose={() => setReceiptInvoice(null)}
        onPrint={handlePrintReceipt}
      />
    </div>
  );
}
