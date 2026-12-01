"use client";

import Link from "next/link";
import { Check, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Service } from "@/data/clinic-contracts";
import { localizedService } from "@/data/mock/localized-copy";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";

function Choice({
  selected,
  onClick,
  title,
  detail,
}: {
  selected: boolean;
  onClick: () => void;
  title: string;
  detail: string;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      aria-pressed={selected}
      onClick={onClick}
      className={`group relative block min-h-20 rounded-2xl border p-4 text-start whitespace-normal transition-all motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-ring ${
        selected
          ? "border-brand-primary bg-brand-subtle ring-1 ring-brand-primary/50 shadow-xs"
          : "border-border bg-background hover:bg-muted/70"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <span
          className={`font-semibold transition-colors ${
            selected ? "text-brand-primary" : "text-foreground group-hover:text-foreground"
          }`}
        >
          {title}
        </span>
        {selected ? (
          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-brand-primary text-background dark:text-primary-foreground shadow-xs">
            <Check aria-hidden="true" strokeWidth={2.5} className="size-3" />
          </span>
        ) : (
          <span className="size-5 shrink-0 rounded-full border border-brand-border/80 group-hover:border-brand-primary/50" />
        )}
      </div>
      <span className="mt-1.5 block text-sm leading-6 text-muted-foreground">{detail}</span>
    </Button>
  );
}

export function ServiceChoices({
  services,
  selectedId,
  onSelect,
}: {
  services: readonly Service[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const { locale, t } = useI18n();
  if (!services.length) {
    return (
      <p role="status" className="rounded-xl bg-muted p-4 text-sm leading-6 text-muted-foreground">
        {t.booking.noServices}{" "}
        <Link
          href="/services"
          className="inline-flex min-h-11 items-center font-medium text-brand-link underline underline-offset-4"
        >
          {t.booking.browseServices}
        </Link>{" "}
        {t.booking.orReturnHome}
      </p>
    );
  }

  const [defaultService, ...otherServices] = services;
  const defaultCopy = localizedService(defaultService, locale);

  return (
    <div>
      <div className="rounded-2xl border-2 border-brand-primary/40 bg-brand-subtle/40 p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-primary/15 px-3 py-1 text-xs font-semibold text-brand-primary">
            <Sparkles aria-hidden="true" className="size-3.5" />
            {t.booking.generalSetupBadge}
          </span>
        </div>
        <p className="mb-4 text-sm leading-6 text-muted-foreground">{t.booking.generalSetupHint}</p>
        <div className="grid">
          <Choice
            selected={selectedId === defaultService.id}
            onClick={() => onSelect(defaultService.id)}
            title={defaultCopy.title}
            detail={interpolate(t.booking.serviceDetail, {
              count: defaultService.durationMinutes,
              description: defaultCopy.description,
            })}
          />
        </div>
      </div>

      {otherServices.length > 0 && (
        <>
          <div className="my-6 border-t border-border" />
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            {t.booking.otherTreatmentsLabel}
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {otherServices.map((service) => {
              const copy = localizedService(service, locale);
              return (
                <Choice
                  key={service.id}
                  selected={selectedId === service.id}
                  onClick={() => onSelect(service.id)}
                  title={copy.title}
                  detail={interpolate(t.booking.serviceDetail, {
                    count: service.durationMinutes,
                    description: copy.description,
                  })}
                />
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
