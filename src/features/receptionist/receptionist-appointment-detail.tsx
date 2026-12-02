"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck2,
  ClipboardCheck,
  Clock,
  CreditCard,
  Mail,
  Receipt,
  RefreshCw,
  Stethoscope,
} from "lucide-react";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import {
  useHydrationSafeNow,
  type ClinicAlertSummary,
} from "@/components/shared/clinic-big-calendar";
import { getEffectiveAppointmentStatus } from "@/lib/appointment-transitions";
import { DASHBOARD_EASE, DashboardMotionRoot } from "@/components/shared/dashboard-motion";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { Appointment, PatientIntakeForm, PatientInvoice } from "@/data/clinic-contracts";
import { localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import { useClinic } from "@/data/use-clinic";
import { errorKeyFrom } from "@/i18n/errors";
import { formatCairoTimestamp, formatEgp, interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { NO_KNOWN_ALLERGIES, NONE_REPORTED } from "@/lib/intake-constants";
import { formatInvoiceShortId } from "@/lib/utils";
import { DeskRescheduleDialog } from "./receptionist-booking-dialog";
import { ReceptionistIntakeWizard } from "./receptionist-intake-wizard";
import {
  confirmReceptionistAttendance,
  fetchReceptionistAppointmentDetail,
  ReceptionistConfirmationBadge,
  ReceptionistMedicalAlertSummary,
  ReceptionistMedicalHistoryBadge,
  ReceptionistPhoneLink,
  ReceptionistStatusBadge,
  ReceptionistVisitActions,
  transitionReceptionistAppointment,
} from "./receptionist-shared";

export function ReceptionistAppointmentDetail({ id }: { id: string }) {
  const { locale, formatDate, formatTime, t } = useI18n();
  const { mounted, now } = useHydrationSafeNow();
  const nowMs = now.getTime();
  const copy = t.receptionist;
  const clinic = useClinic();

  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const [alert, setAlert] = useState<ClinicAlertSummary | undefined>(undefined);
  const [patientId, setPatientId] = useState<string>("");
  const [invoices, setInvoices] = useState<PatientInvoice[]>([]);
  const [intakeForm, setIntakeForm] = useState<PatientIntakeForm | null>(null);
  const [hasAccount, setHasAccount] = useState(true);
  const [insuranceSectionEnabled, setInsuranceSectionEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [notFoundError, setNotFoundError] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [updating, setUpdating] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);

  const loadDetail = async () => {
    setLoading(true);
    setErrorMsg("");
    setNotFoundError(false);
    try {
      const data = await fetchReceptionistAppointmentDetail(id);
      setAppointment(data.appointment);
      setAlert(data.alert);
      setPatientId(data.patientId ?? `guest-${id}`);
      setInvoices(data.invoices);
      setIntakeForm(data.intakeForm ?? null);
      setHasAccount(data.hasAccount ?? true);
      setInsuranceSectionEnabled(data.insuranceSectionEnabled ?? true);
    } catch (err) {
      const key = errorKeyFrom(err, "submit_failed");
      if (key === "appointment_not_found") {
        setNotFoundError(true);
      } else {
        setErrorMsg(t.errors[key] || copy.loadFailed);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetchReceptionistAppointmentDetail(id)
      .then((data) => {
        if (!active) return;
        setAppointment(data.appointment);
        setAlert(data.alert);
        setPatientId(data.patientId ?? `guest-${id}`);
        setInvoices(data.invoices);
        setIntakeForm(data.intakeForm ?? null);
        setHasAccount(data.hasAccount ?? true);
        setInsuranceSectionEnabled(data.insuranceSectionEnabled ?? true);
        setErrorMsg("");
        setNotFoundError(false);
      })
      .catch((err) => {
        if (!active) return;
        const key = errorKeyFrom(err, "submit_failed");
        if (key === "appointment_not_found") {
          setNotFoundError(true);
        } else {
          setErrorMsg(t.errors[key] || copy.loadFailed);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [copy.loadFailed, id, t.errors]);

  const serviceInfo = useMemo(() => {
    if (!appointment) return { title: "", durationMinutes: 45 };
    const srv = clinic.services.find((s) => s.id === appointment.serviceId);
    return {
      title: srv ? localizedService(srv, locale).title : appointment.serviceId,
      durationMinutes: srv?.durationMinutes ?? 45,
    };
  }, [appointment, clinic.services, locale]);

  const doctorName = useMemo(() => {
    if (!appointment) return "";
    const doc = clinic.doctors.find((d) => d.id === appointment.doctorId);
    return doc ? localizedDoctor(doc, locale).name : appointment.doctorId;
  }, [appointment, clinic.doctors, locale]);

  const formatTimestamp = (iso?: string) => {
    if (!iso) return copy.notRecordedYet;
    return formatCairoTimestamp(iso, locale);
  };

  const handleTransition = async (
    nextStatus: "checked_in" | "confirmed" | "completed" | "no_show" | "cancelled"
  ) => {
    if (!appointment) return;
    setErrorMsg("");
    setUpdating(true);
    try {
      const updated = await transitionReceptionistAppointment(appointment.id, nextStatus);
      setAppointment(updated);
    } catch (err) {
      const key = errorKeyFrom(err, "invalid_transition");
      setErrorMsg(t.errors[key] || copy.statusUpdateFailed);
    } finally {
      setUpdating(false);
    }
  };

  const handleConfirmAttendance = async () => {
    if (!appointment) return;
    setErrorMsg("");
    setUpdating(true);
    try {
      const updated = await confirmReceptionistAttendance(appointment.id);
      setAppointment(updated);
    } catch (err) {
      const key = errorKeyFrom(err, "invalid_transition");
      setErrorMsg(t.errors[key] || copy.statusUpdateFailed);
    } finally {
      setUpdating(false);
    }
  };

  if (loading) {
    return (
      <div role="status" aria-live="polite" aria-busy="true" className="w-full space-y-6">
        <span className="sr-only">{copy.loading}</span>
        <div aria-hidden="true" className="space-y-3 border-b border-border pb-5">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <div aria-hidden="true" className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-56 rounded-2xl border border-border" />
          <Skeleton className="h-56 rounded-2xl border border-border" />
        </div>
        <Skeleton aria-hidden="true" className="h-44 rounded-2xl border border-border" />
      </div>
    );
  }

  if (notFoundError || (!appointment && !errorMsg)) {
    return (
      <div className="w-full space-y-6">
        <Link
          href="/receptionist/history"
          className={buttonVariants({
            variant: "outline",
            size: "sm",
            className: "min-h-11 rounded-xl px-3.5 text-xs font-semibold",
          })}
        >
          <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
          <span>{copy.backToHistory}</span>
        </Link>
        <Card className="rounded-2xl border border-border bg-card p-10 text-center">
          <Clock aria-hidden="true" className="mx-auto mb-3 size-10 text-muted-foreground/60" />
          <p className="text-sm font-medium text-foreground">{copy.appointmentNotFound}</p>
        </Card>
      </div>
    );
  }

  if (!appointment) {
    return (
      <div className="w-full space-y-6">
        <Link
          href="/receptionist/history"
          className={buttonVariants({
            variant: "outline",
            size: "sm",
            className: "min-h-11 rounded-xl px-3.5 text-xs font-semibold",
          })}
        >
          <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
          <span>{copy.backToHistory}</span>
        </Link>
        <AlertErrorWithEverything
          description={errorMsg || copy.loadFailed}
          onRetry={loadDetail}
          retryLabel={copy.retry}
        />
      </div>
    );
  }

  const canReschedule = appointment.status === "confirmed";
  const resolvedPatientId = patientId || `guest-${appointment.id}`;

  return (
    <DashboardMotionRoot>
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: DASHBOARD_EASE }}
      className="w-full space-y-6"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/receptionist/history"
          className={buttonVariants({
            variant: "outline",
            size: "sm",
            className: "min-h-11 rounded-xl px-3.5 text-xs font-semibold",
          })}
        >
          <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
          <span>{copy.backToHistory}</span>
        </Link>
        <Link
          href={`/receptionist/billing?patientId=${encodeURIComponent(resolvedPatientId)}`}
          className={buttonVariants({
            variant: "ghost",
            size: "sm",
            className: "min-h-11 rounded-xl px-3.5 text-xs font-semibold",
          })}
        >
          <CreditCard aria-hidden="true" className="size-4" />
          <span>{copy.openBillingForPatient}</span>
        </Link>
      </div>

      <header className="flex flex-col gap-4 border-b border-border pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 space-y-2">
          <p className="eyebrow">{copy.appointmentDetailsEyebrow}</p>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              {appointment.patientName}
            </h1>
            <ReceptionistStatusBadge
              status={
                mounted
                  ? getEffectiveAppointmentStatus(appointment, nowMs, serviceInfo.durationMinutes)
                  : appointment.status
              }
            />
            <ReceptionistConfirmationBadge attendanceConfirmed={appointment.attendanceConfirmed} />
            <ReceptionistMedicalHistoryBadge alert={alert} />
            {appointment.reasonCategory === "checkup" && (
              <Badge
                variant="outline"
                className="border-sky-500/40 bg-sky-500/12 text-xs text-sky-900 dark:text-sky-200"
              >
                <CalendarCheck2 aria-hidden="true" className="size-3.5" />
                {t.checkups.badge}
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">{copy.appointmentDetailsSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canReschedule && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setRescheduleOpen(true)}
              className="min-h-11 rounded-xl px-3.5 text-xs font-semibold"
            >
              <RefreshCw aria-hidden="true" className="me-1.5 size-4" />
              {copy.rescheduleBtn}
            </Button>
          )}
          <ReceptionistVisitActions
            appointment={appointment}
            updating={updating}
            onTransition={handleTransition}
            onConfirmAttendance={handleConfirmAttendance}
          />
        </div>
      </header>

      {errorMsg && (
        <AlertErrorWithEverything
          description={errorMsg}
          onRetry={loadDetail}
          onDismiss={() => setErrorMsg("")}
          retryLabel={copy.retry}
          dismissLabel={copy.dismiss}
        />
      )}

      {(appointment.status === "confirmed" || appointment.status === "checked_in") &&
        !alert?.receptionConfirmed && (
          <Alert className="border-brand-border bg-accent/60 text-foreground">
            <ClipboardCheck aria-hidden="true" className="size-4 text-brand-primary" />
            <AlertDescription className="text-xs font-medium sm:text-sm">
              {copy.medicalHistoryPreVisitReminder}
            </AlertDescription>
          </Alert>
        )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="rounded-2xl border border-border bg-card shadow-xs">
          <CardHeader className="border-b border-border pb-3">
            <CardTitle className="text-base font-semibold">{copy.visitInfoTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 p-5">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {copy.selectServiceLabel}
                </dt>
                <dd className="mt-1 text-sm font-semibold text-primary">
                  {serviceInfo.title} (
                  {interpolate(copy.durationMins, { count: serviceInfo.durationMinutes })})
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {copy.selectDoctorLabel}
                </dt>
                <dd className="mt-1 flex items-center gap-1.5 text-sm text-foreground">
                  <Stethoscope aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  <span>{doctorName}</span>
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {t.history.colDateTime}
                </dt>
                <dd className="mt-1 text-sm tabular-nums text-foreground">
                  {formatDate(appointment.date, {
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}{" "}
                  · {formatTime(appointment.time)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {copy.categoryLabel}
                </dt>
                <dd className="mt-1 text-sm text-foreground">
                  {appointment.reasonCategory === "checkup"
                    ? t.checkups.badge
                    : t.history.regularVisit}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {copy.patientEmailTitle}
                </dt>
                <dd className="mt-1 flex items-center gap-1.5 text-sm text-foreground [overflow-wrap:anywhere]">
                  <Mail aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  <span>{appointment.email}</span>
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {copy.patientPhoneTitle}
                </dt>
                <dd className="mt-1">
                  <ReceptionistPhoneLink phone={appointment.phone} />
                </dd>
              </div>
            </dl>

            {appointment.note && (
              <div className="rounded-xl border border-border/70 bg-muted/25 p-3 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">{copy.patientNoteLabel}: </span>
                <span>{appointment.note}</span>
              </div>
            )}

            <ReceptionistMedicalAlertSummary alert={alert} />
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-border bg-card shadow-xs">
          <CardHeader className="border-b border-border pb-3">
            <CardTitle className="text-base font-semibold">{copy.timestampsTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 p-5">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {copy.checkedInAtLabel}
                </dt>
                <dd className="mt-1 text-sm tabular-nums text-foreground">
                  {formatTimestamp(appointment.checkedInAt)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {copy.startedAtLabel}
                </dt>
                <dd className="mt-1 text-sm tabular-nums text-foreground">
                  {formatTimestamp(appointment.startedAt)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {copy.completedAtLabel}
                </dt>
                <dd className="mt-1 text-sm tabular-nums text-foreground">
                  {formatTimestamp(appointment.completedAt)}
                </dd>
              </div>
              {appointment.calendarSynced && (
                <div className="min-w-0">
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {copy.clinicTimeNote}
                  </dt>
                  <dd className="mt-1 text-sm text-foreground">
                    <Badge variant="success" className="text-xs">
                      {copy.calendarSyncedBadge}
                    </Badge>
                  </dd>
                </div>
              )}
            </dl>
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-2xl border border-border bg-card shadow-xs">
        <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border pb-3">
          <CardTitle className="text-base font-semibold">{copy.linkedInvoicesTitle}</CardTitle>
        </CardHeader>
        <CardContent className="p-5">
          {invoices.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center">
              <Receipt aria-hidden="true" className="mx-auto mb-2 size-8 text-muted-foreground/60" />
              <p className="text-xs text-muted-foreground">{copy.noLinkedInvoices}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {invoices.map((inv) => {
                const total = inv.totalFeeEgp || inv.balanceEgp + inv.paidAmountEgp;
                return (
                  <div
                    key={inv.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/60 p-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-foreground">
                          {interpolate(copy.invoiceNumber, {
                            id: formatInvoiceShortId(inv.id, 6),
                          })}
                        </span>
                        <Badge
                          variant={
                            inv.status === "paid"
                              ? "success"
                              : inv.status === "balance_due"
                              ? "destructive"
                              : "secondary"
                          }
                          className="text-xs font-semibold"
                        >
                          {inv.status === "paid"
                            ? copy.statusPaid
                            : inv.status === "balance_due"
                            ? copy.statusBalanceDue
                            : copy.statusVoid}
                        </Badge>
                      </div>
                      <p className="text-xs tabular-nums text-muted-foreground">
                        {formatEgp(total, locale, copy.currencyEgp)}
                        {inv.receiptNumber ? ` · ${inv.receiptNumber}` : ""}
                      </p>
                    </div>
                    <Link
                      href={`/receptionist/billing/${encodeURIComponent(inv.id)}`}
                      className={buttonVariants({
                        variant: "outline",
                        size: "sm",
                        className: "min-h-11 rounded-xl px-3.5 text-xs font-semibold",
                      })}
                    >
                      <span>{copy.viewDetails}</span>
                      <ArrowRight aria-hidden="true" className="size-3.5 rtl:rotate-180" />
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <ReceptionistIntakeWizard
        key={resolvedPatientId || appointment.id}
        appointmentId={appointment.id}
        patientId={resolvedPatientId}
        patientName={appointment.patientName}
        initialIntakeForm={intakeForm}
        hasAccount={hasAccount}
        insuranceSectionEnabled={insuranceSectionEnabled}
        onSaved={(saved) => {
          setIntakeForm(saved);
          const filteredConditions = saved.conditions.filter((c) => c !== NONE_REPORTED);
          const filteredAllergies = saved.allergies.filter((a) => a !== NO_KNOWN_ALLERGIES);
          setAlert((prev) => ({
            ...prev,
            hasIntake: true,
            consentSigned: saved.consentSigned,
            hasMedicalAlert: filteredConditions.length > 0 || filteredAllergies.length > 0,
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
          }));
        }}
      />

      <DeskRescheduleDialog
        appointment={rescheduleOpen ? appointment : null}
        serviceTitle={serviceInfo.title}
        onOpenChange={setRescheduleOpen}
        onRescheduled={(updated) => setAppointment(updated)}
      />
    </motion.div>
    </DashboardMotionRoot>
  );
}

export default ReceptionistAppointmentDetail;
