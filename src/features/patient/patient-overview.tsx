"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  AlertTriangle,
  CalendarCheck2,
  CalendarPlus,
  CheckCircle2,
  Clock,
  ArrowRight,
  Stethoscope,
  CreditCard,
  FileCheck2,
  FileWarning,
  RefreshCw,
  Sparkles,
  ShieldCheck,
  ChevronRight,
  ExternalLink,
} from "lucide-react";
import { useSession } from "@/data/use-session";
import { hydrateAppointments, hydratePatientData } from "@/data/clinic-repository";
import { useClinic } from "@/data/use-clinic";
import { formatEgp, interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import {
  findLatestMissedPatientAppointment,
  findNextActivePatientAppointment,
} from "@/lib/clinic-view-filters";
import { ClinicError } from "@/data/clinic-repository";
import { apiJson } from "@/lib/client-api";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { CancelAppointmentDialog } from "@/components/shared/cancel-appointment-dialog";
import { useHydrationSafeNow } from "@/components/shared/clinic-big-calendar";
import { HistoryLink } from "@/components/shared/history-link";
import { PatientGoogleCalendarBanner } from "./patient-google-banner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";

const BOOKING_TOAST_DURATION_MS = 6000;

type BookingSuccessToast = {
  id: string;
  date: string;
  time: string;
};

function getDoctorInitials(name: string): string {
  const cleaned = name.replace(/^(?:Dr\.?|د\.?)\s+/i, "").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return cleaned.slice(0, 2).toUpperCase() || "DR";
}

function PatientOverviewContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signedInEmail, name } = useSession();
  const clinic = useClinic();
  const { locale, formatDate, formatTime, t } = useI18n();
  const { mounted, now } = useHydrationSafeNow();
  const nowMs = now.getTime();

  const [bookingSuccess, setBookingSuccess] = useState<BookingSuccessToast | null>(null);
  const [syncingCalendar, setSyncingCalendar] = useState(false);
  const [calendarError, setCalendarError] = useState("");
  const [confirmingAttendance, setConfirmingAttendance] = useState(false);
  const [attendanceError, setAttendanceError] = useState("");
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelPolicyBlocked, setCancelPolicyBlocked] = useState(false);
  const [remainingHoursNotice, setRemainingHoursNotice] = useState(0);

  const email = signedInEmail || "mariam.a@example.com";
  const normalizedEmail = email.trim().toLowerCase();

  useEffect(() => {
    if (!signedInEmail) return;
    void hydratePatientData(signedInEmail);
  }, [signedInEmail]);

  useEffect(() => {
    const booked = searchParams.get("booked");
    const bookedId = searchParams.get("bookedId");
    const bookedDate = searchParams.get("bookedDate");
    const bookedTime = searchParams.get("bookedTime");
    if (booked !== "1" || !bookedId || !bookedDate || !bookedTime) return;
    const frame = requestAnimationFrame(() => {
      setBookingSuccess({ id: bookedId, date: bookedDate, time: bookedTime });
    });
    void hydrateAppointments();
    router.replace("/patient/overview", { scroll: false });
    return () => cancelAnimationFrame(frame);
  }, [searchParams, router]);

  useEffect(() => {
    if (!bookingSuccess) return;
    const timer = window.setTimeout(() => {
      setBookingSuccess(null);
    }, BOOKING_TOAST_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [bookingSuccess]);

  const isHydrating = Boolean(signedInEmail) && !clinic.hydratedPatientEmails[normalizedEmail];
  const dateOpts: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric", year: "numeric" };
  const shortDateOpts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" };

  // Patient appointments
  const nextAppointment = useMemo(
    () => findNextActivePatientAppointment(clinic.appointments, email, mounted ? nowMs : 0),
    [clinic.appointments, email, mounted, nowMs]
  );

  const missedAppointment = useMemo(
    () => (mounted ? findLatestMissedPatientAppointment(clinic.appointments, email, nowMs) : null),
    [clinic.appointments, email, mounted, nowMs]
  );
  const showMissedAlert =
    Boolean(missedAppointment) &&
    (missedAppointment?.status === "confirmed" || !nextAppointment);
  const missedService = missedAppointment
    ? clinic.services.find((s) => s.id === missedAppointment.serviceId)
    : null;
  const missedDoctor = missedAppointment
    ? clinic.doctors.find((d) => d.id === missedAppointment.doctorId)
    : null;

  // Only one solid (accent) button on the page: when attendance is pending, Confirm takes that role.
  const isNextConfirmedStatus = nextAppointment?.status === "confirmed";
  const needsConfirmation = isNextConfirmedStatus && !nextAppointment.attendanceConfirmed;
  const confirmPolicy = isNextConfirmedStatus ? clinic.canConfirmAttendance(nextAppointment) : null;

  // Intake Form
  const intakeForm = clinic.getPatientIntakeForm(email);

  // Treatment Plan
  const treatmentPlan = clinic.findPatientTreatmentPlan(email);

  // Care Summaries
  const visitSummaries = clinic.getPatientVisitSummaries(email);
  const latestVisit = visitSummaries[0];

  // Invoices
  const invoices = clinic.getPatientInvoices(email);
  const outstandingInvoices = invoices.filter((inv) => inv.status === "balance_due");
  const totalBalanceDue = outstandingInvoices.reduce((sum, inv) => sum + inv.balanceEgp, 0);

  // Hygiene Recall Date
  const lastCleaningDate = clinic.getLastCleaningDate(email);

  const service = nextAppointment ? clinic.services.find((s) => s.id === nextAppointment.serviceId) : null;
  const doctor = nextAppointment ? clinic.doctors.find((d) => d.id === nextAppointment.doctorId) : null;
  const localizedDoc = doctor ? localizedDoctor(doctor, locale) : null;

  const serviceTitle = service ? localizedService(service, locale).title : "General Consultation";
  const doctorName = localizedDoc?.name ?? "Dr. Clinician";
  const doctorSpecialty = localizedDoc?.specialty ?? "General Dentistry";
  const doctorImage = localizedDoc?.image;

  const handleConfirmAttendance = async () => {
    if (!nextAppointment) return;
    setAttendanceError("");
    setConfirmingAttendance(true);
    try {
      await clinic.confirmAppointmentAttendance(nextAppointment.id);
    } catch (err) {
      if (err instanceof ClinicError && err.code === "confirmation_window_closed") {
        setAttendanceError(
          interpolate(t.patient.overview.confirmWindowLocked, {
            hours: clinic.attendanceConfirmWindowHours,
          })
        );
      } else {
        setAttendanceError(t.patient.overview.confirmFailed);
      }
    } finally {
      setConfirmingAttendance(false);
    }
  };

  const handleSyncGoogleCalendar = async () => {
    if (!nextAppointment) return;
    setCalendarError("");
    setSyncingCalendar(true);
    try {
      const data = await apiJson<{
        synced?: boolean;
        eventId?: string | null;
        templateUrl?: string;
      }>("/api/google/calendar", {
        method: "POST",
        body: JSON.stringify({
          appointmentId: nextAppointment.id,
          title: `Dental Care - ${serviceTitle}`,
          description: `Appointment with ${doctorName} at BlueHaven Dental.`,
          date: nextAppointment.date,
          time: nextAppointment.time,
          durationMinutes: service?.durationMinutes ?? 45,
          doctorName: doctor?.name,
        }),
      });
      if (data.synced) {
        await clinic.markAppointmentCalendarSynced(
          nextAppointment.id,
          data.eventId ?? undefined
        );
      } else if (data.templateUrl) {
        window.open(data.templateUrl, "_blank", "noopener,noreferrer");
      }
    } catch {
      setCalendarError(t.patient.overview.googleSyncError);
    } finally {
      setSyncingCalendar(false);
    }
  };

  const handleCancelClick = () => {
    if (!nextAppointment) return;
    const { allowed, hoursRemaining } = clinic.canCancelAppointment(nextAppointment);
    setRemainingHoursNotice(hoursRemaining);
    if (!allowed) {
      setCancelPolicyBlocked(true);
    } else {
      setCancelPolicyBlocked(false);
    }
    setCancelDialogOpen(true);
  };

  const handleConfirmCancel = async () => {
    if (!nextAppointment) return;
    await clinic.cancelAppointment(nextAppointment.id);
    setTimeout(() => {
      setCancelDialogOpen(false);
    }, 400);
  };

  // Treatment Plan Progress
  const approvedPhasesCount = treatmentPlan
    ? treatmentPlan.phases.filter((p) => p.scheduledAppointmentId).length
    : 0;
  const planProgressPercent =
    treatmentPlan && treatmentPlan.phases.length > 0
      ? treatmentPlan.status === "approved"
        ? Math.max(35, Math.round((approvedPhasesCount / treatmentPlan.phases.length) * 100))
        : 15
      : 0;

  return (
    <MotionConfig reducedMotion="user">
      <div className="w-full space-y-6">
        {/* Welcome Header */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-foreground">
              {interpolate(t.patient.nav.welcome, { name: name || t.patient.nav.defaultUserName })}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {t.patient.nav.subtitle}
            </p>
          </div>
          <div className="mt-3 sm:mt-0 flex flex-wrap items-center gap-3">
            <HistoryLink href="/patient/history" label={t.history.linkLabel} />
            <Link
              href="/patient/appointments?book=1"
              className={buttonVariants({
                variant: nextAppointment || showMissedAlert ? "outline" : "accent",
                className: "min-h-11 shadow-sm rounded-xl px-4 font-semibold transition-transform active:scale-[0.98]",
              })}
            >
              <CalendarPlus className="size-4 me-2" />
              {t.patient.overview.bookAppointmentCta}
            </Link>
          </div>
        </motion.div>

        <AnimatePresence initial={false}>
          {bookingSuccess && (
            <motion.div
              key={`booking-success-${bookingSuccess.id}`}
              initial={{ opacity: 0, height: 0, y: -6 }}
              animate={{ opacity: 1, height: "auto", y: 0 }}
              exit={{ opacity: 0, height: 0, y: -6 }}
              transition={{ duration: 0.28, ease: "easeOut" }}
              className="overflow-hidden"
            >
              <aside
                role="status"
                aria-live="polite"
                aria-label={t.patient.booking.confirmedSuccess}
                className="relative overflow-hidden flex items-center justify-between gap-3 rounded-3xl border border-primary/40 bg-brand-subtle p-5 text-foreground"
              >
                <div className="flex items-center gap-3">
                  <CheckCircle2 aria-hidden="true" className="size-6 shrink-0 text-primary" />
                  <div>
                    <p className="font-bold text-sm">
                      {t.patient.booking.bookedToastTitle}
                    </p>
                    <p className="text-xs text-foreground/85">
                      {interpolate(t.patient.booking.bookedToastMeta, {
                        date: formatDate(bookingSuccess.date, { weekday: "short", month: "short", day: "numeric" }),
                        time: formatTime(bookingSuccess.time),
                        id: bookingSuccess.id,
                      })}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setBookingSuccess(null)}
                  className="min-h-11 text-xs"
                >
                  {t.patient.booking.dismiss}
                </Button>
                <motion.div
                  aria-hidden="true"
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={{ duration: BOOKING_TOAST_DURATION_MS / 1000, ease: "linear" }}
                  className="absolute inset-x-0 bottom-0 h-1 origin-left rtl:origin-right bg-primary motion-reduce:hidden"
                />
              </aside>
            </motion.div>
          )}
        </AnimatePresence>

        <PatientGoogleCalendarBanner callbackURL="/patient/overview" />

        {(calendarError || attendanceError) && (
          <AlertErrorWithEverything
            description={calendarError || attendanceError}
            onDismiss={() => {
              setCalendarError("");
              setAttendanceError("");
            }}
            dismissLabel={t.patient.booking.dismiss}
          />
        )}

        {showMissedAlert && missedAppointment && (
          <Alert className="rounded-2xl border-brand-border bg-accent/45 p-4 text-foreground">
            <AlertTriangle className="size-5 shrink-0 text-foreground" />
            <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <AlertTitle className="font-bold text-foreground">
                  {t.patient.overview.missedVisitTitle}
                </AlertTitle>
                <AlertDescription className="text-xs leading-5 text-foreground/90 sm:text-sm">
                  {interpolate(t.patient.overview.missedVisitDesc, {
                    service: missedService
                      ? localizedService(missedService, locale).title
                      : t.patient.overview.careDefaultDone,
                    doctor: missedDoctor
                      ? localizedDoctor(missedDoctor, locale).name
                      : "Dr. Clinician",
                    date: formatDate(missedAppointment.date, dateOpts),
                    time: formatTime(missedAppointment.time),
                  })}
                </AlertDescription>
              </div>
              <Link
                href={
                  missedAppointment.status === "confirmed"
                    ? `/patient/appointments?reschedule=${encodeURIComponent(missedAppointment.id)}`
                    : `/patient/appointments?book=1&serviceId=${encodeURIComponent(missedAppointment.serviceId)}`
                }
                className={buttonVariants({
                  variant: "accent",
                  size: "sm",
                  className: "min-h-11 shrink-0 rounded-xl px-4 text-xs font-semibold",
                })}
              >
                <RefreshCw className="size-3.5 me-1.5" />
                {t.patient.overview.requestRescheduleCta}
              </Link>
            </div>
          </Alert>
        )}

        {/* Quick Care Snapshot KPI Strip */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="flex items-center gap-3.5 rounded-2xl border border-border bg-card p-4 shadow-xs">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <CalendarCheck2 className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">{t.patient.overview.nextVisitEyebrow}</p>
              <p className="truncate text-sm font-bold text-foreground tabular-nums">
                {nextAppointment
                  ? `${formatDate(nextAppointment.date, shortDateOpts)} · ${formatTime(nextAppointment.time)}`
                  : t.patient.overview.noUpcomingTitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3.5 rounded-2xl border border-border bg-card p-4 shadow-xs">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <FileCheck2 className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">{t.patient.nav.intake}</p>
              <p className="truncate text-sm font-bold text-foreground">
                {intakeForm.consentSigned ? t.patient.overview.formsDoneTitle : t.patient.overview.formsPendingTitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3.5 rounded-2xl border border-border bg-card p-4 shadow-xs">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <Stethoscope className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">{t.patient.overview.treatmentEyebrow}</p>
              <p className="truncate text-sm font-bold text-foreground tabular-nums">
                {treatmentPlan
                  ? `${treatmentPlan.status === "approved" ? t.patient.overview.treatmentStatusApproved : t.patient.overview.treatmentStatusProposed} (${planProgressPercent}%)`
                  : nextAppointment
                    ? t.patient.treatment.consultationBookedKpi
                    : t.patient.treatment.emptyTitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3.5 rounded-2xl border border-border bg-card p-4 shadow-xs">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <CreditCard className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">{t.patient.overview.balanceDue}</p>
              <p className="truncate text-sm font-bold text-foreground tabular-nums">
                {formatEgp(totalBalanceDue, locale, t.patient.overview.currencyEgp)}
              </p>
            </div>
          </div>
        </div>

        {/* 1. TOP BENTO ROW: NEXT VISIT (7 cols) + TO-DO (5 cols) */}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.04, ease: "easeOut" }}
          whileHover={{ y: -2 }}
          className="h-full xl:col-span-7"
        >
          <Card className="flex h-full flex-col overflow-hidden rounded-3xl border border-border shadow-md transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-lg">
        <CardHeader className="flex flex-col gap-2 bg-muted/30 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="eyebrow">{t.patient.overview.nextVisitEyebrow}</span>
            <CardTitle className="mt-1 text-xl font-bold">
              {nextAppointment ? serviceTitle : t.patient.overview.noUpcomingTitle}
            </CardTitle>
          </div>
          {nextAppointment && (
            <div className="flex flex-wrap items-center gap-2">
              {nextAppointment.reasonCategory === "checkup" && (
                <Badge
                  variant="outline"
                  className="h-7 border-sky-500/40 bg-sky-500/12 text-sky-900 dark:text-sky-200 text-xs font-medium"
                >
                  <CalendarCheck2 className="size-3 me-1" />
                  {t.checkups.badge}
                </Badge>
              )}
              <Badge variant="outline" className="h-7 text-xs font-medium">
                <Clock className="size-3 me-1" />
                {interpolate(t.patient.overview.durationMins, { count: service?.durationMinutes ?? 45 })}
              </Badge>
            </div>
          )}
        </CardHeader>

        <CardContent className="p-6">
          {nextAppointment ? (
            <div className="grid gap-6 md:grid-cols-2">
              {/* Left Column: Clinician, Time & Attendance */}
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <Avatar className="size-12 border border-border">
                    {doctorImage && (
                      <AvatarImage
                        key={doctorImage}
                        src={doctorImage}
                        alt={doctorName}
                        className="object-cover object-top"
                      />
                    )}
                    <AvatarFallback>{getDoctorInitials(doctorName)}</AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="font-semibold text-foreground">{doctorName}</p>
                    <p className="text-xs text-muted-foreground">{doctorSpecialty}</p>
                  </div>
                </div>

                <div className="rounded-2xl bg-muted/40 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-muted-foreground">{t.patient.overview.attendanceLabel}</span>
                    {nextAppointment.attendanceConfirmed ? (
                      <Badge variant="success" className="gap-1 py-1 px-2.5 text-xs">
                        <ShieldCheck className="size-3.5" />
                        {t.patient.overview.confirmedBadge}
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="py-1 px-2.5 text-xs">
                        {t.patient.overview.unconfirmedBadge}
                      </Badge>
                    )}
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">{t.patient.overview.dateLabel}</span>
                    <span className="font-semibold text-foreground">{formatDate(nextAppointment.date, dateOpts)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">{t.patient.overview.timeLabel}</span>
                    <span className="font-semibold text-foreground tabular-nums">
                      {formatTime(nextAppointment.time)}
                    </span>
                  </div>

                  {needsConfirmation && (
                    confirmPolicy?.allowed ? (
                      <div className="space-y-1.5">
                        <Button
                          type="button"
                          variant="accent"
                          disabled={confirmingAttendance}
                          onClick={handleConfirmAttendance}
                          className="min-h-11 w-full rounded-xl px-4 font-semibold"
                        >
                          <CheckCircle2 className="size-4 me-2" />
                          {t.patient.banners.confirmAttendance}
                        </Button>
                        <p className="text-[11px] text-muted-foreground text-center">
                          {interpolate(t.patient.overview.confirmDeadlineHint, {
                            hours: confirmPolicy.windowHours,
                          })}
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-border bg-background/70 p-3 text-xs text-muted-foreground">
                        {interpolate(t.patient.overview.confirmWindowLocked, {
                          hours: confirmPolicy?.windowHours ?? clinic.attendanceConfirmWindowHours,
                        })}
                      </div>
                    )
                  )}
                </div>

                {nextAppointment.note && (
                  <div className="rounded-xl bg-muted/30 p-3 text-xs text-muted-foreground">
                    <strong className="text-foreground">{t.patient.overview.yourNoteLabel}</strong> &ldquo;{nextAppointment.note}&rdquo;
                  </div>
                )}
              </div>

              {/* Right Column: Calendar Sync & Visit Actions */}
              <div className="flex flex-col justify-between space-y-4 rounded-2xl bg-muted/40 p-5">
                <div>
                  <h4 className="text-sm font-semibold text-foreground">
                    {t.patient.overview.calendarSyncTitle}
                  </h4>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t.patient.overview.calendarSyncDesc}
                  </p>
                </div>

                <div className="space-y-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={syncingCalendar}
                    onClick={handleSyncGoogleCalendar}
                    className="min-h-11 w-full justify-start rounded-xl text-xs font-semibold"
                  >
                    <ExternalLink className="size-4 me-2 text-primary" />
                    {nextAppointment.calendarSynced
                      ? t.patient.overview.synced
                      : t.patient.overview.syncGoogleCalendar}
                  </Button>
                </div>

                <Separator />

                {isNextConfirmedStatus ? (
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/patient/appointments?reschedule=${nextAppointment.id}`}
                      className={buttonVariants({ variant: "accent", size: "sm", className: "min-h-11 flex-1 rounded-xl text-xs font-semibold justify-center" })}
                    >
                      {t.patient.booking.reschedule}
                    </Link>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleCancelClick}
                      className="min-h-11 flex-1 rounded-xl text-xs font-semibold bg-destructive text-white hover:bg-destructive/90 shadow-xs"
                    >
                      {t.patient.booking.cancelBtn}
                    </Button>
                  </div>
                ) : (
                  <p className="rounded-xl border border-border bg-background/70 p-3 text-xs text-muted-foreground">
                    {interpolate(t.patient.booking.visitLockedInClinic, {
                      status: t.status[nextAppointment.status] ?? nextAppointment.status,
                    })}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <CalendarCheck2 className="size-12 text-muted-foreground/60 mb-3" />
              <p className="text-base font-semibold text-foreground">
                {t.patient.overview.noUpcoming}
              </p>
              <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                {t.patient.overview.noUpcomingDesc}
              </p>
              <Link
                href="/patient/appointments?book=1"
                className={buttonVariants({ variant: "outline", className: "mt-5 min-h-11 rounded-xl px-5 font-semibold" })}
              >
                <CalendarPlus className="size-4 me-2" />
                {t.patient.overview.bookNowCta}
              </Link>
            </div>
          )}
        </CardContent>
      </Card>
        </motion.div>

      {/* 2. TO-DO (REPLACES HYGIENE RECALL BANNER + PRE-VISIT FORMS BANNER) */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, delay: 0.08, ease: "easeOut" }}
        className="h-full xl:col-span-5"
      >
      <Card className="flex h-full flex-col rounded-3xl border border-border shadow-xs transition-[border-color,box-shadow] duration-200 hover:border-primary/35 hover:shadow-md">
        <CardHeader className="pb-2">
          <span className="eyebrow">{t.patient.overview.todoEyebrow}</span>
          <CardTitle className="mt-1 text-lg font-bold">{t.patient.overview.todoTitle}</CardTitle>
        </CardHeader>

        <CardContent className="px-6 pb-4 pt-0">
          <ul className="divide-y divide-border">
            {/* Prepare for upcoming visit or hygiene recall */}
            <motion.li
              whileHover={{ y: -1 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
              className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-muted/35"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                {nextAppointment ? <CalendarCheck2 className="size-4" /> : <Sparkles className="size-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground">
                  {nextAppointment ? t.patient.overview.prepareVisitTitle : t.patient.overview.hygieneDueTitle}
                </p>
                <p className="line-clamp-2 text-xs text-muted-foreground">
                  {nextAppointment
                    ? interpolate(t.patient.overview.prepareVisitDesc, {
                        doctor: doctorName,
                        date: formatDate(nextAppointment.date, shortDateOpts),
                      })
                    : interpolate(t.patient.overview.hygieneDueDesc, {
                        date: formatDate(lastCleaningDate, shortDateOpts),
                      })}
                </p>
              </div>
              <Link
                href={nextAppointment ? "/patient/appointments" : "/patient/appointments?reason=cleaning&book=1"}
                className={buttonVariants({
                  variant: nextAppointment ? "outline" : "accent",
                  size: "sm",
                  className: "min-h-11 shrink-0 rounded-xl px-3 text-xs font-semibold transition-transform active:scale-[0.98]",
                })}
              >
                {nextAppointment ? t.patient.overview.viewAppointmentCta : t.patient.overview.bookCleaningCta}
                <ArrowRight className="size-3.5 ms-1.5 rtl:rotate-180" />
              </Link>
            </motion.li>

            {/* Pre-visit forms */}
            {!(intakeForm.updatedAt || intakeForm.consentSigned) ? (
              <motion.li
                whileHover={{ y: -1 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-muted/35"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                  <FileWarning className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground">
                    {t.patient.overview.formsPendingTitle}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {t.patient.overview.formsPendingDesc}
                  </p>
                </div>
                <Link
                  href="/patient/forms"
                  className={buttonVariants({ variant: "accent", size: "sm", className: "min-h-11 shrink-0 rounded-xl px-3 text-xs font-semibold transition-transform active:scale-[0.98]" })}
                >
                  <FileCheck2 className="size-4 me-1.5" />
                  {t.patient.overview.fillFormsCta}
                </Link>
              </motion.li>
            ) : (
              <motion.li
                whileHover={{ y: -1 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-muted/35"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted text-primary">
                  <CheckCircle2 className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-muted-foreground">
                    {intakeForm.receptionConfirmed
                      ? t.patient.overview.formsDoneTitle
                      : t.patient.intake.submittedPendingTitle}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {intakeForm.receptionConfirmed
                      ? t.patient.intake.receptionConfirmedBadge
                      : t.patient.intake.receptionPendingBadge}
                  </p>
                </div>
                <Link
                  href="/patient/forms"
                  className={buttonVariants({ variant: "ghost", size: "sm", className: "min-h-11 shrink-0 rounded-xl px-3 text-xs font-medium" })}
                >
                  {t.patient.overview.reviewCta}
                </Link>
              </motion.li>
            )}
          </ul>
        </CardContent>
      </Card>
      </motion.div>
        </div>

      {/* 3. BOTTOM SECTION: TREATMENT PLAN, CARE & RX, AND BILLING */}
      <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
        {/* Workflow #4: Active Treatment Plan Card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.12, ease: "easeOut" }}
          whileHover={{ y: -3 }}
          className="h-full"
        >
        <Card className="flex h-full flex-col justify-between rounded-3xl border border-border shadow-xs transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-md">
          {isHydrating && !treatmentPlan ? (
            <CardContent className="p-6">
              <Skeleton label={t.system.loading} className="h-44 w-full rounded-2xl" />
            </CardContent>
          ) : !treatmentPlan ? (
            <>
              <CardHeader className="pb-3">
                <span className="eyebrow">{t.patient.overview.treatmentEyebrow}</span>
                <CardTitle className="mt-1 text-lg font-bold">
                  {nextAppointment
                    ? t.patient.treatment.consultationBookedTitle
                    : t.patient.treatment.emptyTitle}
                </CardTitle>
                <CardDescription className="text-xs">
                  {nextAppointment
                    ? interpolate(t.patient.treatment.consultationBookedDesc, {
                        doctor: doctorName,
                        date: formatDate(nextAppointment.date, shortDateOpts),
                        time: formatTime(nextAppointment.time),
                      })
                    : t.patient.treatment.emptyDesc}
                </CardDescription>
              </CardHeader>
              <CardFooter className="pt-2 pb-5 px-6">
                <Link
                  href={nextAppointment ? "/patient/appointments" : "/patient/appointments?book=1"}
                  className={buttonVariants({
                    variant: "outline",
                    className: "min-h-11 w-full justify-center rounded-xl text-xs font-semibold",
                  })}
                >
                  {nextAppointment ? (
                    <>
                      <CalendarCheck2 className="size-4 me-2" />
                      {t.patient.treatment.viewAppointmentCta}
                    </>
                  ) : (
                    <>
                      <Stethoscope className="size-4 me-2" />
                      {t.patient.treatment.bookConsultationCta}
                    </>
                  )}
                </Link>
              </CardFooter>
            </>
          ) : (
            <>
              <div>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <span className="eyebrow">{t.patient.overview.treatmentEyebrow}</span>
                    <Badge
                      variant={treatmentPlan.status === "approved" ? "success" : "secondary"}
                      className="text-xs capitalize"
                    >
                      {treatmentPlan.status === "approved"
                        ? t.patient.overview.treatmentStatusApproved
                        : t.patient.overview.treatmentStatusProposed}
                    </Badge>
                  </div>
                  <CardTitle className="mt-1 text-lg font-bold">
                    {t.patient.overview.treatmentTitle}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {interpolate(t.patient.overview.treatmentSummary, { count: treatmentPlan.phases.length })}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4 pt-1">
                  {/* Progress bar */}
                  <div>
                    <div className="flex justify-between text-xs text-muted-foreground mb-1.5 font-medium">
                      <span>{t.patient.overview.treatmentProgress}</span>
                      <span>{planProgressPercent}%</span>
                    </div>
                    <Progress
                      aria-label={t.patient.overview.treatmentProgress}
                      value={planProgressPercent}
                      className="h-2 rounded-full"
                    />
                  </div>

                  {/* Phased summary */}
                  <div className="space-y-1 rounded-2xl bg-muted/40 p-3.5 text-xs">
                    {treatmentPlan.phases.map((phase) => (
                      <div key={phase.id} className="flex items-center justify-between py-1">
                        <div className="flex items-center gap-2">
                          <span className={`size-2 rounded-full ${
                            phase.priority === "urgent" ? "bg-destructive" : phase.priority === "restorative" ? "bg-primary" : "bg-chart-3"
                          }`} />
                          <span className="font-semibold text-foreground">
                            {interpolate(t.patient.overview.phaseLabel, { order: phase.order, title: phase.title })}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </div>

              <CardFooter className="pt-2 pb-5 px-6">
                <Link
                  href="/patient/treatment-plan"
                  className={buttonVariants({ variant: "accent", className: "min-h-11 w-full rounded-xl text-xs font-semibold justify-center transition-transform active:scale-[0.98]" })}
                >
                  <Stethoscope className="size-4 me-2" />
                  {t.patient.overview.reviewApprovePlanCta}
                </Link>
              </CardFooter>
            </>
          )}
        </Card>
        </motion.div>

        {/* Workflow #5: Recent Visit Care & e-Prescription Card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.16, ease: "easeOut" }}
          whileHover={{ y: -3 }}
          className="h-full"
        >
        <Card className="flex h-full flex-col justify-between rounded-3xl border border-border shadow-xs transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-md">
          {isHydrating && !latestVisit ? (
            <CardContent className="p-6">
              <Skeleton label={t.system.loading} className="h-44 w-full rounded-2xl" />
            </CardContent>
          ) : !latestVisit ? (
            <>
              <CardHeader className="pb-3">
                <span className="eyebrow">{t.patient.overview.careEyebrow}</span>
                <CardTitle className="mt-1 text-lg font-bold">
                  {nextAppointment
                    ? t.patient.overview.careAwaitingVisitTitle
                    : t.patient.overview.noCareSummariesTitle}
                </CardTitle>
                <CardDescription className="text-xs">
                  {nextAppointment
                    ? interpolate(t.patient.overview.careAwaitingVisitDesc, {
                        doctor: doctorName,
                        date: formatDate(nextAppointment.date, shortDateOpts),
                      })
                    : t.patient.overview.noCareSummariesDesc}
                </CardDescription>
              </CardHeader>
              <CardFooter className="pt-2 pb-5 px-6">
                <Link
                  href={nextAppointment ? "/patient/appointments" : "/patient/care"}
                  className={buttonVariants({
                    variant: "outline",
                    className: "min-h-11 w-full justify-center rounded-xl text-xs font-semibold",
                  })}
                >
                  {nextAppointment
                    ? t.patient.overview.viewAppointmentCta
                    : t.patient.overview.viewCarePrintRxCta}
                </Link>
              </CardFooter>
            </>
          ) : (
            <>
              <div>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <span className="eyebrow">{t.patient.overview.careEyebrow}</span>
                    <Badge variant="outline" className="text-xs">
                      {formatDate(latestVisit.visitDate, shortDateOpts)}
                    </Badge>
                  </div>
                  <CardTitle className="mt-1 text-lg font-bold">
                    {t.patient.overview.careTitle}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {latestVisit.whatWasDone}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4 pt-1">
                  {/* Post-Op Instructions preview */}
                  <div className="rounded-2xl bg-muted/40 p-3.5 space-y-2 text-xs">
                    <p className="font-semibold text-foreground">
                      {t.patient.overview.recoveryPreviewLabel}
                    </p>
                    <ul className="list-disc ps-4 space-y-1 text-muted-foreground">
                      {latestVisit.postOpInstructions.slice(0, 2).map((rule, idx) => (
                        <li key={idx}>{rule}</li>
                      ))}
                    </ul>
                  </div>

                  {/* Active e-Prescriptions badge count */}
                  <div className="flex items-center justify-between rounded-xl bg-brand-primary/10 px-3.5 py-2.5 text-xs text-brand-primary">
                    <span className="font-medium">
                      {interpolate(t.patient.overview.activeRxCount, { count: latestVisit.prescriptions.length })}
                    </span>
                    {latestVisit.prescriptions.length > 0 && (
                      <span className="font-semibold">
                        {latestVisit.prescriptions.map((p) => p.medication).slice(0, 2).join(" & ")}
                      </span>
                    )}
                  </div>
                </CardContent>
              </div>

              <CardFooter className="pt-2 pb-5 px-6">
                <Link
                  href="/patient/care"
                  className={buttonVariants({ variant: "accent", className: "min-h-11 w-full rounded-xl text-xs font-semibold justify-center transition-transform active:scale-[0.98]" })}
                >
                  {t.patient.overview.viewCarePrintRxCta}
                </Link>
              </CardFooter>
            </>
          )}
        </Card>
        </motion.div>
      {/* 4. ACCOUNT & BILLING (WORKFLOW #5) */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, delay: 0.2, ease: "easeOut" }}
        whileHover={{ y: -2 }}
        className="h-full lg:col-span-2 xl:col-span-1"
      >
      <Card className="flex h-full flex-col justify-between rounded-3xl border border-border shadow-xs transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-md">
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pb-4">
          <div>
            <span className="eyebrow">{t.patient.overview.billingEyebrow}</span>
            <CardTitle className="mt-1 text-lg font-bold">
              {t.patient.overview.billingTitle}
            </CardTitle>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-end">
              <p className="text-xs text-muted-foreground">{t.patient.overview.balanceDue}</p>
              <p className="text-xl font-extrabold text-foreground font-mono">
                {formatEgp(totalBalanceDue, locale, t.patient.overview.currencyEgp)}
              </p>
            </div>
            {totalBalanceDue > 0 && (
              <Link
                href="/patient/billing?pay=1"
                className={buttonVariants({
                  variant: "destructive",
                  className: "min-h-11 rounded-xl px-4 text-xs font-semibold shadow-xs transition-transform active:scale-[0.98]",
                })}
              >
                <CreditCard className="size-4 me-1.5" />
                {t.patient.overview.payNow}
              </Link>
            )}
          </div>
        </CardHeader>

        <CardContent className="px-6 pb-6 pt-0">
          {isHydrating && invoices.length === 0 ? (
            <Skeleton label={t.patient.billing.loading} className="h-24 w-full rounded-2xl" />
          ) : invoices.length === 0 ? (
            <div className="rounded-2xl bg-muted/30 p-5 text-center">
              <p className="text-sm font-semibold text-foreground">
                {nextAppointment
                  ? t.patient.overview.billingAwaitingVisitTitle
                  : t.patient.overview.noInvoicesTitle}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {nextAppointment
                  ? interpolate(t.patient.overview.billingAwaitingVisitDesc, {
                      doctor: doctorName,
                      date: formatDate(nextAppointment.date, shortDateOpts),
                    })
                  : t.patient.overview.noInvoicesDesc}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {invoices.slice(0, 2).map((inv) => (
                <div key={inv.id} className="-mx-2 flex flex-col sm:flex-row sm:items-center justify-between rounded-xl px-2 py-3 gap-2 transition-colors hover:bg-muted/35">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-foreground">
                        {interpolate(t.patient.billing.invoiceNumber, { id: inv.id })}
                      </span>
                      <Badge variant={inv.status === "paid" ? "success" : "secondary"} className="text-[10px]">
                        {inv.status === "paid"
                          ? t.patient.billing.statusPaid
                          : inv.status === "void"
                          ? t.status.void
                          : t.patient.billing.statusBalanceDue}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {interpolate(t.patient.overview.invoiceIssued, { date: formatDate(inv.issuedDate, shortDateOpts) })} · {inv.items.map((it) => it.procedure).join(", ")}
                    </p>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-sm font-semibold tabular-nums text-foreground">
                      {formatEgp(inv.totalFeeEgp, locale, t.patient.overview.currencyEgp)}
                    </div>
                    <Link
                      href={`/patient/billing`}
                      className={buttonVariants({ variant: "ghost", size: "sm", className: "min-h-11 text-xs" })}
                    >
                      {t.patient.overview.detailsCta}
                      <ChevronRight className="size-3.5 ms-1 rtl:rotate-180" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      </motion.div>
      </div>

      {/* 24-Hour Policy Lock Warning / Cancellation Dialog */}
      <CancelAppointmentDialog
        open={cancelDialogOpen}
        onOpenChange={setCancelDialogOpen}
        title={
          cancelPolicyBlocked
            ? t.patient.overview.cancelLockedTitle
            : t.patient.overview.cancelConfirmTitle
        }
        description={
          cancelPolicyBlocked
            ? interpolate(t.patient.overview.cancelLockedDesc, {
                hours: remainingHoursNotice,
              })
            : interpolate(t.patient.overview.cancelConfirmDesc, {
                service: serviceTitle,
                date: nextAppointment?.date ?? "",
              })
        }
        blockedNotice={
          cancelPolicyBlocked ? t.patient.overview.clinicDeskNotice : undefined
        }
        warningTitle={t.patient.overview.cancelWarningTitle}
        warningDescription={t.patient.overview.cancelWarningDesc}
        keepLabel={t.patient.overview.keepAppointment}
        holdLabel={t.patient.overview.holdToCancel}
        holdingLabel={t.patient.overview.keepHoldingCancel}
        completeLabel={t.patient.overview.appointmentCancelled}
        onHoldComplete={handleConfirmCancel}
      />
    </div>
    </MotionConfig>
  );
}

export function PatientOverview() {
  return (
    <Suspense fallback={<div role="status" className="p-8 text-sm text-muted-foreground">Loading...</div>}>
      <PatientOverviewContent />
    </Suspense>
  );
}

export default PatientOverview;
