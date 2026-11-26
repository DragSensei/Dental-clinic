"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DoctorExpandableCard } from "@/components/shared/doctor-expandable-card";
import { useClinic } from "@/data/use-clinic";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";

export function LandingDoctors() {
  const { doctors, services } = useClinic();
  const { t } = useI18n();
  const [showAll, setShowAll] = useState(false);

  const visibleDoctors = showAll ? doctors : doctors.slice(0, 5);
  const hasMoreDoctors = doctors.length > 5;

  const gridColumnsClass =
    visibleDoctors.length <= 3
      ? "mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:gap-6"
      : visibleDoctors.length === 4
        ? "mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4 xl:gap-6"
        : "mt-12 grid gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 xl:gap-6";

  const copySection = t.landing.doctorsSection;

  return (
    <section
      aria-labelledby="doctors-title"
      className="scroll-mt-32 bg-background px-5 py-14 sm:px-8 sm:py-20 lg:px-12 lg:py-24 2xl:px-16"
      data-reveal="section"
      id="doctors"
    >
      <div className="mx-auto w-full max-w-none">
        <div className="mx-auto max-w-2xl text-center" data-reveal="content">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-primary">
            {copySection.eyebrow}
          </p>
          <h2
            className="font-display mt-3 text-3xl font-semibold leading-[1.08] tracking-tight text-foreground sm:text-5xl lg:text-6xl"
            id="doctors-title"
          >
            {copySection.title}
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
            {copySection.body}
          </p>
          <p className="mt-2 text-xs leading-6 text-muted-foreground">
            {copySection.clickHint}
          </p>
        </div>

        {visibleDoctors.length ? (
          <div className={gridColumnsClass}>
            {visibleDoctors.map((doctor, index) => {
              const offeredServices = services.filter((srv) => doctor.serviceIds.includes(srv.id));
              return (
                <DoctorExpandableCard
                  key={doctor.id}
                  doctor={doctor}
                  offeredServices={offeredServices}
                  fallbackIndex={index}
                />
              );
            })}
          </div>
        ) : (
          <p className="mt-10 rounded-2xl border border-brand-border p-7 text-sm text-muted-foreground">
            {copySection.empty}
          </p>
        )}

        {hasMoreDoctors && (
          <div className="mt-10 text-center">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowAll((prev) => !prev)}
              className="min-h-11 rounded-full border-brand-border px-6 text-sm font-semibold text-brand-primary hover:bg-brand-subtle"
            >
              {showAll
                ? copySection.showFewer
                : interpolate(copySection.showAll, { count: doctors.length })}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
