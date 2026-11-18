"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { MotionConfig } from "motion/react";
import {
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Mail,
  Phone,
  Stethoscope,
  X,
} from "lucide-react";
import {
  ClinicBigCalendar,
  getAppointmentStatusBadgeClass,
} from "@/components/shared/clinic-big-calendar";
import { HistoryLink } from "@/components/shared/history-link";
import { ScheduleCheckupDialog } from "@/components/shared/schedule-checkup-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Appointment } from "@/data/mock/catalog";
import { hydrateAppointments } from "@/data/clinic-repository";
import { useClinic } from "@/data/use-clinic";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { PageTitle, Panel, useDateLabel } from "@/features/admin/admin-ui";

export function Calendar({
  appointments,
  serviceFor,
  doctorFor,
}: {
  appointments: readonly Appointment[];
  serviceFor: (id: string) => string;
  doctorFor: (id: string) => string;
}) {
  const { services, doctors } = useClinic();
  const { formatTime, t } = useI18n();
  const dateLabel = useDateLabel();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [syncedOverrides, setSyncedOverrides] = useState<Record<string, string | null>>({});
  const [checkupDialogOpen, setCheckupDialogOpen] = useState(false);
  const [checkupSuccess, setCheckupSuccess] = useState("");

  const mergedAppointments = useMemo(
    () =>
      appointments
        .filter((appt) => appt.status !== "cancelled")
        .map((appt) =>
          appt.id in syncedOverrides
            ? {
                ...appt,
                calendarSynced: true,
                googleEventId: syncedOverrides[appt.id] ?? appt.googleEventId,
              }
            : appt
        ),
    [appointments, syncedOverrides]
  );

  const selectedAppointment = useMemo(
    () =>
      selectedId
        ? mergedAppointments.find((item) => item.id === selectedId) ?? null
        : null,
    [mergedAppointments, selectedId]
  );

  return (
    <MotionConfig reducedMotion="user">
      <PageTitle
        title={t.admin.calendar.title}
        description={t.admin.calendar.description}
        action={
          <div className="flex flex-wrap items-center gap-3">
            <HistoryLink href="/admin/history" label={t.history.linkLabel} />
            <Button
              type="button"
              variant="accent"
              onClick={() => setCheckupDialogOpen(true)}
              className="min-h-11 rounded-xl px-4 font-semibold"
            >
              <CalendarCheck2 aria-hidden="true" className="me-1.5 size-4" />
              <span>{t.checkups.cta}</span>
            </Button>
          </div>
        }
      />

      {checkupSuccess && (
        <Alert className="mb-4 border-primary/30 bg-brand-subtle text-foreground">
          <CheckCircle2 aria-hidden="true" className="size-4 text-brand-primary" />
          <AlertDescription className="flex items-center justify-between gap-2 text-sm">
            <span>{checkupSuccess}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setCheckupSuccess("")}
              className="min-h-11 text-xs"
            >
              {t.receptionist.dismiss}
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <div className="space-y-6">
        <Panel>
          <ClinicBigCalendar
            appointments={mergedAppointments}
            services={services}
            doctors={doctors}
            selectedAppointmentId={selectedId}
            onSelectAppointment={(appt) => setSelectedId(appt.id)}
            onAppointmentSynced={(apptId, eventId) => {
              setSyncedOverrides((prev) => ({ ...prev, [apptId]: eventId ?? null }));
              void hydrateAppointments();
            }}
            showDoctor
            showPhone
            showAccountPhoneFilters
            callbackURL="/admin/calendar"
          />
        </Panel>

        <Card className="rounded-2xl border border-border bg-card shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border pb-3">
            <CardTitle className="text-lg font-semibold">
              {t.admin.calendar.selectedTitle}
            </CardTitle>
            {selectedAppointment && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t.admin.calendar.closeSelection}
                onClick={() => setSelectedId(null)}
                className="min-h-11 min-w-11 rounded-xl"
              >
                <X aria-hidden="true" className="size-4" />
              </Button>
            )}
          </CardHeader>

          <CardContent className="p-5">
            {!selectedAppointment ? (
              <p className="text-sm text-muted-foreground">
                {t.admin.calendar.selectedPrompt}
              </p>
            ) : (
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold text-foreground">
                      {selectedAppointment.patientName}
                    </h2>
                    {selectedAppointment.reasonCategory === "checkup" && (
                      <Badge
                        variant="outline"
                        className="border-sky-500/40 bg-sky-500/12 text-sky-900 dark:text-sky-200 text-xs"
                      >
                        <CalendarCheck2 aria-hidden="true" className="size-3.5" />
                        {t.checkups.badge}
                      </Badge>
                    )}
                    <Badge
                      variant="outline"
                      className={getAppointmentStatusBadgeClass(selectedAppointment.status)}
                    >
                      {t.status[selectedAppointment.status]}
                    </Badge>
                    {selectedAppointment.attendanceConfirmed && (
                      <Badge variant="success" className="text-xs">
                        <CheckCircle2 aria-hidden="true" className="size-3.5" />
                        {t.receptionist.patientConfirmedBadge}
                      </Badge>
                    )}
                  </div>

                  <p className="text-sm font-medium text-primary">
                    {serviceFor(selectedAppointment.serviceId)}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Stethoscope aria-hidden="true" className="size-3.5" />
                      {doctorFor(selectedAppointment.doctorId)}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock aria-hidden="true" className="size-3.5" />
                      {dateLabel(selectedAppointment.date)} ·{" "}
                      {formatTime(selectedAppointment.time)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Mail aria-hidden="true" className="size-3.5" />
                      {selectedAppointment.email}
                    </span>
                    {selectedAppointment.phone && (
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Phone aria-hidden="true" className="size-3.5" />
                        {selectedAppointment.phone}
                      </span>
                    )}
                  </div>
                </div>

                <Link
                  href={`/admin/appointments/${selectedAppointment.id}`}
                  className={buttonVariants({
                    variant: "accent",
                    className: "min-h-11 shrink-0 rounded-xl px-4 font-semibold",
                  })}
                >
                  <span>{t.admin.calendar.viewDetails}</span>
                  <ArrowRight aria-hidden="true" className="ms-1.5 size-4 rtl:rotate-180" />
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <ScheduleCheckupDialog
        open={checkupDialogOpen}
        onOpenChange={setCheckupDialogOpen}
        services={services}
        doctors={doctors}
        apiEndpoint="/api/receptionist/appointments"
        onScheduled={(created) => {
          setSelectedId(created.id);
          setCheckupSuccess(
            interpolate(t.checkups.successNotice, {
              patient: created.patientName,
              date: created.date,
              time: created.time,
            })
          );
          void hydrateAppointments();
        }}
      />
    </MotionConfig>
  );
}
