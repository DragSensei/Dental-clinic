import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { ReceptionistAppointmentDetail } from "@/features/receptionist/receptionist-appointment-detail";

export const instant = false;

type RouteProps = { params: Promise<{ id: string }> };

async function ResolvedAppointment({ params }: RouteProps) {
  const { id } = await params;
  return <ReceptionistAppointmentDetail id={id} />;
}

export default function ReceptionistAppointmentDetailPage({ params }: RouteProps) {
  return (
    <Suspense fallback={<Skeleton label="Loading appointment…" className="h-80 max-w-7xl rounded-2xl border border-border" />}>
      <ResolvedAppointment params={params} />
    </Suspense>
  );
}
