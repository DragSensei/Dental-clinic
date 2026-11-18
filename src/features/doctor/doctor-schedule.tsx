"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Mail,
  Phone,
  X,
} from "lucide-react";
import {
  ClinicBigCalendar,
  syncAppointmentToGoogle,
} from "@/components/shared/clinic-big-calendar";
import { HistoryLink } from "@/components/shared/history-link";
import { ScheduleCheckupDialog } from "@/components/shared/schedule-checkup-dialog";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { Appointment } from "@/data/mock/catalog";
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

  return (
    <div className="max-w-7xl space-y-6">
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
        <div className="flex flex-col gap-6 2xl:grid 2xl:grid-cols-[minmax(0,1fr)_360px] 2xl:items-start">
          {/* Selected Appointment Detail Panel */}
          <div className="order-1 2xl:order-2 2xl:sticky 2xl:top-20">
            <Card className="rounded-2xl border border-border bg-card shadow-xs">
              <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border pb-3">
                <CardTitle className="text-lg font-semibold">{copy.selectedVisitTitle}</CardTitle>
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
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-semibold text-foreground">
                          {selectedAppt.patientName}
                        </h3>
                        {selectedAppt.reasonCategory === "checkup" && (
                          <Badge
                            variant="outline"
                            className="border-sky-500/40 bg-sky-500/12 text-sky-900 dark:text-sky-200 text-xs"
                          >
                            {t.checkups.badge}
                          </Badge>
                        )}
                        <AppointmentStatusBadge status={selectedAppt.status} />
                      </div>
                      <p className="text-sm font-medium text-primary">{selectedServiceTitle}</p>
                      {selectedAppt.attendanceConfirmed && (
                        <Badge variant="success" className="text-xs">
                          <CheckCircle2 aria-hidden="true" className="size-3" />
                          {copy.attendanceConfirmed}
                        </Badge>
                      )}
                    </div>

                    <dl className="space-y-2 rounded-xl border border-border bg-background/60 p-3 text-xs">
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
                        <dd className="truncate font-medium text-foreground">{selectedAppt.email}</dd>
                      </div>
                      {selectedAppt.phone && (
                        <div className="flex items-center justify-between gap-2">
                          <dt className="flex items-center gap-1.5 text-muted-foreground">
                            <Phone aria-hidden="true" className="size-3.5" />
                            <span>{t.labels.phone}</span>
                          </dt>
                          <dd className="font-medium text-foreground tabular-nums">
                            {selectedAppt.phone}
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

                    <DoctorMedicalAlertPanel alert={selectedAlert} />

                    <div className="space-y-2.5 border-t border-border pt-3">
                      <DoctorStatusActions
                        appointment={selectedAppt}
                        updating={updatingId === selectedAppt.id}
                        onTransition={(nextStatus) =>
                          transitionAppointment(selectedAppt.id, nextStatus)
                        }
                      />

                      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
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

                        <Link
                          href={`/doctor/patients/${encodeURIComponent(selectedAppt.email)}`}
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
              appointments={data?.appointments ?? []}
              services={clinic.services}
              doctors={data?.doctor ? [data.doctor] : clinic.doctors}
              alertsByEmail={data?.alertsByEmail}
              selectedAppointmentId={selectedId}
              onSelectAppointment={(appt) => setSelectedId(appt.id)}
              onAppointmentSynced={markCalendarSynced}
              showAccountPhoneFilters
              callbackURL="/doctor/schedule"
            />
          </div>
        </div>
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
    </div>
  );
}

export default DoctorSchedule;
