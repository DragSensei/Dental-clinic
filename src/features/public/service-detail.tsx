"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  Clock3,
  FileText,
  HeartHandshake,
  ListChecks,
  Sparkles,
} from "lucide-react";
import type { Doctor, Service } from "@/data/clinic-contracts";
import {
  getServiceCategoryLabel,
  localizedDoctor,
  localizedService,
} from "@/data/mock/localized-copy";
import { useClinic } from "@/data/use-clinic";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { DOCTOR_FALLBACK_IMAGES } from "@/components/shared/doctor-expandable-card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function ServiceDetail({
  id,
  initialService,
  initialDoctors = [],
}: {
  id: string;
  initialService?: Service;
  initialDoctors?: readonly Doctor[];
}) {
  const { services, doctors, hydrateClinicData } = useClinic();
  const { locale, t } = useI18n();

  useEffect(() => {
    void hydrateClinicData();
  }, [hydrateClinicData]);

  const service = initialService ?? services.find((item) => item.id === id);
  if (!service) {
    return (
      <main className="page-shell flex-1">
        <div className="surface p-8">
          <p className="eyebrow">{t.services.detail.unavailableEyebrow}</p>
          <h1 className="page-title">{t.services.detail.unavailableTitle}</h1>
          <Link
            className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-primary"
            href="/services"
          >
            <ArrowLeft className="size-4 rtl:-scale-x-100" />
            {t.services.detail.browse}
          </Link>
        </div>
      </main>
    );
  }

  const copy = localizedService(service, locale);
  const doctorPool = initialDoctors.length ? initialDoctors : doctors;
  const providers = doctorPool.filter((doctor) => doctor.serviceIds.includes(service.id));
  const categoryLabel = getServiceCategoryLabel(service.category, locale);

  const detailSections = [
    {
      key: "overview",
      label: t.admin.services.overviewLabel,
      text: copy.extendedDetails?.overview,
      Icon: FileText,
    },
    {
      key: "procedure",
      label: t.admin.services.procedureLabel,
      text: copy.extendedDetails?.procedure,
      Icon: ListChecks,
    },
    {
      key: "benefits",
      label: t.admin.services.benefitsLabel,
      text: copy.extendedDetails?.benefits,
      Icon: Sparkles,
    },
    {
      key: "aftercare",
      label: t.admin.services.aftercareLabel,
      text: copy.extendedDetails?.aftercare,
      Icon: HeartHandshake,
    },
  ].filter((item): item is typeof item & { text: string } => Boolean(item.text?.trim()));

  return (
    <main className="page-shell min-h-[60vh]">
      <Link
        className="mb-6 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-primary"
        href="/services"
      >
        <ArrowLeft aria-hidden="true" className="size-4 rtl:-scale-x-100" />
        {t.services.detail.allServices}
      </Link>

      <article className="surface overflow-hidden">
        <div className="grid gap-6 bg-brand-subtle/70 p-6 sm:p-10 lg:grid-cols-[320px_1fr] lg:items-center lg:gap-10">
          {service.image && (
            <div className="relative aspect-16/10 w-full overflow-hidden rounded-2xl border border-brand-border bg-muted shadow-sm lg:aspect-4/3">
              <img
                src={service.image}
                alt={copy.title}
                decoding="async"
                className="h-full w-full object-cover object-center"
              />
            </div>
          )}

          <div className="flex flex-col items-start">
            <div className="flex flex-wrap items-center gap-2.5">
              <p className="eyebrow">{categoryLabel || t.services.detail.eyebrow}</p>
              <Badge variant="info" className="gap-1.5 rounded-full border-brand-border px-3 py-0.5 text-xs font-semibold tabular-nums">
                <Clock3 aria-hidden="true" className="size-3.5" />
                {interpolate(t.services.detail.visitLength, { count: service.durationMinutes })}
              </Badge>
            </div>
            <h1 className="page-title mt-3">{copy.title}</h1>
            <p className="mt-4 max-w-3xl text-base leading-7 text-muted-foreground">{copy.description}</p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href={`/book?serviceId=${encodeURIComponent(service.id)}`}
                className={buttonVariants({
                  variant: "accent",
                  className: "min-h-12 gap-2 rounded-xl px-6 text-sm font-semibold shadow-sm",
                })}
              >
                <CalendarCheck aria-hidden="true" className="size-4" />
                <span>{t.services.detail.continueBooking}</span>
                <ArrowRight aria-hidden="true" className="size-4 rtl:-scale-x-100" />
              </Link>
              <Link
                href="/visit"
                className={buttonVariants({
                  variant: "outline",
                  className: "min-h-12 rounded-xl px-5 text-sm font-medium",
                })}
              >
                {t.nav.visit}
              </Link>
            </div>
          </div>
        </div>

        <div className="space-y-8 p-6 sm:p-10">
          {detailSections.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2">
              {detailSections.map(({ key, label, text, Icon }) => (
                <div
                  key={key}
                  className="rounded-2xl border border-brand-border/80 bg-brand-subtle/30 p-5"
                >
                  <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-foreground">
                    <Icon aria-hidden="true" className="size-4 text-brand-primary" />
                    {label}
                  </span>
                  <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{text}</p>
                </div>
              ))}
            </div>
          )}

          <div>
            <h2 className="text-xl font-semibold text-foreground">{t.services.detail.clinicians}</h2>
            <p className="mt-1.5 max-w-xl text-sm leading-6 text-muted-foreground">
              {t.services.detail.clinicianNote}
            </p>
            {providers.length ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {providers.map((doctor, index) => {
                  const docCopy = localizedDoctor(doctor, locale);
                  const docImg =
                    docCopy.image || DOCTOR_FALLBACK_IMAGES[index % DOCTOR_FALLBACK_IMAGES.length];
                  return (
                    <Link
                      key={doctor.id}
                      href={`/doctors?doctorId=${encodeURIComponent(doctor.id)}`}
                      className="group flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-brand-border bg-card p-3.5 transition-colors hover:border-brand-primary hover:bg-brand-subtle/40 focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <img
                          src={docImg}
                          alt={docCopy.name}
                          loading="lazy"
                          decoding="async"
                          className="size-11 shrink-0 rounded-xl border border-brand-border object-cover object-top"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground group-hover:text-brand-primary">
                            {docCopy.name}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {docCopy.specialty}
                          </p>
                        </div>
                      </div>
                      <ArrowRight
                        aria-hidden="true"
                        className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-brand-primary rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5"
                      />
                    </Link>
                  );
                })}
              </div>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">{t.services.detail.noClinicians}</p>
            )}
          </div>
        </div>
      </article>

      <p className="mt-5 text-xs leading-5 text-muted-foreground">{t.services.detail.disclaimer}</p>
    </main>
  );
}

export function ServiceDetailFallback() {
  const { t } = useI18n();
  return (
    <main aria-busy="true" aria-label={t.services.detail.loading} className="page-shell min-h-[60vh]">
      <div className="surface overflow-hidden">
        <div className="bg-brand-subtle p-7 sm:p-10 space-y-4">
          <Skeleton className="h-3 w-24 bg-brand-border/60" />
          <Skeleton className="h-10 max-w-md bg-brand-border/60" />
          <Skeleton className="h-5 max-w-2xl bg-brand-border/60" />
        </div>
        <div className="p-7 sm:p-10 space-y-4">
          <Skeleton className="h-6 w-56 bg-brand-subtle" />
          <Skeleton className="h-11 w-48 bg-brand-subtle" />
        </div>
      </div>
    </main>
  );
}
