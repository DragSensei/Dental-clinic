"use client";

import { useCallback, useEffect, useState } from "react";
import { AppointmentHistoryView } from "@/components/shared/appointment-history-view";
import type { Appointment } from "@/data/mock/catalog";
import { useClinic } from "@/data/use-clinic";
import { errorKeyFrom } from "@/i18n/errors";
import { useI18n } from "@/i18n/locale-provider";
import { fetchReceptionistAppointments } from "./receptionist-shared";

export function ReceptionistHistory() {
  const clinic = useClinic();
  const { t } = useI18n();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const data = await fetchReceptionistAppointments();
      setAppointments(data.appointments);
    } catch (err) {
      const key = errorKeyFrom(err, "submit_failed");
      setErrorMsg(t.errors[key] || t.receptionist.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [t.errors, t.receptionist.loadFailed]);

  useEffect(() => {
    let active = true;
    fetchReceptionistAppointments()
      .then((data) => {
        if (!active) return;
        setAppointments(data.appointments);
        setErrorMsg("");
      })
      .catch((err) => {
        if (!active) return;
        const key = errorKeyFrom(err, "submit_failed");
        setErrorMsg(t.errors[key] || t.receptionist.loadFailed);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [t.errors, t.receptionist.loadFailed]);

  return (
    <AppointmentHistoryView
      role="receptionist"
      appointments={appointments}
      services={clinic.services}
      doctors={clinic.doctors}
      loading={loading}
      error={errorMsg}
      onRetry={loadHistory}
      backHref="/receptionist/schedule"
      backLabel={t.history.backToSchedule}
    />
  );
}

export default ReceptionistHistory;
