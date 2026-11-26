import { Suspense } from "react";
import { PortalRouteSkeleton } from "@/components/shared/portal-route-skeleton";
import { ReceptionistPatientFilesFromSearchParams } from "@/features/receptionist/receptionist-patient-files-page";

export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={<PortalRouteSkeleton variant="detail" />}>
      <ReceptionistPatientFilesFromSearchParams />
    </Suspense>
  );
}
