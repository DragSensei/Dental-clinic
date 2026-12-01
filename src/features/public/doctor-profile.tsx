"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  Clock,
  GraduationCap,
  HeartHandshake,
  Languages,
  Stethoscope,
} from "lucide-react";
import type { Doctor, Service } from "@/data/clinic-contracts";
import { localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import { useClinic } from "@/data/use-clinic";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import {
  DOCTOR_FALLBACK_IMAGES,
  formatDoctorSchedule,
} from "@/components/shared/doctor-expandable-card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AboutUs } from "@/features/public/about-us";

export function DoctorProfile({
  id,
  initialDoctor,
  initialServices = [],
}: {
  id: string;
  initialDoctor?: Doctor;
  initialServices?: readonly Service[];
}) {
  const { doctors, services, hydrateClinicData } = useClinic();
  const { locale, t } = useI18n();

  useEffect(() => {
    void hydrateClinicData();
  }, [hydrateClinicData]);

  const doctorIndex = doctors.findIndex((item) => item.id === id);
  const doctor = initialDoctor ?? (doctorIndex >= 0 ? doctors[doctorIndex] : undefined);
  if (!doctor) {
    return (
      <main className="page-shell flex-1">
        <div className="surface p-8">
          <p className="eyebrow">{t.doctors.profile.unavailableEyebrow}</p>
          <h1 className="page-title">{t.doctors.profile.unavailableTitle}</h1>
          <Link
            className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-primary"
            href="/doctors"
          >
            <ArrowLeft className="size-4 rtl:-scale-x-100" />
            {t.doctors.profile.meetTeam}
          </Link>
        </div>
      </main>
    );
  }

  const copy = localizedDoctor(doctor, locale);
  const copySection = t.landing.doctorsSection;
  const servicePool = initialServices.length ? initialServices : services;
  const offered = servicePool.filter((service) => doctor.serviceIds.includes(service.id));
  const fallbackIdx = doctorIndex >= 0 ? doctorIndex : 0;
  const imageSrc =
    copy.image || DOCTOR_FALLBACK_IMAGES[fallbackIdx % DOCTOR_FALLBACK_IMAGES.length];
  const badgeText = copy.experienceBadge || copySection.fallbackProfile.badge;
  const credentials = copy.credentials || copySection.fallbackProfile.education;
  const experience = copy.experienceSummary || copySection.fallbackProfile.experience;
  const languages = copy.languages || copySection.fallbackProfile.languages;
  const comfort = copy.comfortFocus || copySection.fallbackProfile.comfort;
  const scheduleSummary = formatDoctorSchedule(
    doctor,
    copySection.weekdaysShort,
    copySection.defaultSchedule
  );

  return (
    <main className="page-shell min-h-[60vh]">
      <Link
        className="mb-6 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-primary"
        href="/doctors"
      >
        <ArrowLeft aria-hidden="true" className="size-4 rtl:-scale-x-100" />
        {t.doctors.profile.back}
      </Link>

      <article className="surface overflow-hidden">
        <div className="grid gap-6 bg-brand-subtle/70 p-6 sm:p-10 lg:grid-cols-[260px_1fr] lg:items-center lg:gap-10">
          <div className="relative aspect-4/3 w-full max-w-xs overflow-hidden rounded-2xl border border-brand-border bg-muted shadow-sm lg:aspect-3/4 lg:max-w-none">
            <img
              src={imageSrc}
              alt={copy.name}
              decoding="async"
              className="h-full w-full object-cover object-top"
            />
          </div>

          <div className="flex flex-col items-start">
            <div className="flex flex-wrap items-center gap-2.5">
              <p className="eyebrow">{copy.specialty}</p>
              <Badge variant="info" className="rounded-full border-brand-border px-3 py-0.5 text-xs font-semibold">
                {badgeText}
              </Badge>
            </div>
            <h1 className="page-title mt-3">{copy.name}</h1>
            <p className="mt-4 max-w-3xl text-base leading-7 text-muted-foreground">{copy.bio}</p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href={`/book?doctorId=${encodeURIComponent(doctor.id)}`}
                className={buttonVariants({
                  variant: "accent",
                  className: "min-h-12 gap-2 rounded-xl px-6 text-sm font-semibold shadow-sm",
                })}
              >
                <CalendarCheck aria-hidden="true" className="size-4" />
                <span>{interpolate(copySection.bookWithDoctor, { name: copy.name })}</span>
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
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-brand-border/80 bg-brand-subtle/30 p-4">
              <span className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <GraduationCap aria-hidden="true" className="size-4 text-brand-primary" />
                {copySection.credentialsLabel}
              </span>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{credentials}</p>
            </div>

            <div className="rounded-2xl border border-brand-border/80 bg-brand-subtle/30 p-4">
              <span className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <Stethoscope aria-hidden="true" className="size-4 text-brand-primary" />
                {copySection.experienceLabel}
              </span>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{experience}</p>
            </div>

            <div className="rounded-2xl border border-brand-border/80 bg-brand-subtle/30 p-4">
              <span className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <Languages aria-hidden="true" className="size-4 text-brand-primary" />
                {copySection.languagesLabel}
              </span>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{languages}</p>
            </div>

            <div className="rounded-2xl border border-brand-border/80 bg-brand-subtle/30 p-4">
              <span className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <Clock aria-hidden="true" className="size-4 text-brand-primary" />
                {copySection.scheduleLabel}
              </span>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground tabular-nums">
                {scheduleSummary}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-brand-border/80 bg-muted/40 p-5">
            <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <HeartHandshake aria-hidden="true" className="size-4 text-brand-primary" />
              {copySection.comfortLabel}
            </span>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{comfort}</p>
          </div>

          <div>
            <h2 className="text-xl font-semibold text-foreground">{t.doctors.profile.careAreas}</h2>
            {offered.length ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {offered.map((service) => {
                  const srvCopy = localizedService(service, locale);
                  return (
                    <Link
                      key={service.id}
                      href={`/services/${service.id}`}
                      className="group flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-brand-border bg-card px-4 py-3 transition-colors hover:border-brand-primary hover:bg-brand-subtle/40 focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground group-hover:text-brand-primary">
                          {srvCopy.title}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                          {service.durationMinutes} min
                        </p>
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
              <p className="mt-3 text-sm text-muted-foreground">{t.doctors.profile.noServices}</p>
            )}
          </div>
        </div>
      </article>

      <p className="mt-5 text-xs leading-5 text-muted-foreground">{t.doctors.profile.disclaimer}</p>
    </main>
  );
}

export function DoctorsDirectoryOrProfile() {
  const searchParams = useSearchParams();
  const doctorId = searchParams.get("doctorId") ?? searchParams.get("id");
  if (doctorId?.trim()) {
    return <DoctorProfile id={doctorId.trim()} />;
  }
  return <AboutUs />;
}

export function DoctorProfileFallback() {
  const { t } = useI18n();
  return (
    <main aria-busy="true" aria-label={t.doctors.profile.loading} className="page-shell min-h-[60vh]">
      <div className="surface overflow-hidden">
        <div className="bg-brand-subtle p-7 sm:p-10 space-y-4">
          <Skeleton className="size-14 rounded-2xl bg-brand-border/60" />
          <Skeleton className="h-3 w-36 bg-brand-border/60" />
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
