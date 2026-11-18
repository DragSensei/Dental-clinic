"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ExpandableCard } from "@/components/shared/expandable-card";
import {
  SERVICE_CARD_EXPANDED_CLASS,
  SERVICE_FALLBACK_IMAGE,
  ServiceDetailBody,
} from "@/components/shared/service-detail-body";
import { localizedService } from "@/data/mock/localized-copy";
import { useClinic } from "@/data/use-clinic";
import { useI18n } from "@/i18n/locale-provider";

export function CareGuide() {
  const { services } = useClinic();
  const { locale, t } = useI18n();

  return (
    <section
      aria-labelledby="care-title"
      className="scroll-mt-32 bg-background px-5 py-14 sm:px-8 sm:py-20 lg:px-12 lg:py-24 2xl:px-16"
      data-reveal="section"
      id="care"
    >
      <div className="mx-auto w-full max-w-none">
        <div className="mx-auto max-w-2xl text-center" data-reveal="content">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-primary">
            {t.landing.careGuide.eyebrow}
          </p>
          <h2
            className="font-display mt-3 text-3xl font-semibold leading-[1.08] tracking-tight text-foreground sm:text-5xl lg:text-6xl"
            id="care-title"
          >
            {t.landing.careGuide.title}
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
            {t.landing.careGuide.body}
          </p>
          <p className="mt-2 text-xs leading-6 text-muted-foreground">
            {t.landing.careGuide.clickHint}
          </p>
        </div>

        {services.length ? (
          <div className="mt-12 grid gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 xl:gap-6">
            {services.slice(0, 5).map((service) => {
              const copy = localizedService(service, locale);
              return (
                <ExpandableCard
                  key={service.id}
                  title={copy.title}
                  src={service.image || SERVICE_FALLBACK_IMAGE}
                  description={copy.description}
                  category={copy.categoryLabel}
                  duration={service.durationMinutes}
                  className="p-4 sm:p-5"
                  classNameExpanded={SERVICE_CARD_EXPANDED_CLASS}
                >
                  <ServiceDetailBody
                    serviceId={service.id}
                    durationMinutes={service.durationMinutes}
                    description={copy.description}
                    extendedDetails={copy.extendedDetails}
                  />
                </ExpandableCard>
              );
            })}
          </div>
        ) : (
          <p className="mt-10 rounded-2xl border border-brand-border p-7 text-sm text-muted-foreground">
            {t.landing.careGuide.empty}
          </p>
        )}

        <div className="mt-10 text-center">
          <Link
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-brand-border px-6 text-sm font-semibold text-brand-primary hover:bg-brand-subtle focus-visible:outline-2 focus-visible:outline-ring transition-colors"
            href="/services"
          >
            <span>{t.landing.careGuide.viewAll}</span>
            <ArrowRight className="size-4 rtl:-scale-x-100" />
          </Link>
        </div>
      </div>
    </section>
  );
}
