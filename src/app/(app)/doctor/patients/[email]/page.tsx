import { Suspense } from "react";
import {
  DoctorPatientChart,
  DoctorPatientChartFallback,
} from "@/features/doctor/doctor-patient-chart";

export const instant = false;

type RouteProps = { params: Promise<{ email: string }> };

async function ResolvedPatientChart({ params }: RouteProps) {
  const { email } = await params;
  let decodedEmail = email;
  try {
    decodedEmail = decodeURIComponent(email);
  } catch {
    decodedEmail = email;
  }
  return <DoctorPatientChart patientEmail={decodedEmail} />;
}

export default function Page({ params }: RouteProps) {
  return (
    <Suspense fallback={<DoctorPatientChartFallback />}>
      <ResolvedPatientChart params={params} />
    </Suspense>
  );
}
