"use client";

import { Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { MotionConfig, motion } from "motion/react";
import {
  Calendar,
  CalendarCheck2,
  Clock,
  CreditCard,
  FileText,
  Pill,
  Printer,
  Receipt,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Wallet,
} from "lucide-react";
import { useSession } from "@/data/use-session";
import { hydrateClinicData, hydratePatientData } from "@/data/clinic-repository";
import { useClinic } from "@/data/use-clinic";
import { useI18n } from "@/i18n/locale-provider";
import { interpolate } from "@/i18n/format";
import { localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import { findNextActivePatientAppointment } from "@/lib/clinic-view-filters";
import type { PatientInvoice, VisitCareSummary } from "@/data/mock/catalog";
import { cn } from "@/lib/utils";

import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";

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

function useNextConsultationDetails(patientEmail: string) {
  const clinic = useClinic();
  const { locale } = useI18n();
  const nextAppointment = useMemo(
    () => findNextActivePatientAppointment(clinic.appointments, patientEmail),
    [clinic.appointments, patientEmail]
  );
  const nextDoctor = nextAppointment
    ? clinic.doctors.find((d) => d.id === nextAppointment.doctorId)
    : undefined;
  const nextDoctorName = nextDoctor
    ? localizedDoctor(nextDoctor, locale).name
    : "Dr. Clinician";
  return { nextAppointment, nextDoctorName };
}

function ConsultationAwareEmptyCard({
  hasConsultation,
  emptyIcon,
  title,
  description,
  viewAppointmentLabel,
}: {
  hasConsultation: boolean;
  emptyIcon: ReactNode;
  title: string;
  description: string;
  viewAppointmentLabel: string;
}) {
  return (
    <Card className="border-border bg-card p-8 text-center text-muted-foreground">
      {hasConsultation ? (
        <CalendarCheck2 aria-hidden="true" className="mx-auto mb-3 size-10 text-brand-primary opacity-75" />
      ) : (
        emptyIcon
      )}
      <p className="text-base font-semibold text-foreground">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-xs sm:text-sm">{description}</p>
      {hasConsultation && (
        <Link
          href="/patient/appointments"
          className={buttonVariants({
            variant: "outline",
            className: "mx-auto mt-4 min-h-11 w-fit self-center rounded-xl px-4 text-xs font-semibold",
          })}
        >
          {viewAppointmentLabel}
        </Link>
      )}
    </Card>
  );
}

export function PatientCareView() {
  const session = useSession();
  const { signedInEmail, name } = session;
  const clinic = useClinic();
  const { locale, formatDate, formatTime, t } = useI18n();

  const patientEmail = signedInEmail || "mariam.a@example.com";
  const normalizedPatientEmail = patientEmail.trim().toLowerCase();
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

  const visitSummaries = useMemo(() => {
    return [...clinic.visitSummaries]
      .filter((s) => s.patientEmail.toLowerCase() === normalizedPatientEmail)
      .sort((a, b) => b.visitDate.localeCompare(a.visitDate));
  }, [clinic.visitSummaries, normalizedPatientEmail]);

  const isHydratingCare =
    Boolean(signedInEmail) &&
    careLoadedForEmail !== normalizedPatientEmail &&
    visitSummaries.length === 0;
  const { nextAppointment, nextDoctorName } = useNextConsultationDetails(patientEmail);

  const safeVisitDateLabel = (visitDate: string, opts: Intl.DateTimeFormatOptions) => {
    return /^\d{4}-\d{2}-\d{2}$/.test(visitDate) ? formatDate(visitDate, opts) : visitDate;
  };

  // Active visit selected for printable e-Prescription modal
  const [activePrescriptionVisit, setActivePrescriptionVisit] = useState<VisitCareSummary | null>(null);
  const activePrescriptionDoctor = activePrescriptionVisit
    ? clinic.doctors.find((d) => d.id === activePrescriptionVisit.doctorId)
    : undefined;

  // Interactive recovery checklist tracking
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
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="space-y-2"
        >
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {t.patient.care.title}
          </h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            {t.patient.care.subtitle}
          </p>
        </motion.div>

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
              const serviceTitle = service ? localizedService(service, locale).title : t.patient.overview.careDefaultDone;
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
                            {interpolate(t.patient.care.visitSummaryBadge, { id: visit.id.slice(-6).toUpperCase() })}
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
                            {linkedAppointment && /^\d{2}:\d{2}$/.test(linkedAppointment.time)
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

      {/* Printable Clinical Prescription Dialog */}
      <Dialog
        open={Boolean(activePrescriptionVisit)}
        onOpenChange={(open) => !open && setActivePrescriptionVisit(null)}
      >
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto overflow-x-hidden min-w-0 w-full">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Printer className="size-5 text-brand-primary" />
              {t.patient.care.rxModalTitle}
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm">
              {t.patient.care.rxModalDesc}
            </DialogDescription>
          </DialogHeader>

          {activePrescriptionVisit && (
            <div className="space-y-5 py-2 min-w-0">
              {/* Clinic Letterhead */}
              <div className="border-b border-border pb-4 flex flex-col sm:flex-row justify-between items-start gap-2 min-w-0">
                <div>
                  <h3 className="font-bold text-base text-foreground tracking-tight">
                    {t.brand.name}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {t.patient.care.rxClinicTagline}
                  </p>
                  <p className="text-[11px] text-muted-foreground break-words">
                    {t.patient.care.rxClinicAddress}
                  </p>
                </div>
                <Badge variant="outline" className="text-xs font-mono shrink-0">
                  RX-{activePrescriptionVisit.id.slice(-6).toUpperCase()}
                </Badge>
              </div>

              {/* Patient & Doctor metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-muted/30 p-3 rounded-lg">
                <div>
                  <span className="text-muted-foreground block">{t.patient.care.patientNameLabel}</span>
                  <span className="font-semibold text-foreground">{patientDisplayName}</span>
                  <span className="text-[11px] text-muted-foreground block">{patientEmail}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">{t.patient.care.attendingDoctorLabel}</span>
                  <span className="font-semibold text-foreground">
                    {activePrescriptionDoctor ? localizedDoctor(activePrescriptionDoctor, locale).name : t.admin.unknownDoctor}
                  </span>
                  <span className="text-[11px] text-muted-foreground block">
                    {interpolate(t.patient.care.issueDateLabel, {
                      date: safeVisitDateLabel(activePrescriptionVisit.visitDate, shortDateOpts),
                    })}
                  </span>
                </div>
              </div>

              {/* Rx Items Table */}
              <div className="space-y-2 min-w-0">
                <span className="font-bold text-sm text-foreground flex items-center gap-1.5">
                  <span className="text-brand-primary font-serif italic text-base">℞</span>
                  {t.patient.care.rxFormulationsHeading}
                </span>
                <Table className="w-full">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="whitespace-normal">{t.patient.care.colMedication}</TableHead>
                      <TableHead className="whitespace-normal">{t.patient.care.colDosage}</TableHead>
                      <TableHead className="whitespace-normal">{t.patient.care.colFrequency}</TableHead>
                      <TableHead className="whitespace-nowrap">{t.patient.care.colDuration}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {activePrescriptionVisit.prescriptions.map((rx) => (
                      <TableRow key={rx.id}>
                        <TableCell className="font-medium text-foreground whitespace-normal break-words align-top min-w-[130px]">
                          <div>
                            <span className="font-semibold">{rx.medication}</span>
                            <span className="block text-[11px] text-muted-foreground italic break-words">
                              {rx.instructions}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-normal break-words align-top">{rx.dosage}</TableCell>
                        <TableCell className="whitespace-normal break-words align-top">{rx.frequency}</TableCell>
                        <TableCell className="whitespace-nowrap align-top">
                          {interpolate(t.patient.care.daysValue, { days: rx.durationDays })}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Digital Signature & Seal */}
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pt-2 border-t border-border text-xs min-w-0">
                <div className="text-muted-foreground space-y-0.5 break-words">
                  <span className="font-semibold text-foreground block">{t.patient.care.clinicianVerification}</span>
                  <span className="break-words">{t.patient.care.licensedBy}</span>
                  <span className="block text-[10px] font-mono break-all">{t.patient.care.verificationHash}</span>
                </div>
                <div className="shrink-0 sm:text-end">
                  <Badge variant="success" className="text-xs">
                    {t.patient.care.digitalSealValid}
                  </Badge>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setActivePrescriptionVisit(null)}
            >
              {t.patient.care.closeBtn}
            </Button>
            <Button
              type="button"
              variant="accent"
              onClick={handlePrint}
              className="font-semibold"
            >
              <Printer className="size-4 me-1.5" />
              {t.patient.care.printModalBtn}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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
  const session = useSession();
  const { signedInEmail, name } = session;
  const clinic = useClinic();
  const { locale, formatDate, formatTime, t } = useI18n();
  const searchParams = useSearchParams();

  const patientEmail = signedInEmail || "mariam.a@example.com";
  const normalizedPatientEmail = patientEmail.trim().toLowerCase();
  const patientDisplayName = name || t.patient.nav.defaultUserName;

  useEffect(() => {
    if (!signedInEmail) return;
    void hydratePatientData(signedInEmail);
  }, [signedInEmail]);

  const invoices = clinic.getPatientInvoices(patientEmail);
  const { nextAppointment, nextDoctorName } = useNextConsultationDetails(patientEmail);
  const isHydratingBilling =
    Boolean(signedInEmail) &&
    !clinic.hydratedPatientEmails[normalizedPatientEmail] &&
    invoices.length === 0;

  // Auto-open pay modal if query param ?pay=1 is present
  const defaultPayableInvoice = useMemo(() => {
    return invoices.find((inv) => inv.status === "balance_due") || invoices[0];
  }, [invoices]);

  // Checkout modal state (auto-opens if ?pay=1 is present)
  const [checkoutInvoice, setCheckoutInvoice] = useState<PatientInvoice | null>(() => {
    if (searchParams.get("pay") === "1" && defaultPayableInvoice?.status === "balance_due") {
      return defaultPayableInvoice;
    }
    return null;
  });
  const [paymentMethod, setPaymentMethod] = useState<"card" | "mobile_wallet">("card");
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);

  // Mock checkout input state
  const [cardNumber, setCardNumber] = useState("•••• •••• •••• 4242");
  const [cardExpiry, setCardExpiry] = useState("12/28");
  const [cardCvv, setCardCvv] = useState("789");
  const [mobileWalletNumber, setMobileWalletNumber] = useState("+20 10 1234 5678");

  // Official receipt modal state
  const [receiptInvoice, setReceiptInvoice] = useState<PatientInvoice | null>(null);

  // Summary KPIs
  const kpis = useMemo(() => {
    const totalBilled = invoices.reduce((sum, inv) => sum + inv.totalFeeEgp, 0);
    const paidToDate = invoices.reduce((sum, inv) => sum + inv.paidAmountEgp, 0);
    const remainingBalance = invoices.reduce((sum, inv) => sum + inv.balanceEgp, 0);
    const nextInstallment = invoices.find((inv) => inv.nextInstallmentDate)?.nextInstallmentDate;

    return {
      totalBilled,
      paidToDate,
      remainingBalance,
      nextInstallment,
    };
  }, [invoices]);

  // Handle Checkout submission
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
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="space-y-2"
      >
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {t.patient.billing.title}
        </h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          {t.patient.billing.subtitle}
        </p>
      </motion.div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Total Billed */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0.03, ease: "easeOut" }}
          whileHover={{ y: -3 }}
          className="h-full"
        >
          <Card className="h-full border-border bg-card shadow-xs transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-md">
            <CardContent className="p-4 sm:p-5">
              <span className="text-xs text-muted-foreground uppercase font-medium">
                {t.patient.billing.totalBilledTitle}
              </span>
              <div className="text-2xl font-bold text-foreground mt-1 tabular-nums">
                {kpis.totalBilled} {t.patient.overview.currencyEgp}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {t.patient.billing.totalBilledDesc}
              </p>
            </CardContent>
          </Card>
        </motion.div>

        {/* Paid to Date */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0.06, ease: "easeOut" }}
          whileHover={{ y: -3 }}
          className="h-full"
        >
          <Card className="h-full border-border bg-card shadow-xs transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-md">
            <CardContent className="p-4 sm:p-5">
              <span className="text-xs text-muted-foreground uppercase font-medium">
                {t.patient.billing.paidToDateTitle}
              </span>
              <div className="text-2xl font-bold text-brand-primary mt-1 tabular-nums">
                {kpis.paidToDate} {t.patient.overview.currencyEgp}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {t.patient.billing.paidToDateDesc}
              </p>
            </CardContent>
          </Card>
        </motion.div>

        {/* Balance Due */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0.09, ease: "easeOut" }}
          whileHover={{ y: -3 }}
          className="h-full"
        >
          <Card className="h-full border-border bg-card shadow-xs transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-md">
            <CardContent className="p-4 sm:p-5">
              <span className="text-xs text-muted-foreground uppercase font-medium">
                {t.patient.billing.remainingBalanceTitle}
              </span>
              <div className={cn("text-2xl font-bold mt-1 tabular-nums", kpis.remainingBalance > 0 ? "text-destructive" : "text-foreground")}>
                {kpis.remainingBalance} {t.patient.overview.currencyEgp}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {kpis.remainingBalance > 0 ? t.patient.billing.paymentPendingNote : t.patient.billing.accountsCurrentNote}
              </p>
            </CardContent>
          </Card>
        </motion.div>

        {/* Next Installment */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0.12, ease: "easeOut" }}
          whileHover={{ y: -3 }}
          className="h-full"
        >
          <Card className="h-full border-border bg-card shadow-xs transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-md">
            <CardContent className="p-4 sm:p-5">
              <span className="text-xs text-muted-foreground uppercase font-medium">
                {t.patient.billing.nextInstallmentTitle}
              </span>
              <div className="text-lg font-bold text-foreground mt-1 truncate tabular-nums">
                {kpis.nextInstallment ? formatDate(kpis.nextInstallment, shortDateOpts) : t.patient.billing.noneDue}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {t.patient.billing.phasedBillingNote}
              </p>
            </CardContent>
          </Card>
        </motion.div>
      </div>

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
          const isPaid = inv.status === "paid";
          const isVoid = inv.status === "void";
          const doctor = clinic.doctors.find((d) => d.id === inv.doctorId);
          const doctorName = doctor ? localizedDoctor(doctor, locale).name : t.brand.name;

          return (
            <motion.div
              key={inv.id}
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
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-base sm:text-lg font-bold text-foreground">
                        {interpolate(t.patient.billing.invoiceNumber, { id: inv.id.replace("inv-", "").toUpperCase() })}
                      </span>
                      {isPaid ? (
                        <Badge variant="success" className="text-xs font-semibold">
                          {t.patient.billing.statusPaid} ✓
                        </Badge>
                      ) : isVoid ? (
                        <Badge variant="secondary" className="text-xs font-semibold">
                          {t.status.void}
                        </Badge>
                      ) : (
                        <Badge variant="destructive" className="text-xs font-semibold">
                          {t.patient.billing.statusBalanceDue} ({inv.balanceEgp} {t.patient.overview.currencyEgp})
                        </Badge>
                      )}
                    </div>
                    <CardDescription className="text-xs flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span>
                        {interpolate(t.patient.billing.issuedOn, { date: formatDate(inv.issuedDate, shortDateOpts) })}
                      </span>
                      <span>•</span>
                      <span>{interpolate(t.patient.billing.attendingPrefix, { name: doctorName })}</span>
                      {inv.receiptNumber && (
                        <>
                          <span>•</span>
                          <span className="font-mono text-brand-primary">
                            {interpolate(t.patient.billing.receiptPrefix, { number: inv.receiptNumber })}
                          </span>
                        </>
                      )}
                    </CardDescription>
                  </div>

                  <div className="flex items-center gap-2">
                    {isPaid ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setReceiptInvoice(inv)}
                        className="min-h-11 font-medium"
                      >
                        <Receipt className="size-3.5 me-1.5" />
                        {t.patient.billing.downloadReceipt}
                      </Button>
                    ) : isVoid ? null : (
                      <Button
                        variant="accent"
                        size="sm"
                        onClick={() => setCheckoutInvoice(inv)}
                        className="min-h-11 font-semibold"
                      >
                        <CreditCard className="size-3.5 me-1.5" />
                        {interpolate(t.patient.billing.payNowBtn, { amount: inv.balanceEgp })}
                      </Button>
                    )}
                  </div>
                </div>
              </CardHeader>

              <CardContent className="pt-4 space-y-4">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.patient.billing.itemDescription}</TableHead>
                      <TableHead className="w-[120px]">{t.patient.billing.itemTooth}</TableHead>
                      <TableHead className="text-end w-[150px]">{t.patient.billing.itemFee}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {inv.items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-medium text-foreground">
                          {item.procedure}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {item.tooth || t.patient.billing.generalArch}
                        </TableCell>
                        <TableCell className="text-end font-semibold tabular-nums text-foreground">
                          {item.feeEgp} {t.patient.overview.currencyEgp}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={2} className="font-semibold text-foreground">
                        {t.patient.billing.total}
                      </TableCell>
                      <TableCell className="text-end font-bold tabular-nums text-foreground">
                        {inv.totalFeeEgp} {t.patient.overview.currencyEgp}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell colSpan={2} className="text-muted-foreground">
                        {t.patient.billing.paid}
                      </TableCell>
                      <TableCell className="text-end text-brand-primary font-medium tabular-nums">
                        {inv.paidAmountEgp} {t.patient.overview.currencyEgp}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell colSpan={2} className="font-bold text-foreground">
                        {t.patient.billing.balanceDue}
                      </TableCell>
                      <TableCell className={cn("text-end font-bold text-base tabular-nums", inv.balanceEgp > 0 ? "text-destructive" : "text-brand-primary")}>
                        {inv.balanceEgp} {t.patient.overview.currencyEgp}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>

                {inv.nextInstallmentDate && inv.balanceEgp > 0 && (
                  <div className="flex items-center gap-2 rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
                    <Calendar className="size-4 text-brand-primary shrink-0" />
                    <span>
                      {interpolate(t.patient.billing.installmentNote, {
                        date: formatDate(inv.nextInstallmentDate, shortDateOpts),
                      })}
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>
            </motion.div>
          );
        })
        )}
      </div>

      {/* Pay Now Checkout Dialog */}
      <Dialog
        open={Boolean(checkoutInvoice)}
        onOpenChange={(open) => !open && setCheckoutInvoice(null)}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CreditCard className="size-5 text-brand-primary" />
              {t.patient.billing.checkoutTitle}
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm">
              {checkoutInvoice
                ? interpolate(t.patient.billing.checkoutDesc, {
                    id: checkoutInvoice.id.replace("inv-", "").toUpperCase(),
                  })
                : ""}
            </DialogDescription>
          </DialogHeader>

          {checkoutInvoice && (
            <div className="space-y-5 py-2">
              {/* Balance Summary Box */}
              <div className="flex items-center justify-between rounded-xl bg-brand-subtle p-4">
                <div>
                  <span className="text-xs text-muted-foreground block">
                    {t.patient.billing.amountOutstanding}
                  </span>
                  <span className="text-2xl font-bold text-foreground">
                    {checkoutInvoice.balanceEgp} {t.patient.overview.currencyEgp}
                  </span>
                </div>
                <Badge variant="outline" className="text-xs">
                  {t.patient.billing.instantSettlement}
                </Badge>
              </div>

              {/* Payment Method Selector */}
              <div className="space-y-3">
                <span id="patient-payment-method-label" className="block text-xs sm:text-sm font-semibold text-foreground">
                  {t.patient.billing.selectPaymentMethod}
                </span>
                <RadioGroup
                  aria-labelledby="patient-payment-method-label"
                  value={paymentMethod}
                  onValueChange={(val) => setPaymentMethod(val as typeof paymentMethod)}
                  className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                >
                  {/* Credit / Debit Card */}
                  <Label
                    htmlFor="pay-card"
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-lg p-3 text-xs sm:text-sm cursor-pointer transition-colors",
                      paymentMethod === "card"
                        ? "bg-primary/5 ring-2 ring-primary font-semibold text-foreground"
                        : "bg-muted/40 text-muted-foreground hover:bg-muted/70"
                    )}
                  >
                    <RadioGroupItem value="card" id="pay-card" />
                    <CreditCard className="size-4 shrink-0 text-brand-primary" />
                    <span>{t.patient.billing.cardOptionLabel}</span>
                  </Label>

                  {/* Local Mobile Wallet */}
                  <Label
                    htmlFor="pay-wallet"
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-lg p-3 text-xs sm:text-sm cursor-pointer transition-colors",
                      paymentMethod === "mobile_wallet"
                        ? "bg-primary/5 ring-2 ring-primary font-semibold text-foreground"
                        : "bg-muted/40 text-muted-foreground hover:bg-muted/70"
                    )}
                  >
                    <RadioGroupItem value="mobile_wallet" id="pay-wallet" />
                    <Wallet className="size-4 shrink-0 text-brand-primary" />
                    <span>{t.patient.billing.walletOptionLabel}</span>
                  </Label>
                </RadioGroup>
              </div>

              {/* Dynamic Mock Inputs */}
              {paymentMethod === "card" && (
                <div className="space-y-3 rounded-xl bg-muted/20 p-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="checkout-card" className="text-xs">{t.patient.billing.cardNumberLabel}</Label>
                    <Input
                      id="checkout-card"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value)}
                      placeholder="•••• •••• •••• 4242"
                      className="bg-background text-xs font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="checkout-expiry" className="text-xs">{t.patient.billing.expiryLabel}</Label>
                      <Input
                        id="checkout-expiry"
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(e.target.value)}
                        placeholder="MM/YY"
                        className="bg-background text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="checkout-cvv" className="text-xs">{t.patient.billing.cvvLabel}</Label>
                      <Input
                        id="checkout-cvv"
                        value={cardCvv}
                        onChange={(e) => setCardCvv(e.target.value)}
                        placeholder="123"
                        type="password"
                        className="bg-background text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {paymentMethod === "mobile_wallet" && (
                <div className="space-y-2 rounded-xl bg-muted/20 p-4">
                  <Label htmlFor="checkout-mobile" className="text-xs">
                    {t.patient.billing.walletNumberLabel}
                  </Label>
                  <Input
                    id="checkout-mobile"
                    value={mobileWalletNumber}
                    onChange={(e) => setMobileWalletNumber(e.target.value)}
                    placeholder="+20 10 1234 5678"
                    className="bg-background text-xs font-mono"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    {t.patient.billing.walletHint}
                  </p>
                </div>
              )}

              <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                <ShieldCheck className="size-4 text-brand-primary shrink-0" />
                <span>{t.patient.billing.tlsNotice}</span>
              </div>
            </div>
          )}

          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCheckoutInvoice(null)}
              disabled={isProcessingPayment}
            >
              {t.patient.billing.cancelBtn}
            </Button>
            <Button
              type="button"
              variant="accent"
              onClick={handleCompletePayment}
              disabled={isProcessingPayment}
              className="font-semibold"
            >
              {isProcessingPayment ? (
                <span className="flex items-center gap-2">
                  <Sparkles className="size-4 animate-spin" />
                  {t.patient.billing.processingBtn}
                </span>
              ) : (
                interpolate(t.patient.billing.completePaymentBtn, {
                  amount: checkoutInvoice?.balanceEgp ?? 0,
                })
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Official Payment Receipt Modal */}
      <Dialog
        open={Boolean(receiptInvoice)}
        onOpenChange={(open) => !open && setReceiptInvoice(null)}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Receipt className="size-5 text-brand-primary" />
              {t.patient.billing.paymentSuccess}
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm">
              {receiptInvoice &&
                interpolate(t.patient.billing.receipt, {
                  number: receiptInvoice.receiptNumber || "RCPT-DEMO",
                })}
            </DialogDescription>
          </DialogHeader>

          {receiptInvoice && (
            <div className="space-y-4 py-2">
              {/* Receipt Clinic Header */}
              <div className="border-b border-border pb-3 flex justify-between items-start">
                <div>
                  <h3 className="font-bold text-sm text-foreground">
                    {t.brand.name}
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    {t.patient.billing.registrySubtitle}
                  </p>
                </div>
                <Badge variant="success" className="text-xs">
                  {t.patient.billing.paidInFullBadge}
                </Badge>
              </div>

              {/* Receipt Metadata */}
              <div className="grid grid-cols-2 gap-3 text-xs bg-muted/30 p-3 rounded-lg">
                <div>
                  <span className="text-muted-foreground block">{t.patient.care.patientNameLabel}</span>
                  <span className="font-semibold text-foreground">{patientDisplayName}</span>
                  <span className="text-[11px] text-muted-foreground block">{patientEmail}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">{t.patient.billing.settlementDetails}</span>
                  <span className="font-semibold text-foreground">
                    {interpolate(t.patient.billing.methodLine, {
                      method:
                        receiptInvoice.paymentMethod === "card"
                          ? t.patient.billing.cardOptionLabel
                          : receiptInvoice.paymentMethod === "mobile_wallet"
                            ? t.patient.billing.walletOptionLabel
                            : receiptInvoice.paymentMethod?.toUpperCase() || "ONLINE",
                    })}
                  </span>
                  <span className="text-[11px] text-muted-foreground block">
                    {formatDate(receiptInvoice.paidAt ? receiptInvoice.paidAt.slice(0, 10) : "2026-10-18", shortDateOpts)}
                  </span>
                </div>
              </div>

              {/* Itemized Paid Breakdown */}
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t.patient.billing.colProcedure}</TableHead>
                    <TableHead className="text-end">{t.patient.billing.colAmountPaid}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {receiptInvoice.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-medium">{item.procedure}</TableCell>
                      <TableCell className="text-end font-semibold">
                        {item.feeEgp} {t.patient.overview.currencyEgp}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell className="font-bold text-foreground">
                      {t.patient.billing.totalPaidSettlement}
                    </TableCell>
                    <TableCell className="text-end font-bold text-brand-primary text-base">
                      {receiptInvoice.totalFeeEgp} {t.patient.overview.currencyEgp}
                    </TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </div>
          )}

          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setReceiptInvoice(null)}
            >
              {t.patient.care.closeBtn}
            </Button>
            <Button
              type="button"
              variant="accent"
              onClick={handlePrintReceipt}
              className="font-semibold"
            >
              <Printer className="size-4 me-1.5" />
              {t.patient.billing.printReceiptBtn}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
