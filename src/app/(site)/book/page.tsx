import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingFallback, BookingFlow } from "@/features/booking-flow/booking-flow";
import { dictionaries } from "@/i18n/dictionaries";
import { defaultLocale } from "@/i18n/locales";

export const metadata: Metadata = dictionaries[defaultLocale].meta.pages.book;

export default function BookPage() {
  return <Suspense fallback={<BookingFallback />}><BookingFlow /></Suspense>;
}
