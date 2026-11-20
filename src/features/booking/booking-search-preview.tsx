"use client";

import { CalendarDays, MapPin, ArrowRight, Smile } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { localizedClinic } from "@/data/mock/localized-copy";
import { useI18n } from "@/i18n/locale-provider";
import { cn } from "@/lib/utils";

export function BookingSearchPreview() {
  const { locale, t } = useI18n();
  const search = localizedClinic(locale).search;
  const searchFields = [
    { label: t.landing.search.where, value: search.area, icon: MapPin },
    { label: t.landing.search.visitType, value: search.visit, icon: Smile },
    { label: t.landing.search.when, value: search.time, icon: CalendarDays },
  ];
  return (
    <section aria-labelledby="search-preview-title" className="relative z-10 mx-auto w-full max-w-none scroll-mt-28 px-0" data-reveal="card" id="booking-preview">
      <h2 className="sr-only" id="search-preview-title">{t.landing.search.heading}</h2>
      <p className="mb-3 px-2 text-xs leading-5 text-muted-foreground">{t.landing.search.note}</p>
      <div aria-label={t.landing.search.group} className="grid overflow-hidden rounded-[28px] border border-brand-border bg-card shadow-xl shadow-brand-primary/10 sm:grid-cols-3 lg:grid-cols-[1.1fr_1.1fr_1fr_auto]" role="group">
        {searchFields.map(({ label, value, icon: Icon }, index) => (
          <div className={`flex min-h-[76px] items-center gap-3 px-5 py-3 ${index < searchFields.length - 1 ? "border-b border-border sm:border-b-0 lg:border-e" : ""}`} key={label}>
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-brand-primary">
              <Icon aria-hidden="true" className="size-[18px]" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground">{label}</p>
              <p className="mt-1 truncate text-sm text-muted-foreground">{value}</p>
            </div>
          </div>
        ))}
        <div className="flex items-center justify-end p-3 sm:col-span-3 lg:col-span-1">
          <Link
            className={cn(
              buttonVariants({ className: "h-12 w-full gap-2 rounded-full px-6 font-semibold sm:w-auto" }),
              "bg-brand-primary text-background hover:bg-brand-hover dark:text-action-foreground"
            )}
            href="/book"
          >
            {t.landing.search.continue} <ArrowRight aria-hidden="true" className="size-4 rtl:-scale-x-100" />
          </Link>
        </div>
      </div>
    </section>
  );
}
