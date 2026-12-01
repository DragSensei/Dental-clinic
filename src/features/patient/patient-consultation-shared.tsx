"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { CalendarCheck2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import type { Appointment } from "@/data/clinic-contracts";
import { localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import { useClinic } from "@/data/use-clinic";
import { useI18n } from "@/i18n/locale-provider";

export function useResolvedConsultationDetails(nextAppointment: Appointment | null): {
  doctorName: string;
  serviceTitle: string;
} {
  const clinic = useClinic();
  const { locale, t } = useI18n();
  const nextDoctor = nextAppointment
    ? clinic.doctors.find((d) => d.id === nextAppointment.doctorId)
    : undefined;
  const nextService = nextAppointment
    ? clinic.services.find((s) => s.id === nextAppointment.serviceId)
    : undefined;

  return {
    doctorName: nextDoctor ? localizedDoctor(nextDoctor, locale).name : "Dr. Clinician",
    serviceTitle: nextService
      ? localizedService(nextService, locale).title
      : t.patient.overview.careDefaultDone,
  };
}

export function PatientSectionHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="space-y-2"
    >
      <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{title}</h1>
      <p className="text-sm text-muted-foreground sm:text-base">{subtitle}</p>
    </motion.div>
  );
}

export function ConsultationAwareEmptyCard({
  hasConsultation,
  emptyIcon,
  title,
  description,
  viewAppointmentLabel,
}: {
  hasConsultation: boolean;
  emptyIcon: ReactNode;
  title: string;
  description: string;
  viewAppointmentLabel: string;
}) {
  return (
    <Card className="border-border bg-card p-8 text-center text-muted-foreground">
      {hasConsultation ? (
        <CalendarCheck2 aria-hidden="true" className="mx-auto mb-3 size-10 text-brand-primary opacity-75" />
      ) : (
        emptyIcon
      )}
      <p className="text-base font-semibold text-foreground">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-xs sm:text-sm">{description}</p>
      {hasConsultation && (
        <Link
          href="/patient/appointments"
          className={buttonVariants({
            variant: "outline",
            className: "mx-auto mt-4 min-h-11 w-fit self-center rounded-xl px-4 text-xs font-semibold",
          })}
        >
          {viewAppointmentLabel}
        </Link>
      )}
    </Card>
  );
}
