import type { Metadata } from "next";
import { Suspense } from "react";
import {
  DoctorProfileFallback,
  DoctorsDirectoryOrProfile,
} from "@/features/public/doctor-profile";
import { dictionaries } from "@/i18n/dictionaries";
import { defaultLocale } from "@/i18n/locales";

export const metadata: Metadata = dictionaries[defaultLocale].meta.pages.doctors;

export default function Page() {
  return (
    <Suspense fallback={<DoctorProfileFallback />}>
      <DoctorsDirectoryOrProfile />
    </Suspense>
  );
}
