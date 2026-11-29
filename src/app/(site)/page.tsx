import type { Metadata } from "next";
import { BookingPreview } from "@/features/booking/booking-preview";
import { dictionaries } from "@/i18n/dictionaries";
import { defaultLocale } from "@/i18n/locales";

export const metadata: Metadata = dictionaries[defaultLocale].meta.pages.home;

export default function Page() {
  return <BookingPreview />;
}
