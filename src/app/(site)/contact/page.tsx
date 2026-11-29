import type { Metadata } from "next";
import { ContactUs } from "@/features/public/contact-us";
import { dictionaries } from "@/i18n/dictionaries";
import { defaultLocale } from "@/i18n/locales";

export const metadata: Metadata = dictionaries[defaultLocale].meta.pages.contact;

export default function Page() {
  return <ContactUs />;
}
