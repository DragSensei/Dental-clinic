import type { Metadata } from "next";
import { AboutUs } from "@/features/public/about-us";
import { dictionaries } from "@/i18n/dictionaries";
import { defaultLocale } from "@/i18n/locales";

export const metadata: Metadata = dictionaries[defaultLocale].meta.pages.about;

export default function Page() {
  return <AboutUs />;
}
