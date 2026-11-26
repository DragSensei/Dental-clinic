import type { Locale } from "@/i18n/locales";
import { CLINIC_TIME_ZONE } from "@/lib/clinic-time";

// Western digits keep times, dates, and currency counts consistent across both languages.
export const intlLocale: Readonly<Record<Locale, string>> = { en: "en-US", ar: "ar-u-nu-latn" };

export const SHORT_DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  month: "short",
  day: "numeric",
  year: "numeric",
};

export function interpolate(template: string, values: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

export function formatUtcDate(date: string, locale: Locale, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(intlLocale[locale], { timeZone: "UTC", ...options }).format(new Date(`${date}T12:00:00Z`));
}

export function formatShortDate(date: string, locale: Locale): string {
  return formatUtcDate(date, locale, SHORT_DATE_OPTIONS);
}

export function formatUtcTime(time: string, locale: Locale): string {
  return new Intl.DateTimeFormat(intlLocale[locale], { timeZone: "UTC", hour: "numeric", minute: "2-digit" }).format(new Date(`2000-01-01T${time}:00Z`));
}

/**
 * Formats an EGP amount with locale-appropriate grouping and Western numerals.
 */
export function formatEgp(amount: number, locale: Locale, currencyLabel: string): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat(intlLocale[locale]).format(safe);
  return `${formatted} ${currencyLabel}`;
}

/**
 * Formats an ISO timestamp or Date in Africa/Cairo with Western numerals.
 */
export function formatCairoTimestamp(isoOrDate: string | Date, locale: Locale): string {
  const parsed = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) {
    return typeof isoOrDate === "string" ? isoOrDate : "";
  }
  return new Intl.DateTimeFormat(intlLocale[locale], {
    timeZone: CLINIC_TIME_ZONE,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(parsed);
}
