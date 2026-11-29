import type { Metadata } from "next";
import { ServiceDirectory } from "@/features/public/service-directory";
import { dictionaries } from "@/i18n/dictionaries";
import { defaultLocale } from "@/i18n/locales";

export const metadata: Metadata = dictionaries[defaultLocale].meta.pages.services;

export default function Page() {
  return <ServiceDirectory />;
}
