"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowRight,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Mail,
  Phone,
} from "lucide-react";
import { syncAppointmentToGoogle } from "@/components/shared/clinic-big-calendar";
import { DashboardCalendarSection } from "@/components/shared/dashboard-calendar-section";
import { DashboardMotionRoot, DASHBOARD_EASE } from "@/components/shared/dashboard-motion";
import { HistoryLink } from "@/components/shared/history-link";
import { ScheduleCheckupDialog } from "@/components/shared/schedule-checkup-dialog";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Appointment } from "@/data/clinic-contracts";
import { useClinic } from "@/data/use-clinic";
import { localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import {
  AppointmentStatusBadge,
  DoctorMedicalAlertPanel,
  DoctorStatusActions,
  useDoctorOverviewData,
} from "./doctor-working-hours";

export function DoctorSchedule() {
  const { locale, formatDate, formatTime, t } = useI18n();
  const copy = t.doctor.schedule;
  const clinic = useClinic();

  const {
    data,
    loading,
    errorMsg,
    setErrorMsg,
    updatingId,
    reload,
    transitionAppointment,
    markCalendarSynced,
  } = useDoctorOverviewData();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [checkupDialogOpen, setCheckupDialogOpen] = useState(false);
  const [checkupSuccess, setCheckupSuccess] = useState("");

  const serviceMap = useMemo(
    () => new Map(clinic.services.map((s) => [s.id, s])),
    [clinic.services]
  );

  const selectedAppt: Appointment | null = useMemo(() => {
    if (!selectedId || !data) return null;
    return data.appointments.find((a) => a.id === selectedId) ?? null;
  }, [selectedId, data]);

  const handleSyncSelected = async () => {
    if (!selectedAppt) return;
    const srv = serviceMap.get(selectedAppt.serviceId);
    setErrorMsg("");
    setSyncingId(selectedAppt.id);
    try {
      const result = await syncAppointmentToGoogle({
        appointmentId: selectedAppt.id,
        date: selectedAppt.date,
        time: selectedAppt.time,
        durationMinutes: srv?.durationMinutes ?? 45,
        doctorName: data?.doctor?.name,
      });
      if (result.synced) {
        markCalendarSynced(selectedAppt.id, result.eventId);
      } else if (result.templateUrl) {
        window.open(result.templateUrl, "_blank", "noopener,noreferrer");
      }
    } catch {
      setErrorMsg(copy.googleSyncFailed);
    } finally {
      setSyncingId(null);
    }
  };

  const doctorInfo = data?.doctor ? localizedDoctor(data.doctor, locale) : null;
  const selectedService = selectedAppt ? serviceMap.get(selectedAppt.serviceId) : null;
  const selectedServiceTitle = selectedService
    ? localizedService(selectedService, locale).title
    : selectedAppt?.serviceId ?? "";
  const selectedAlert = selectedAppt
    ? data?.alertsByEmail[selectedAppt.email.toLowerCase()]
    : undefined;
  const selectedPatientId = selectedAppt
    ? data?.patientIdsByEmail[selectedAppt.email.toLowerCase()] ?? `guest-${selectedAppt.id}`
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
          {doctorInfo && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="text-xs">
                {doctorInfo.name}
              </Badge>
              <Badge variant="outline" className="text-xs">
                {doctorInfo.specialty}
              </Badge>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <HistoryLink href="/doctor/history" label={t.history.linkLabel} />
          <Button
            type="button"
            variant="accent"
            disabled={!data?.doctor}
            onClick={() => setCheckupDialogOpen(true)}
            className="min-h-11 rounded-xl px-4 font-semibold"
          >
            <CalendarPlus aria-hidden="true" className="me-1.5 size-4" />
            <span>{t.checkups.cta}</span>
          </Button>
        </div>
      </header>

      {checkupSuccess && (
        <Alert className="border-primary/30 bg-brand-subtle text-foreground">
          <CheckCircle2 aria-hidden="true" className="size-4 text-brand-primary" />
          <AlertDescription className="flex items-center justify-between gap-2 text-xs sm:text-sm">
            <span>{checkupSuccess}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setCheckupSuccess("")}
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
            appointments: data?.appointments ?? [],
            services: clinic.services,
            doctors: data?.doctor ? [data.doctor] : clinic.doctors,
            alertsByEmail: data?.alertsByEmail,
            onAppointmentSynced: markCalendarSynced,
            showPhone: true,
            showAccountPhoneFilters: true,
            callbackURL: "/doctor/schedule",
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
                      {t.checkups.badge}
                    </Badge>
                  )}
                  <AppointmentStatusBadge status={appt.status} />
                  {appt.attendanceConfirmed && (
                    <Badge variant="success" className="text-xs">
                      <CheckCircle2 aria-hidden="true" className="size-3" />
                      {copy.attendanceConfirmed}
                    </Badge>
                  )}
                </div>

                <p className="text-sm font-medium text-brand-link">{selectedServiceTitle}</p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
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
                      {appt.phone}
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

                <DoctorMedicalAlertPanel alert={selectedAlert} />
              </div>

              <div className="flex shrink-0 flex-col gap-2.5 lg:items-end">
                <DoctorStatusActions
                  appointment={appt}
                  updating={updatingId === appt.id}
                  onTransition={(nextStatus) => transitionAppointment(appt.id, nextStatus)}
                />

                <div className="flex flex-wrap items-center gap-2">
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
                    href={`/doctor/patients?patientId=${encodeURIComponent(selectedPatientId)}`}
                    prefetch
                    className={buttonVariants({
                      variant: "accent",
                      size: "sm",
                      className: "min-h-11 rounded-xl px-3.5 text-xs font-semibold",
                    })}
                  >
                    <span>{copy.openChart}</span>
                    <ArrowRight aria-hidden="true" className="ms-1.5 size-4 rtl:rotate-180" />
                  </Link>
                </div>
              </div>
            </div>
          )}
        />
      )}

      {data?.doctor && (
        <ScheduleCheckupDialog
          open={checkupDialogOpen}
          onOpenChange={setCheckupDialogOpen}
          services={clinic.services}
          doctors={[data.doctor]}
          fixedDoctorId={data.doctor.id}
          apiEndpoint="/api/doctor/checkups"
          onScheduled={(created) => {
            setSelectedId(created.id);
            setCheckupSuccess(
              interpolate(t.checkups.successNotice, {
                patient: created.patientName,
                date: created.date,
                time: created.time,
              })
            );
            void reload();
          }}
        />
      )}
    </motion.div>
    </DashboardMotionRoot>
  );
}

export default DoctorSchedule;
