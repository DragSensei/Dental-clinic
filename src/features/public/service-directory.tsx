"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useClinic } from "@/data/use-clinic";
import { getServiceCategoryLabel, localizedService } from "@/data/mock/localized-copy";
import { ExpandableCard } from "@/components/shared/expandable-card";
import {
  SERVICE_CARD_EXPANDED_CLASS,
  SERVICE_FALLBACK_IMAGE,
  ServiceDetailBody,
} from "@/components/shared/service-detail-body";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/i18n/locale-provider";
import { Sparkles } from "lucide-react";

function ServiceDirectoryContent() {
  const { services } = useClinic();
  const { locale, t } = useI18n();
  const searchParams = useSearchParams();

  const initialCategory = searchParams?.get("category") || "all";
  const initialServiceId = searchParams?.get("service") || null;

  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory);

  const categories = useMemo(() => {
    const set = new Set<string>();
    services.forEach((s) => {
      if (s.category) set.add(s.category);
    });
    return ["all", ...Array.from(set)];
  }, [services]);

  const filteredServices = useMemo(() => {
    if (selectedCategory === "all") return services;
    return services.filter((s) => (s.category || "Preventive Care") === selectedCategory);
  }, [services, selectedCategory]);

  return (
    <main className="page-shell min-h-[70vh] py-12">
      <header className="page-header max-w-3xl">
        <Badge variant="info" className="gap-2 rounded-full px-3 py-1 font-semibold">
          <Sparkles className="size-3.5" />
          <span>{t.services.directory.eyebrow}</span>
        </Badge>
        <h1 className="page-title mt-4 text-3xl font-bold tracking-tight sm:text-5xl">
          {t.services.directory.title}
        </h1>
        <p className="mt-4 text-base leading-7 text-muted-foreground">
          {t.services.directory.lead}
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          {t.services.directory.clickHint}
        </p>
      </header>

      {/* Category Filter Tabs */}
      <div className="mt-8 flex flex-wrap items-center gap-2 border-b border-brand-border pb-4">
        {categories.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <Button
              key={cat}
              type="button"
              variant={active ? "default" : "secondary"}
              aria-pressed={active}
              onClick={() => setSelectedCategory(cat)}
              className="min-h-11 rounded-full px-4 text-sm font-medium"
            >
              {getServiceCategoryLabel(cat, locale)}
            </Button>
          );
        })}
      </div>

      {/* Expandable Cards Grid */}
      {filteredServices.length ? (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredServices.map((service) => {
            const copy = localizedService(service, locale);
            return (
              <ExpandableCard
                key={service.id}
                title={copy.title}
                src={service.image || SERVICE_FALLBACK_IMAGE}
                description={copy.description}
                category={copy.categoryLabel}
                duration={service.durationMinutes}
                initiallyOpen={initialServiceId === service.id}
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
        <Card className="mt-8 p-8 text-center text-sm text-muted-foreground shadow-none">
          {t.services.directory.empty}
        </Card>
      )}
    </main>
  );
}

export function ServiceDirectory() {
  return (
    <Suspense fallback={<div className="page-shell min-h-[60vh] py-12 text-muted-foreground">Loading services…</div>}>
      <ServiceDirectoryContent />
    </Suspense>
  );
}
