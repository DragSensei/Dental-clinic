"use client";

import { AppointmentHistoryView } from "@/components/shared/appointment-history-view";
import { useClinic } from "@/data/use-clinic";
import { useI18n } from "@/i18n/locale-provider";
import { useDoctorOverviewData } from "./doctor-working-hours";

export function DoctorHistory() {
  const clinic = useClinic();
  const { t } = useI18n();
  const { data, loading, errorMsg, reload } = useDoctorOverviewData();

  return (
    <AppointmentHistoryView
      role="doctor"
      appointments={data?.appointments ?? []}
      services={clinic.services}
      doctors={data?.doctor ? [data.doctor] : clinic.doctors}
      loading={loading}
      error={errorMsg}
      onRetry={reload}
      backHref="/doctor/schedule"
      backLabel={t.history.backToSchedule}
      detailHrefFor={(appt) => {
        const patientId =
          data?.patientIdsByEmail[appt.email.toLowerCase()] ?? `guest-${appt.id}`;
        return `/doctor/patients?patientId=${encodeURIComponent(patientId)}`;
      }}
      detailLabel={t.history.openChart}
    />
  );
}

export default DoctorHistory;
