"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  CalendarCheck2,
  CalendarPlus,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FolderOpen,
  Mail,
  Phone,
  RefreshCw,
  Stethoscope,
} from "lucide-react";
import {
  syncAppointmentToGoogle,
  useHydrationSafeNow,
  type ClinicAlertSummary,
} from "@/components/shared/clinic-big-calendar";
import { DashboardCalendarSection } from "@/components/shared/dashboard-calendar-section";
import { DASHBOARD_EASE, DashboardMotionRoot } from "@/components/shared/dashboard-motion";
import { HistoryLink } from "@/components/shared/history-link";
import { ScheduleCheckupDialog } from "@/components/shared/schedule-checkup-dialog";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Appointment } from "@/data/clinic-contracts";
import { localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import { useClinic } from "@/data/use-clinic";
import { errorKeyFrom } from "@/i18n/errors";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { getEffectiveAppointmentStatus } from "@/lib/appointment-transitions";
import { isAppointmentExpired } from "@/lib/clinic-time";
import {
  DeskBookAppointmentDialog,
  DeskRescheduleDialog,
} from "./receptionist-booking-dialog";
import {
  fetchReceptionistAppointments,
  getCachedReceptionistAppointments,
  ReceptionistConfirmationBadge,
  ReceptionistMedicalAlertSummary,
  ReceptionistMedicalHistoryBadge,
  ReceptionistPhoneLink,
  ReceptionistStatusBadge,
  ReceptionistVisitActions,
  transitionReceptionistAppointment,
  confirmReceptionistAttendance,
} from "./receptionist-shared";

export function ReceptionistSchedule() {
  const { locale, formatDate, formatTime, t } = useI18n();
  const { mounted, now } = useHydrationSafeNow();
  const nowMs = now.getTime();
  const copy = t.receptionist;
  const clinic = useClinic();

  const [appointments, setAppointments] = useState<Appointment[]>(
    () => getCachedReceptionistAppointments()?.appointments ?? []
  );
  const [alertsByEmail, setAlertsByEmail] = useState<Record<string, ClinicAlertSummary>>(
    () => getCachedReceptionistAppointments()?.alertsByEmail ?? {}
  );
  const [patientIdsByEmail, setPatientIdsByEmail] = useState<Record<string, string>>(
    () => getCachedReceptionistAppointments()?.patientIdsByEmail ?? {}
  );
  const [loading, setLoading] = useState(() => !getCachedReceptionistAppointments());
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  const [bookDialogOpen, setBookDialogOpen] = useState(false);
  const [checkupDialogOpen, setCheckupDialogOpen] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const data = await fetchReceptionistAppointments({ force: true });
      setAppointments(data.appointments);
      setAlertsByEmail(data.alertsByEmail);
      setPatientIdsByEmail(data.patientIdsByEmail);
    } catch (err) {
      const key = errorKeyFrom(err, "submit_failed");
      setErrorMsg(t.errors[key] || copy.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [copy.loadFailed, t.errors]);

  useEffect(() => {
    let active = true;
    fetchReceptionistAppointments()
      .then((data) => {
        if (!active) return;
        setAppointments(data.appointments);
        setAlertsByEmail(data.alertsByEmail);
        setPatientIdsByEmail(data.patientIdsByEmail);
        setErrorMsg("");
      })
      .catch((err) => {
        if (!active) return;
        const key = errorKeyFrom(err, "submit_failed");
        setErrorMsg(t.errors[key] || copy.loadFailed);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [copy.loadFailed, t.errors]);

  const serviceMap = useMemo(
    () => new Map(clinic.services.map((s) => [s.id, s])),
    [clinic.services]
  );
  const doctorMap = useMemo(
    () => new Map(clinic.doctors.map((d) => [d.id, d])),
    [clinic.doctors]
  );

  const activeAppointments = useMemo(
    () => appointments.filter((appt) => appt.status !== "cancelled"),
    [appointments]
  );

  const selectedAppt = useMemo(
    () =>
      selectedId ? activeAppointments.find((a) => a.id === selectedId) ?? null : null,
    [activeAppointments, selectedId]
  );

  const handleTransition = async (
    appointmentId: string,
    nextStatus: "checked_in" | "confirmed" | "completed" | "no_show" | "cancelled"
  ) => {
    setErrorMsg("");
    setSuccessMsg("");
    setUpdatingId(appointmentId);
    try {
      const updated = await transitionReceptionistAppointment(appointmentId, nextStatus);
      setAppointments((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
    } catch (err) {
      const key = errorKeyFrom(err, "invalid_transition");
      setErrorMsg(t.errors[key] || copy.statusUpdateFailed);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleConfirmAttendance = async (appointmentId: string) => {
    setErrorMsg("");
    setSuccessMsg("");
    setUpdatingId(appointmentId);
    try {
      const updated = await confirmReceptionistAttendance(appointmentId);
      setAppointments((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
    } catch (err) {
      const key = errorKeyFrom(err, "invalid_transition");
      setErrorMsg(t.errors[key] || copy.statusUpdateFailed);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleMarkSynced = useCallback((appointmentId: string, eventId?: string | null) => {
    setAppointments((prev) =>
      prev.map((item) =>
        item.id === appointmentId
          ? {
              ...item,
              calendarSynced: Boolean(eventId || item.calendarSynced),
              googleEventId: eventId ?? item.googleEventId,
            }
          : item
      )
    );
  }, []);

  const handleSyncSelected = async () => {
    if (!selectedAppt) return;
    const srv = serviceMap.get(selectedAppt.serviceId);
    const doc = doctorMap.get(selectedAppt.doctorId);
    setErrorMsg("");
    setSyncingId(selectedAppt.id);
    try {
      const result = await syncAppointmentToGoogle({
        appointmentId: selectedAppt.id,
        date: selectedAppt.date,
        time: selectedAppt.time,
        durationMinutes: srv?.durationMinutes ?? 45,
        doctorName: doc?.name,
      });
      if (result.synced) {
        handleMarkSynced(selectedAppt.id, result.eventId);
      } else if (result.templateUrl) {
        window.open(result.templateUrl, "_blank", "noopener,noreferrer");
      }
    } catch {
      setErrorMsg(copy.googleSyncFailed);
    } finally {
      setSyncingId(null);
    }
  };

  const selectedService = selectedAppt ? serviceMap.get(selectedAppt.serviceId) : null;
  const selectedServiceTitle = selectedService
    ? localizedService(selectedService, locale).title
    : selectedAppt?.serviceId ?? "";
  const selectedDoctor = selectedAppt ? doctorMap.get(selectedAppt.doctorId) : null;
  const selectedDoctorName = selectedDoctor
    ? localizedDoctor(selectedDoctor, locale).name
    : selectedAppt?.doctorId ?? "";
  const selectedAlert = selectedAppt
    ? alertsByEmail[selectedAppt.email.toLowerCase()]
    : undefined;
  const selectedPatientId = selectedAppt
    ? patientIdsByEmail[selectedAppt.email.toLowerCase()] ?? `guest-${selectedAppt.id}`
    : "";

  return (
    <DashboardMotionRoot>
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: DASHBOARD_EASE }}
      className="w-full space-y-6"
    >
      <header className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">{copy.portalTitle}</p>
          <h1 className="mt-1.5 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            {copy.scheduleTitle}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{copy.scheduleSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <HistoryLink href="/receptionist/history" label={t.history.linkLabel} />
          <Button
            type="button"
            variant="outline"
            onClick={() => setCheckupDialogOpen(true)}
            className="min-h-11 rounded-xl px-4 font-semibold"
          >
            <CalendarCheck2 aria-hidden="true" className="me-2 size-4" />
            <span>{t.checkups.cta}</span>
          </Button>
          <Button
            type="button"
            variant="accent"
            onClick={() => setBookDialogOpen(true)}
            className="min-h-11 rounded-xl px-4 font-semibold"
          >
            <CalendarPlus aria-hidden="true" className="me-2 size-4" />
            <span>{copy.bookForPatient}</span>
          </Button>
        </div>
      </header>

      {successMsg && (
        <Alert className="border-primary/30 bg-brand-subtle text-foreground">
          <CheckCircle2 aria-hidden="true" className="size-4 text-brand-primary" />
          <AlertDescription className="flex items-center justify-between gap-2 text-xs sm:text-sm">
            <span>{successMsg}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setSuccessMsg("")}
              className="min-h-11 text-xs"
            >
              {copy.dismiss}
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {errorMsg && (
        <AlertErrorWithEverything
          description={errorMsg}
          onRetry={reload}
          onDismiss={() => setErrorMsg("")}
          retryLabel={copy.retry}
          dismissLabel={copy.dismiss}
        />
      )}

      {loading ? (
        <Skeleton label={copy.loading} className="h-[520px] w-full rounded-2xl border border-border" />
      ) : (
        <DashboardCalendarSection
          calendarProps={{
            appointments: activeAppointments,
            services: clinic.services,
            doctors: clinic.doctors,
            alertsByEmail,
            onAppointmentSynced: handleMarkSynced,
            showDoctor: true,
            showPhone: true,
            showAccountPhoneFilters: true,
            callbackURL: "/receptionist/schedule",
          }}
          selectedAppointment={selectedAppt}
          onSelectAppointment={(appt) => setSelectedId(appt.id)}
          onClearSelection={() => setSelectedId(null)}
          selectedTitle={copy.selectedVisitTitle}
          selectedPrompt={copy.selectVisitPrompt}
          closeSelectionLabel={copy.closeSelection}
          renderSelectedContent={(appt) => (
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-semibold text-foreground">
                    {appt.patientName}
                  </h3>
                  {appt.reasonCategory === "checkup" && (
                    <Badge
                      variant="outline"
                      className="border-sky-500/40 bg-sky-500/12 text-sky-900 dark:text-sky-200 text-xs"
                    >
                      <CalendarCheck2 aria-hidden="true" className="size-3.5" />
                      {t.checkups.badge}
                    </Badge>
                  )}
                  <ReceptionistStatusBadge
                    status={mounted ? getEffectiveAppointmentStatus(appt, nowMs) : appt.status}
                  />
                  <ReceptionistConfirmationBadge
                    attendanceConfirmed={appt.attendanceConfirmed}
                  />
                  <ReceptionistMedicalHistoryBadge alert={selectedAlert} />
                  {appt.calendarSynced && (
                    <Badge variant="secondary" className="text-xs">
                      <CheckCircle2 aria-hidden="true" className="size-3" />
                      {copy.syncedToGoogle}
                    </Badge>
                  )}
                </div>

                <p className="text-sm font-medium text-brand-link">{selectedServiceTitle}</p>

                {!appt.attendanceConfirmed &&
                  appt.status === "confirmed" &&
                  (!mounted || !isAppointmentExpired(appt, nowMs)) && (
                    <p className="text-xs text-muted-foreground">
                      {copy.callToConfirmHint}
                    </p>
                  )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Stethoscope aria-hidden="true" className="size-3.5" />
                    {selectedDoctorName}
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock aria-hidden="true" className="size-3.5" />
                    {formatDate(appt.date, {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                    })}{" "}
                    · {formatTime(appt.time)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Mail aria-hidden="true" className="size-3.5" />
                    {appt.email}
                  </span>
                  {appt.phone && (
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Phone aria-hidden="true" className="size-3.5" />
                      <ReceptionistPhoneLink phone={appt.phone} />
                    </span>
                  )}
                  <span className="text-[11px]">
                    {copy.clinicTimeNote} ·{" "}
                    {interpolate(copy.durationMins, {
                      count: selectedService?.durationMinutes ?? 45,
                    })}
                  </span>
                </div>

                {appt.note && (
                  <div className="rounded-xl border border-border/70 bg-muted/30 p-3 text-xs text-muted-foreground">
                    <p className="font-semibold text-foreground">{copy.patientNoteLabel}</p>
                    <p className="mt-1 leading-relaxed">{appt.note}</p>
                  </div>
                )}

                <ReceptionistMedicalAlertSummary alert={selectedAlert} />
              </div>

              <div className="flex shrink-0 flex-col gap-2.5 lg:items-end">
                <ReceptionistVisitActions
                  appointment={appt}
                  updating={updatingId === appt.id}
                  onTransition={(nextStatus) => handleTransition(appt.id, nextStatus)}
                  onConfirmAttendance={() => handleConfirmAttendance(appt.id)}
                />

                <div className="flex flex-wrap items-center gap-2">
                  {appt.status === "confirmed" && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setRescheduleTarget(appt)}
                      className="min-h-11 rounded-xl px-3.5 text-xs font-semibold"
                    >
                      <RefreshCw aria-hidden="true" className="me-1.5 size-4" />
                      {copy.rescheduleBtn}
                    </Button>
                  )}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={syncingId === appt.id}
                    onClick={handleSyncSelected}
                    className="min-h-11 rounded-xl px-3.5 text-xs font-semibold"
                  >
                    <CalendarPlus aria-hidden="true" className="me-1.5 size-4" />
                    {syncingId === appt.id
                      ? copy.syncingGoogle
                      : appt.calendarSynced
                      ? copy.syncedToGoogle
                      : copy.syncToGoogle}
                  </Button>

                  <Link
                    href={`/receptionist/appointments/${encodeURIComponent(appt.id)}`}
                    prefetch
                    className={buttonVariants({
                      variant: "accent",
                      size: "sm",
                      className: "min-h-11 rounded-xl px-3.5 text-xs font-semibold",
                    })}
                  >
                    <ClipboardCheck aria-hidden="true" className="me-1.5 size-4" />
                    <span>{copy.reviewMedicalHistoryBtn}</span>
                  </Link>

                  <Link
                    href={`/receptionist/patients/files?patientId=${encodeURIComponent(selectedPatientId)}`}
                    prefetch
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                      className: "min-h-11 rounded-xl px-3.5 text-xs font-semibold",
                    })}
                  >
                    <FolderOpen aria-hidden="true" className="me-1.5 size-4" />
                    <span>{copy.openFilesBtn}</span>
                  </Link>
                </div>
              </div>
            </div>
          )}
        />
      )}

      <DeskBookAppointmentDialog
        open={bookDialogOpen}
        onOpenChange={setBookDialogOpen}
        services={clinic.services}
        doctors={clinic.doctors}
        onBooked={(created) => {
          setSelectedId(created.id);
          setSuccessMsg(
            interpolate(copy.bookSuccessNotice, {
              patient: created.patientName,
              date: formatDate(created.date, {
                weekday: "short",
                month: "short",
                day: "numeric",
              }),
              time: formatTime(created.time),
            })
          );
          void reload();
        }}
      />

      <ScheduleCheckupDialog
        open={checkupDialogOpen}
        onOpenChange={setCheckupDialogOpen}
        services={clinic.services}
        doctors={clinic.doctors}
        apiEndpoint="/api/receptionist/appointments"
        onScheduled={(created) => {
          setSelectedId(created.id);
          setSuccessMsg(
            interpolate(t.checkups.successNotice, {
              patient: created.patientName,
              date: formatDate(created.date, {
                weekday: "short",
                month: "short",
                day: "numeric",
              }),
              time: formatTime(created.time),
            })
          );
          void reload();
        }}
      />

      <DeskRescheduleDialog
        appointment={rescheduleTarget}
        serviceTitle={
          rescheduleTarget
            ? (() => {
                const srv = serviceMap.get(rescheduleTarget.serviceId);
                return srv ? localizedService(srv, locale).title : rescheduleTarget.serviceId;
              })()
            : ""
        }
        onOpenChange={(open) => {
          if (!open) setRescheduleTarget(null);
        }}
        onRescheduled={(updated) => {
          setAppointments((prev) =>
            prev.map((item) => (item.id === updated.id ? updated : item))
          );
          setSuccessMsg(copy.rescheduleSuccess);
        }}
      />
    </motion.div>
    </DashboardMotionRoot>
  );
}

export default ReceptionistSchedule;
