"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ClinicError } from "@/data/clinic-repository";
import { useHydrationSafeNow } from "@/components/shared/clinic-big-calendar/calendar-hooks";
import { apiJson } from "@/lib/client-api";
import { useClinic } from "@/data/use-clinic";
import { useSession } from "@/data/use-session";
import {
  visitReasonCategories,
  type Appointment,
  type VisitReasonCategory,
} from "@/data/clinic-contracts";
import { errorKeyFrom } from "@/i18n/errors";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import {
  evaluateCancellationPolicy,
  getMissedPatientAppointments,
  getPatientUserAppointments,
  getUpcomingPatientAppointments,
  resolvePatientBookingDoctorId,
  resolvePatientEmail,
} from "./patient-helpers";

export function usePatientAppointmentsState() {
  const searchParams = useSearchParams();
  const { signedInEmail, name } = useSession();
  const clinic = useClinic();
  const { locale, formatDate, formatTime, t } = useI18n();
  const { mounted, now } = useHydrationSafeNow();
  const nowMs = now.getTime();

  const { email } = resolvePatientEmail(signedInEmail);
  const userAccount = clinic.accounts.find((a) => a.email.toLowerCase() === email.toLowerCase());
  const patientPhone = userAccount?.phone || "+20 10 1234 5678";

  // Tab State: "manage" vs "book"
  const defaultTab = searchParams.get("book") === "1" ? "book" : "manage";
  const [activeTab, setActiveTab] = useState<"manage" | "book">(defaultTab);

  // Booking Flow State
  const initialReason = (searchParams.get("reason") as VisitReasonCategory) || "new-exam";
  const matchedReason =
    visitReasonCategories.find((c) => c.id === initialReason) ?? visitReasonCategories[0];

  const [selectedReasonCategory, setSelectedReasonCategory] = useState<VisitReasonCategory>(
    matchedReason.id
  );
  const [selectedServiceId, setSelectedServiceId] = useState<string>(
    searchParams.get("serviceId") || matchedReason.serviceId
  );
  const [anyAvailableDoctor, setAnyAvailableDoctor] = useState(true);
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>("");
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [selectedTime, setSelectedTime] = useState<string>("");
  const [symptomNote, setSymptomNote] = useState<string>("");
  const [bookingPending, setBookingPending] = useState(false);

  // Reschedule Dialog State
  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>("");
  const [rescheduleTime, setRescheduleTime] = useState<string>("");
  const [reschedulePending, setReschedulePending] = useState(false);

  // Cancellation Dialog State
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);
  const [simulateUnder24h, setSimulateUnder24h] = useState(false);
  const [cancelPending, setCancelPending] = useState(false);

  // Syncing & attendance confirmation tracker
  const [selectedCalendarId, setSelectedCalendarId] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [calendarSyncError, setCalendarSyncError] = useState("");

  const handleConfirmAttendance = async (appointmentId: string) => {
    setCalendarSyncError("");
    setConfirmingId(appointmentId);
    try {
      await clinic.confirmAppointmentAttendance(appointmentId);
    } catch (err) {
      if (err instanceof ClinicError && err.code === "confirmation_window_closed") {
        setCalendarSyncError(
          interpolate(t.patient.overview.confirmWindowLocked, {
            hours: clinic.attendanceConfirmWindowHours,
          })
        );
      } else {
        setCalendarSyncError(t.patient.overview.confirmFailed);
      }
    } finally {
      setConfirmingId(null);
    }
  };

  // React to URL query params
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const book = searchParams.get("book");
      const reason = searchParams.get("reason") as VisitReasonCategory;
      const rescheduleId = searchParams.get("reschedule");

      if (book === "1") {
        setActiveTab("book");
      } else {
        setActiveTab("manage");
      }
      if (reason && visitReasonCategories.some((c) => c.id === reason)) {
        setSelectedReasonCategory(reason);
        const cat = visitReasonCategories.find((c) => c.id === reason);
        if (cat) setSelectedServiceId(cat.serviceId);
      }
      if (rescheduleId) {
        const found = clinic.appointments.find((a) => a.id === rescheduleId);
        if (found) {
          const openDates = clinic.getAvailableDates(found.serviceId, found.doctorId);
          setRescheduleTarget(found);
          setRescheduleDate(openDates.includes(found.date) ? found.date : "");
          setRescheduleTime(openDates.includes(found.date) ? found.time : "");
        }
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [searchParams, clinic]);

  const handleCategoryChange = (val: VisitReasonCategory) => {
    setSelectedReasonCategory(val);
    const cat = visitReasonCategories.find((c) => c.id === val);
    if (cat) {
      setSelectedServiceId(cat.serviceId);
      setSelectedDate("");
      setSelectedTime("");
    }
  };

  const availableDates = useMemo(() => {
    if (!selectedServiceId) return [];
    if (anyAvailableDoctor) {
      return clinic.getAvailableDatesForAnyDoctor(selectedServiceId);
    }
    return selectedDoctorId ? clinic.getAvailableDates(selectedServiceId, selectedDoctorId) : [];
  }, [clinic, selectedServiceId, anyAvailableDoctor, selectedDoctorId]);

  const availableSlotsForDate = useMemo(() => {
    if (!selectedServiceId || !selectedDate) return [];
    if (anyAvailableDoctor) {
      return clinic.getAvailableSlotsForAnyDoctor(selectedServiceId, selectedDate);
    }
    const rawSlots = clinic.getAvailableSlots(selectedServiceId, selectedDoctorId, selectedDate);
    const doc = clinic.doctors.find((d) => d.id === selectedDoctorId);
    return rawSlots.map((time) => ({
      time,
      doctorId: selectedDoctorId,
      doctorName: doc?.name || "Dr. Assigned",
    }));
  }, [clinic, selectedServiceId, selectedDate, anyAvailableDoctor, selectedDoctorId]);

  const resolvedDoctorId = useMemo(
    () =>
      resolvePatientBookingDoctorId({
        anyAvailableDoctor,
        selectedDoctorId,
        availableSlotsForDate,
        selectedTime,
        doctors: clinic.doctors,
      }),
    [anyAvailableDoctor, selectedDoctorId, availableSlotsForDate, selectedTime, clinic.doctors]
  );

  // Patient Appointments (cancelled visits are excluded from /appointments and live in /patient/history)
  const userAppointments = useMemo(
    () => getPatientUserAppointments(clinic.appointments, email),
    [clinic.appointments, email]
  );

  const upcomingAppointments = useMemo(
    () => (mounted ? getUpcomingPatientAppointments(userAppointments, nowMs) : getUpcomingPatientAppointments(userAppointments, 0)),
    [userAppointments, mounted, nowMs]
  );

  const missedAppointments = useMemo(
    () => (mounted ? getMissedPatientAppointments(userAppointments, nowMs) : []),
    [userAppointments, mounted, nowMs]
  );

  const selectedCalendarApt = useMemo(
    () =>
      selectedCalendarId
        ? userAppointments.find((a) => a.id === selectedCalendarId) ?? null
        : null,
    [selectedCalendarId, userAppointments]
  );

  const submitQuickBooking = async (): Promise<Appointment | null> => {
    if (!selectedServiceId || !resolvedDoctorId || !selectedDate || !selectedTime) return null;
    setBookingPending(true);
    try {
      return await clinic.bookAppointment({
        serviceId: selectedServiceId,
        doctorId: resolvedDoctorId,
        date: selectedDate,
        time: selectedTime,
        patientName: name || t.patient.nav.defaultUserName,
        email,
        phone: patientPhone,
        note: symptomNote.trim() || undefined,
        reasonCategory: selectedReasonCategory,
      });
    } catch (err) {
      console.error("Booking error:", err);
      return null;
    } finally {
      setBookingPending(false);
    }
  };

  const handleCalendarSync = async (apt: Appointment) => {
    setSyncingId(apt.id);
    setCalendarSyncError("");
    const s = clinic.services.find((it) => it.id === apt.serviceId);
    const d = clinic.doctors.find((it) => it.id === apt.doctorId);
    try {
      const data = await apiJson<{
        synced?: boolean;
        eventId?: string | null;
        templateUrl?: string;
      }>("/api/google/calendar", {
        method: "POST",
        body: JSON.stringify({
          appointmentId: apt.id,
          title: `Dental Visit - ${s?.title || "Consultation"}`,
          description: `Appointment with ${d?.name || "Dentist"} at BlueHaven Dental.`,
          date: apt.date,
          time: apt.time,
          durationMinutes: s?.durationMinutes ?? 45,
          doctorName: d?.name,
        }),
      });
      if (data.synced) {
        await clinic.markAppointmentCalendarSynced(apt.id, data.eventId ?? undefined);
      } else if (data.templateUrl) {
        window.open(data.templateUrl, "_blank", "noopener,noreferrer");
      }
    } catch {
      setCalendarSyncError(t.patient.overview.googleSyncError);
    } finally {
      setSyncingId(null);
    }
  };

  const handleRescheduleSubmit = async () => {
    if (!rescheduleTarget || !rescheduleDate || !rescheduleTime) return;
    setReschedulePending(true);
    setCalendarSyncError("");
    try {
      await clinic.rescheduleAppointment(rescheduleTarget.id, rescheduleDate, rescheduleTime);
      setRescheduleTarget(null);
    } catch (err) {
      const key = errorKeyFrom(err, "reschedule_failed");
      setCalendarSyncError(t.errors[key] || t.errors.reschedule_failed);
    } finally {
      setReschedulePending(false);
    }
  };

  const handleCancelSubmit = async () => {
    if (!cancelTarget) return;
    setCancelPending(true);
    try {
      await clinic.cancelAppointment(cancelTarget.id);
      setTimeout(() => {
        setCancelTarget(null);
        setCancelPending(false);
      }, 400);
    } catch (err) {
      console.error("Cancellation error:", err);
      setCancelPending(false);
    }
  };

  const cancelPolicyResult = useMemo(
    () =>
      evaluateCancellationPolicy(cancelTarget, simulateUnder24h, (apt) =>
        clinic.canCancelAppointment(apt)
      ),
    [cancelTarget, simulateUnder24h, clinic]
  );

  const openRescheduleDialog = (apt: Appointment) => {
    if (apt.status === "no_show") {
      setActiveTab("book");
      return;
    }
    const openDates = clinic.getAvailableDates(apt.serviceId, apt.doctorId);
    setRescheduleTarget(apt);
    setRescheduleDate(openDates.includes(apt.date) ? apt.date : "");
    setRescheduleTime(openDates.includes(apt.date) ? apt.time : "");
  };

  const openCancelDialog = (apt: Appointment) => {
    setCancelTarget(apt);
    setSimulateUnder24h(false);
  };

  return {
    clinic,
    locale,
    formatDate,
    formatTime,
    t,
    email,
    name,
    patientPhone,
    activeTab,
    setActiveTab,
    matchedReason,
    selectedReasonCategory,
    selectedServiceId,
    anyAvailableDoctor,
    setAnyAvailableDoctor,
    selectedDoctorId,
    setSelectedDoctorId,
    selectedDate,
    setSelectedDate,
    selectedTime,
    setSelectedTime,
    symptomNote,
    setSymptomNote,
    bookingPending,
    availableDates,
    availableSlotsForDate,
    handleCategoryChange,
    submitQuickBooking,
    userAppointments,
    upcomingAppointments,
    missedAppointments,
    selectedCalendarApt,
    setSelectedCalendarId,
    syncingId,
    confirmingId,
    calendarSyncError,
    setCalendarSyncError,
    handleConfirmAttendance,
    handleCalendarSync,
    rescheduleTarget,
    setRescheduleTarget,
    rescheduleDate,
    setRescheduleDate,
    rescheduleTime,
    setRescheduleTime,
    reschedulePending,
    openRescheduleDialog,
    handleRescheduleSubmit,
    cancelTarget,
    setCancelTarget,
    simulateUnder24h,
    setSimulateUnder24h,
    cancelPending,
    cancelPolicyResult,
    openCancelDialog,
    handleCancelSubmit,
  };
}
