"use client";

import { useMemo } from "react";
import { AppointmentHistoryView } from "@/components/shared/appointment-history-view";
import { useClinic } from "@/data/use-clinic";
import { useSession } from "@/data/use-session";
import { useI18n } from "@/i18n/locale-provider";

export function PatientHistory() {
  const clinic = useClinic();
  const { signedInEmail } = useSession();
  const { t } = useI18n();

  const email = (signedInEmail || "mariam.a@example.com").trim().toLowerCase();

  const patientAppointments = useMemo(
    () =>
      clinic.appointments.filter(
        (appt) => appt.email.trim().toLowerCase() === email
      ),
    [clinic.appointments, email]
  );

  return (
    <AppointmentHistoryView
      role="patient"
      appointments={patientAppointments}
      services={clinic.services}
      doctors={clinic.doctors}
      backHref="/patient/appointments"
      backLabel={t.history.backToAppointments}
    />
  );
}

export default PatientHistory;
