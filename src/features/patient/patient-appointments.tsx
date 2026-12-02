"use client";

import { Suspense, useMemo } from "react";
import { useRouter } from "next/navigation";
import { MotionConfig, motion } from "motion/react";
import { AlertTriangle, CalendarCheck2, CalendarPlus, Check, RefreshCw } from "lucide-react";
import {
  getAppointmentStatusBadgeClass,
  useHydrationSafeNow,
} from "@/components/shared/clinic-big-calendar";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { DashboardCalendarSection } from "@/components/shared/dashboard-calendar-section";
import { HistoryLink } from "@/components/shared/history-link";
import { usePortalNavigation } from "@/components/shared/portal-navigation-context";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import { interpolate } from "@/i18n/format";
import {
  ACTIVE_APPOINTMENT_STATUSES,
  getEffectiveAppointmentStatus,
} from "@/lib/appointment-transitions";
import { findNextActivePatientAppointment } from "@/lib/clinic-view-filters";
import { PatientCancelDialog, PatientRescheduleDialog } from "./patient-appointment-dialogs";
import { PatientBookingWizard } from "./patient-booking-wizard";
import { useResolvedConsultationDetails } from "./patient-consultation-shared";
import { getDoctorInitials } from "./patient-helpers";
import { PatientVisitActionBar } from "./patient-visit-action-bar";
import { usePatientAppointmentsState } from "./use-patient-appointments";

function PatientAppointmentsContent() {
  const router = useRouter();
  const { beginNavigation } = usePortalNavigation();
  const state = usePatientAppointmentsState();
  const { clinic, locale, formatDate, formatTime, t, email, name, patientPhone } = state;
  const { mounted, now } = useHydrationSafeNow();
  const nowMs = now.getTime();

  const nextBookedApt = useMemo(
    () => findNextActivePatientAppointment(clinic.appointments, email, mounted ? nowMs : 0),
    [clinic.appointments, email, mounted, nowMs]
  );
  const { doctorName: nextBookedDoctorName, serviceTitle: nextBookedServiceTitle } =
    useResolvedConsultationDetails(nextBookedApt);

  const handleBookAppointment = async () => {
    const booked = await state.submitQuickBooking();
    if (!booked) return;
    const params = new URLSearchParams({
      booked: "1",
      bookedId: booked.id,
      bookedDate: booked.date,
      bookedTime: booked.time,
    });
    beginNavigation(`/patient/overview?${params.toString()}`);
    router.push(`/patient/overview?${params.toString()}`);
  };

  return (
    <MotionConfig reducedMotion="user">
      <Tabs
        value={state.activeTab}
        onValueChange={(v) => state.setActiveTab(v as "manage" | "book")}
        className="w-full gap-0 space-y-8"
      >
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
        >
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              {t.patient.booking.title}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {t.patient.booking.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <HistoryLink href="/patient/history" label={t.history.linkLabel} />
            <TabsList className="rounded-2xl p-1 bg-muted flex-wrap h-auto shrink-0">
              <TabsTrigger value="manage" className="rounded-xl text-xs font-semibold px-3 sm:px-4 min-h-11">
                <CalendarCheck2 className="size-3.5 me-1.5" />
                {t.patient.booking.tabManage}
                {state.upcomingAppointments.length > 0 && (
                  <span className="ms-1.5 inline-flex size-5 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-brand-link tabular-nums">
                    {state.upcomingAppointments.length}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="book" className="rounded-xl text-xs font-semibold px-3 sm:px-4 min-h-11">
                <CalendarPlus className="size-3.5 me-1.5" />
                {t.patient.booking.tabBook}
              </TabsTrigger>
            </TabsList>
          </div>
        </motion.div>

        {state.calendarSyncError && (
          <AlertErrorWithEverything
            description={state.calendarSyncError}
            onDismiss={() => state.setCalendarSyncError("")}
            dismissLabel={t.patient.booking.dismiss}
          />
        )}

        {/* TAB 1: MANAGE APPOINTMENTS */}
        <TabsContent value="manage" className="mt-0">
          <motion.div
            layout
            key="tab-manage"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="space-y-6"
          >
            {/* Patient Big Calendar */}
            <DashboardCalendarSection
              calendarProps={{
                appointments: state.userAppointments,
                services: clinic.services,
                doctors: clinic.doctors,
                primaryLabel: "service",
                showDoctor: true,
                callbackURL: "/patient/appointments",
                onAppointmentSynced: (apptId, eventId) => {
                  void clinic.markAppointmentCalendarSynced(apptId, eventId ?? undefined);
                },
                initialDate:
                  state.upcomingAppointments[0]?.date ?? state.userAppointments[0]?.date,
                title: t.patient.booking.calendarTitle,
                subtitle: t.patient.booking.calendarSubtitle,
              }}
              selectedAppointment={state.selectedCalendarApt}
              onSelectAppointment={(apt) => state.setSelectedCalendarId(apt.id)}
              onClearSelection={() => state.setSelectedCalendarId(null)}
              selectedTitle={t.patient.booking.selectedVisitTitle}
              selectedPrompt={t.patient.booking.selectVisitPrompt}
              closeSelectionLabel={t.patient.booking.closeSelection}
              renderSelectedContent={(apt) => {
                const selService = clinic.services.find((it) => it.id === apt.serviceId);
                const selDoctor = clinic.doctors.find((it) => it.id === apt.doctorId);
                const selServiceTitle = selService
                  ? localizedService(selService, locale).title
                  : t.patient.overview.careDefaultDone;
                const selDoctorName = selDoctor ? localizedDoctor(selDoctor, locale).name : "Dr. Clinician";
                const effectiveStatus = mounted
                  ? getEffectiveAppointmentStatus(apt, nowMs, selService?.durationMinutes)
                  : apt.status;
                const isConfirmedStatus = effectiveStatus === "confirmed";
                return (
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {apt.reasonCategory === "checkup" && (
                          <Badge
                            variant="outline"
                            className="border-primary/40 bg-primary/15 text-brand-link text-xs"
                          >
                            <CalendarCheck2 className="size-3" />
                            {t.checkups.badge}
                          </Badge>
                        )}
                        <Badge
                          variant="outline"
                          className={getAppointmentStatusBadgeClass(effectiveStatus)}
                        >
                          {t.status[effectiveStatus] ?? effectiveStatus}
                        </Badge>
                        {apt.attendanceConfirmed && (
                          <Badge variant="success" className="gap-1 text-xs">
                            <Check className="size-3" />
                            {t.patient.booking.confirmedByPatient}
                          </Badge>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-foreground">{selServiceTitle}</h3>
                      <p className="text-xs text-muted-foreground">
                        {selDoctorName} ·{" "}
                        <span className="tabular-nums font-medium text-foreground">
                          {formatDate(apt.date, {
                            weekday: "short",
                            month: "short",
                            day: "numeric",
                          })}{" "}
                          · {formatTime(apt.time)}
                        </span>
                      </p>
                      {!isConfirmedStatus &&
                        effectiveStatus !== "expired" &&
                        (ACTIVE_APPOINTMENT_STATUSES as readonly string[]).includes(
                          apt.status
                        ) && (
                          <p className="text-xs text-muted-foreground">
                            {interpolate(t.patient.booking.visitLockedInClinic, {
                              status: t.status[effectiveStatus] ?? effectiveStatus,
                            })}
                          </p>
                        )}
                    </div>

                    <PatientVisitActionBar
                      appointment={apt}
                      canConfirmAttendance={clinic.canConfirmAttendance(apt).allowed}
                      attendanceConfirmWindowHours={clinic.attendanceConfirmWindowHours}
                      confirming={state.confirmingId === apt.id}
                      syncing={state.syncingId === apt.id}
                      onConfirmAttendance={() => void state.handleConfirmAttendance(apt.id)}
                      onSyncCalendar={() => void state.handleCalendarSync(apt)}
                      onReschedule={() => state.openRescheduleDialog(apt)}
                      onCancel={() => state.openCancelDialog(apt)}
                    />
                  </div>
                );
              }}
            />

            {/* Upcoming Visits */}
            <div>
              <h2 className="text-lg font-bold text-foreground mb-4">
                {t.patient.booking.upcomingTitle}
              </h2>

              {state.upcomingAppointments.length === 0 ? (
                <Card className="rounded-3xl border border-dashed border-border p-10 text-center">
                  <CalendarCheck2 className="size-12 mx-auto text-muted-foreground/60 mb-3" />
                  <p className="font-semibold text-foreground text-sm">
                    {t.patient.booking.noUpcomingTitle}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
                    {t.patient.booking.noUpcomingDesc}
                  </p>
                  <Button
                    type="button"
                    variant="accent"
                    onClick={() => state.setActiveTab("book")}
                    className="mt-4 min-h-11 rounded-xl text-xs font-semibold"
                  >
                    <CalendarPlus className="size-4 me-1.5" />
                    {t.patient.booking.bookNewAppointmentCta}
                  </Button>
                </Card>
              ) : (
                <div className="grid gap-4">
                  {state.upcomingAppointments.map((apt, index) => {
                    const s = clinic.services.find((it) => it.id === apt.serviceId);
                    const d = clinic.doctors.find((it) => it.id === apt.doctorId);
                    const sTitle = s
                      ? localizedService(s, locale).title
                      : t.patient.overview.careDefaultDone;
                    const dLocalized = d ? localizedDoctor(d, locale) : null;
                    const dName = dLocalized?.name ?? "Dr. Clinician";
                    const dSpecialty = dLocalized?.specialty ?? "";
                    const dImage = dLocalized?.image;

                    return (
                      <motion.div
                        key={apt.id}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.2,
                          delay: Math.min(index * 0.04, 0.16),
                          ease: "easeOut",
                        }}
                        whileHover={{ y: -3 }}
                      >
                        <Card className="rounded-3xl border border-border shadow-xs overflow-hidden transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-md">
                          <div className="p-5 sm:p-6 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                            {/* Info Column */}
                            <div className="flex items-start gap-4">
                              <Avatar className="size-12 border border-border">
                                {dImage && (
                                  <AvatarImage
                                    key={dImage}
                                    src={dImage}
                                    alt={dName}
                                    className="object-cover object-top"
                                  />
                                )}
                                <AvatarFallback>{getDoctorInitials(dName)}</AvatarFallback>
                              </Avatar>
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h3 className="font-bold text-base text-foreground">{sTitle}</h3>
                                  {apt.reasonCategory === "checkup" && (
                                    <Badge
                                      variant="outline"
                                      className="border-primary/40 bg-primary/15 text-brand-link text-xs"
                                    >
                                      <CalendarCheck2 className="size-3" />
                                      {t.checkups.badge}
                                    </Badge>
                                  )}
                                  {apt.attendanceConfirmed ? (
                                    <Badge variant="success" className="text-xs gap-1">
                                      <Check className="size-3" />
                                      {t.patient.booking.confirmedByPatient}
                                    </Badge>
                                  ) : (
                                    <Badge variant="outline" className="text-xs text-primary border-primary/40">
                                      {t.patient.booking.actionRequiredConfirm}
                                    </Badge>
                                  )}
                                  {apt.calendarSynced && (
                                    <Badge variant="secondary" className="text-xs">
                                      {t.patient.booking.calendarSyncedBadge}
                                    </Badge>
                                  )}
                                </div>

                                <p className="text-xs text-muted-foreground">
                                  {dName}{dSpecialty ? ` · ${dSpecialty}` : ""}
                                </p>

                                <p className="text-sm font-semibold text-foreground pt-1 tabular-nums">
                                  {formatDate(apt.date, {
                                    weekday: "short",
                                    month: "short",
                                    day: "numeric",
                                  })}{" "}
                                  · {formatTime(apt.time)}
                                </p>

                                {apt.note && (
                                  <p className="text-xs italic text-muted-foreground pt-0.5">
                                    {t.patient.booking.notePrefix} &ldquo;{apt.note}&rdquo;
                                  </p>
                                )}
                              </div>
                            </div>

                            <PatientVisitActionBar
                              appointment={apt}
                              canConfirmAttendance={clinic.canConfirmAttendance(apt).allowed}
                              attendanceConfirmWindowHours={clinic.attendanceConfirmWindowHours}
                              confirming={state.confirmingId === apt.id}
                              syncing={state.syncingId === apt.id}
                              onConfirmAttendance={() => void state.handleConfirmAttendance(apt.id)}
                              onSyncCalendar={() => void state.handleCalendarSync(apt)}
                              onReschedule={() => state.openRescheduleDialog(apt)}
                              onCancel={() => state.openCancelDialog(apt)}
                              showNonConfirmedStatusBadge
                              className="flex flex-wrap items-center gap-2 pt-2 lg:pt-0"
                            />
                          </div>
                        </Card>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>

            {state.missedAppointments.length > 0 && (
              <div>
                <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-foreground">
                  <AlertTriangle className="size-5 text-destructive" />
                  <span>{t.patient.booking.missedSectionTitle}</span>
                </h2>
                <div className="grid gap-4">
                  {state.missedAppointments.map((apt) => {
                    const s = clinic.services.find((it) => it.id === apt.serviceId);
                    const d = clinic.doctors.find((it) => it.id === apt.doctorId);
                    const sTitle = s
                      ? localizedService(s, locale).title
                      : t.patient.overview.careDefaultDone;
                    const dName = d ? localizedDoctor(d, locale).name : "Dr. Clinician";
                    const effectiveStatus = getEffectiveAppointmentStatus(
                      apt,
                      nowMs,
                      s?.durationMinutes
                    );
                    return (
                      <Card
                        key={apt.id}
                        className="rounded-3xl border border-brand-border bg-accent/30 p-5 sm:p-6 shadow-xs"
                      >
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-bold text-base text-foreground">{sTitle}</h3>
                              <Badge
                                variant="outline"
                                className={getAppointmentStatusBadgeClass(effectiveStatus)}
                              >
                                {t.status[effectiveStatus] ?? effectiveStatus}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {dName} ·{" "}
                              <span className="tabular-nums font-medium text-foreground">
                                {formatDate(apt.date, {
                                  weekday: "short",
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                })}{" "}
                                · {formatTime(apt.time)}
                              </span>
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {t.patient.booking.missedVisitHint}
                            </p>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="accent"
                            onClick={() => state.openRescheduleDialog(apt)}
                            className="min-h-11 shrink-0 rounded-xl px-4 text-xs font-semibold"
                          >
                            <RefreshCw className="size-3.5 me-1.5" />
                            {t.patient.booking.requestRescheduleCta}
                          </Button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </div>
            )}
          </motion.div>
        </TabsContent>

        {/* TAB 2: BOOKING WIZARD */}
        <TabsContent value="book" className="mt-0">
          <PatientBookingWizard
            nextBookedApt={nextBookedApt}
            nextBookedDoctorName={nextBookedDoctorName}
            nextBookedServiceTitle={nextBookedServiceTitle}
            onManageAppointments={() => state.setActiveTab("manage")}
            onRescheduleNext={state.openRescheduleDialog}
            matchedReasonDurationMinutes={state.matchedReason.durationMinutes}
            selectedReasonCategory={state.selectedReasonCategory}
            onCategoryChange={state.handleCategoryChange}
            doctors={clinic.doctors}
            selectedServiceId={state.selectedServiceId}
            anyAvailableDoctor={state.anyAvailableDoctor}
            onAnyAvailableChange={(checked) => {
              state.setAnyAvailableDoctor(checked);
              if (!checked) {
                const eligible = clinic.doctors.filter((d) =>
                  d.serviceIds.includes(state.selectedServiceId)
                );
                if (eligible.length > 0) {
                  state.setSelectedDoctorId(eligible[0].id);
                }
              }
              state.setSelectedDate("");
              state.setSelectedTime("");
            }}
            selectedDoctorId={state.selectedDoctorId}
            onSelectDoctor={(docId) => {
              state.setSelectedDoctorId(docId);
              state.setSelectedDate("");
              state.setSelectedTime("");
            }}
            availableDates={state.availableDates}
            selectedDate={state.selectedDate}
            onSelectDate={(dateStr) => {
              state.setSelectedDate(dateStr);
              state.setSelectedTime("");
            }}
            availableSlotsForDate={state.availableSlotsForDate}
            selectedTime={state.selectedTime}
            onSelectTime={state.setSelectedTime}
            symptomNote={state.symptomNote}
            onSymptomNoteChange={state.setSymptomNote}
            patientDisplayName={name || t.patient.nav.defaultUserName}
            patientEmail={email}
            patientPhone={patientPhone}
            bookingPending={state.bookingPending}
            onBookAppointment={() => void handleBookAppointment()}
          />
        </TabsContent>

        <PatientRescheduleDialog
          target={state.rescheduleTarget}
          onClose={() => state.setRescheduleTarget(null)}
          services={clinic.services}
          doctors={clinic.doctors}
          rescheduleDate={state.rescheduleDate}
          onDateChange={state.setRescheduleDate}
          rescheduleTime={state.rescheduleTime}
          onTimeChange={state.setRescheduleTime}
          getAvailableDates={clinic.getAvailableDates}
          getAvailableSlots={clinic.getAvailableSlots}
          pending={state.reschedulePending}
          onSubmit={() => void state.handleRescheduleSubmit()}
        />

        <PatientCancelDialog
          target={state.cancelTarget}
          onClose={() => state.setCancelTarget(null)}
          simulateUnder24h={state.simulateUnder24h}
          onSimulateChange={state.setSimulateUnder24h}
          policyResult={state.cancelPolicyResult}
          pending={state.cancelPending}
          onHoldComplete={() => void state.handleCancelSubmit()}
        />
      </Tabs>
    </MotionConfig>
  );
}

export function PatientAppointments() {
  return (
    <Suspense fallback={<div role="status" className="p-8 text-sm text-muted-foreground">Loading patient appointments...</div>}>
      <PatientAppointmentsContent />
    </Suspense>
  );
}

export default PatientAppointments;
