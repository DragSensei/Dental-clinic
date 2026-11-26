import { Suspense } from "react";
import {
  DoctorPatientChartFallback,
  DoctorPatientChartFromSearchParams,
} from "@/features/doctor/doctor-patient-chart";

export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={<DoctorPatientChartFallback />}>
      <DoctorPatientChartFromSearchParams />
    </Suspense>
  );
}
