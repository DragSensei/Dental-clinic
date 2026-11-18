"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarCheck2,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Mail,
  Phone,
  RefreshCw,
  Stethoscope,
  X,
} from "lucide-react";
import {
  ClinicBigCalendar,
  syncAppointmentToGoogle,
  type ClinicAlertSummary,
} from "@/components/shared/clinic-big-calendar";
import { HistoryLink } from "@/components/shared/history-link";
import { ScheduleCheckupDialog } from "@/components/shared/schedule-checkup-dialog";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { Appointment } from "@/data/mock/catalog";
import { localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import { useClinic } from "@/data/use-clinic";
import { errorKeyFrom } from "@/i18n/errors";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import {
  DeskBookAppointmentDialog,
  DeskRescheduleDialog,
} from "./receptionist-booking-dialog";
import {
  fetchReceptionistAppointments,
  ReceptionistConfirmationBadge,
  ReceptionistMedicalAlertSummary,
  ReceptionistPhoneLink,
  ReceptionistStatusBadge,
  ReceptionistVisitActions,
  transitionReceptionistAppointment,
  confirmReceptionistAttendance,
} from "./receptionist-shared";

export function ReceptionistSchedule() {
  const { locale, formatDate, formatTime, t } = useI18n();
  const copy = t.receptionist;
  const clinic = useClinic();

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [alertsByEmail, setAlertsByEmail] = useState<Record<string, ClinicAlertSummary>>({});
  const [loading, setLoading] = useState(true);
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
      const data = await fetchReceptionistAppointments();
      setAppointments(data.appointments);
      setAlertsByEmail(data.alertsByEmail);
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
    nextStatus: "checked_in" | "confirmed" | "no_show" | "cancelled"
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

  return (
    <div className="max-w-7xl space-y-6">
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
        <div className="flex flex-col gap-6 2xl:grid 2xl:grid-cols-[minmax(0,1fr)_360px] 2xl:items-start">
          {/* Selected Appointment Detail Panel */}
          <div className="order-1 2xl:order-2 2xl:sticky 2xl:top-20">
            <Card className="rounded-2xl border border-border bg-card shadow-xs">
              <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border pb-3">
                <CardTitle className="text-lg font-semibold">
                  {copy.selectedVisitTitle}
                </CardTitle>
                {selectedAppt && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={copy.closeSelection}
                    onClick={() => setSelectedId(null)}
                    className="min-h-11 min-w-11 rounded-xl"
                  >
                    <X aria-hidden="true" className="size-4" />
                  </Button>
                )}
              </CardHeader>

              <CardContent className="p-5">
                {!selectedAppt ? (
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {copy.selectVisitPrompt}
                  </p>
                ) : (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-semibold text-foreground">
                          {selectedAppt.patientName}
                        </h2>
                        {selectedAppt.reasonCategory === "checkup" && (
                          <Badge
                            variant="outline"
                            className="border-sky-500/40 bg-sky-500/12 text-sky-900 dark:text-sky-200 text-xs"
                          >
                            <CalendarCheck2 aria-hidden="true" className="size-3.5" />
                            {t.checkups.badge}
                          </Badge>
                        )}
                        <ReceptionistStatusBadge status={selectedAppt.status} />
                      </div>
                      <p className="text-sm font-medium text-primary">{selectedServiceTitle}</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <ReceptionistConfirmationBadge
                          attendanceConfirmed={selectedAppt.attendanceConfirmed}
                        />
                        {selectedAppt.calendarSynced && (
                          <Badge variant="secondary" className="text-xs">
                            <CheckCircle2 aria-hidden="true" className="size-3" />
                            {copy.syncedToGoogle}
                          </Badge>
                        )}
                      </div>
                      {!selectedAppt.attendanceConfirmed &&
                        selectedAppt.status === "confirmed" && (
                          <p className="text-xs text-muted-foreground">
                            {copy.callToConfirmHint}
                          </p>
                        )}
                    </div>

                    <dl className="space-y-2 rounded-xl border border-border bg-background/60 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <dt className="flex items-center gap-1.5 text-muted-foreground">
                          <Stethoscope aria-hidden="true" className="size-3.5" />
                          <span>{t.labels.doctor}</span>
                        </dt>
                        <dd className="font-medium text-foreground">{selectedDoctorName}</dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="flex items-center gap-1.5 text-muted-foreground">
                          <Clock aria-hidden="true" className="size-3.5" />
                          <span>{t.labels.dateTime}</span>
                        </dt>
                        <dd className="font-medium text-foreground tabular-nums">
                          {formatDate(selectedAppt.date, {
                            weekday: "short",
                            month: "short",
                            day: "numeric",
                          })}{" "}
                          · {formatTime(selectedAppt.time)}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="flex items-center gap-1.5 text-muted-foreground">
                          <Mail aria-hidden="true" className="size-3.5" />
                          <span>{t.labels.email}</span>
                        </dt>
                        <dd className="truncate font-medium text-foreground">
                          {selectedAppt.email}
                        </dd>
                      </div>
                      {selectedAppt.phone && (
                        <div className="flex items-center justify-between gap-2">
                          <dt className="flex items-center gap-1.5 text-muted-foreground">
                            <Phone aria-hidden="true" className="size-3.5" />
                            <span>{t.labels.phone}</span>
                          </dt>
                          <dd>
                            <ReceptionistPhoneLink phone={selectedAppt.phone} />
                          </dd>
                        </div>
                      )}
                    </dl>

                    {selectedAppt.note && (
                      <div className="rounded-xl border border-border/70 bg-muted/30 p-3 text-xs text-muted-foreground">
                        <p className="font-semibold text-foreground">{copy.patientNoteLabel}</p>
                        <p className="mt-1 leading-relaxed">{selectedAppt.note}</p>
                      </div>
                    )}

                    <ReceptionistMedicalAlertSummary alert={selectedAlert} />

                    <div className="space-y-2.5 border-t border-border pt-3">
                      <ReceptionistVisitActions
                        appointment={selectedAppt}
                        updating={updatingId === selectedAppt.id}
                        onTransition={(nextStatus) =>
                          handleTransition(selectedAppt.id, nextStatus)
                        }
                        onConfirmAttendance={() => handleConfirmAttendance(selectedAppt.id)}
                      />

                      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                        {selectedAppt.status === "confirmed" && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setRescheduleTarget(selectedAppt)}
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
                          disabled={syncingId === selectedAppt.id}
                          onClick={handleSyncSelected}
                          className="min-h-11 rounded-xl px-3.5 text-xs font-semibold"
                        >
                          <CalendarPlus aria-hidden="true" className="me-1.5 size-4" />
                          {syncingId === selectedAppt.id
                            ? copy.syncingGoogle
                            : selectedAppt.calendarSynced
                            ? copy.syncedToGoogle
                            : copy.syncToGoogle}
                        </Button>
                      </div>
                    </div>

                    <p className="text-[11px] text-muted-foreground">
                      {copy.clinicTimeNote} ·{" "}
                      {interpolate(copy.durationMins, {
                        count: selectedService?.durationMinutes ?? 45,
                      })}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Shared Transposed Big Calendar */}
          <div className="order-2 min-w-0 2xl:order-1">
            <ClinicBigCalendar
              appointments={activeAppointments}
              services={clinic.services}
              doctors={clinic.doctors}
              alertsByEmail={alertsByEmail}
              selectedAppointmentId={selectedId}
              onSelectAppointment={(appt) => setSelectedId(appt.id)}
              onAppointmentSynced={handleMarkSynced}
              showDoctor
              showPhone
              showAccountPhoneFilters
              callbackURL="/receptionist/schedule"
            />
          </div>
        </div>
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
    </div>
  );
}

export default ReceptionistSchedule;
