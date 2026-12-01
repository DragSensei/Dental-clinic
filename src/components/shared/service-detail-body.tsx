"use client";

import Link from "next/link";
import { CalendarCheck } from "lucide-react";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import type { Service } from "@/data/clinic-contracts";

export const SERVICE_FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1629909613654-28e377c37b09?auto=format&fit=crop&w=800&q=80";

export const SERVICE_CARD_EXPANDED_CLASS =
  "[&_h4]:text-foreground [&_h4]:font-semibold [&_h4]:text-base [&_h4]:mt-3.5 [&_h4:first-child]:mt-0 [&_h4]:mb-1 [&_p]:text-muted-foreground [&_p]:text-sm [&_p]:leading-relaxed";

interface ServiceDetailBodyProps {
  serviceId: string;
  durationMinutes: number;
  description: string;
  extendedDetails?: Service["extendedDetails"];
  onBookClick?: () => void;
}

export function ServiceDetailBody({
  serviceId,
  durationMinutes,
  description,
  extendedDetails,
  onBookClick,
}: ServiceDetailBodyProps) {
  const { t } = useI18n();

  return (
    <>
      <h4>{t.services.card.overviewHeading}</h4>
      <p>{extendedDetails?.overview || description}</p>

      <h4>{t.services.card.procedureHeading}</h4>
      <p>{extendedDetails?.procedure || t.services.card.fallbackProcedure}</p>

      <h4>{t.services.card.benefitsHeading}</h4>
      <p>{extendedDetails?.benefits || t.services.card.fallbackBenefits}</p>

      <h4>{t.services.card.aftercareHeading}</h4>
      <p>{extendedDetails?.aftercare || t.services.card.fallbackAftercare}</p>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-brand-border pt-3.5 w-full">
        <Link
          href={`/book?serviceId=${serviceId}`}
          onClick={onBookClick}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-action px-5 text-sm font-semibold text-action-foreground hover:bg-action-hover shadow-sm transition-all"
        >
          <CalendarCheck className="size-4" />
          {t.services.card.bookNow}
        </Link>
        <span className="text-xs text-muted-foreground">
          {interpolate(t.services.card.consultationDuration, { count: durationMinutes })}
        </span>
      </div>
    </>
  );
}
