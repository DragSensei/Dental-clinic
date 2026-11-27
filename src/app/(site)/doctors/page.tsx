import { Suspense } from "react";
import {
  DoctorProfileFallback,
  DoctorsDirectoryOrProfile,
} from "@/features/public/doctor-profile";

export default function Page() {
  return (
    <Suspense fallback={<DoctorProfileFallback />}>
      <DoctorsDirectoryOrProfile />
    </Suspense>
  );
}
