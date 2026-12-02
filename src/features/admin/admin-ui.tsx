"use client";

import type { ReactNode } from "react";
import { motion } from "motion/react";
import { getAppointmentStatusBadgeClass } from "@/components/shared/clinic-big-calendar";
import { Badge } from "@/components/ui/badge";
import type { EffectiveAppointmentStatus } from "@/lib/appointment-transitions";
import { formatShortDate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";

// Returns a short UTC date formatter for the active language.
export function useDateLabel() {
  const { locale } = useI18n();
  return (date: string) => formatShortDate(date, locale);
}

export function PageTitle({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  const { t } = useI18n();
  return (
    <motion.header
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="mb-8 flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between"
    >
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          {t.admin.ui.workspace}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p>
      </div>
      {action}
    </motion.header>
  );
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className={`rounded-2xl border border-border bg-card text-card-foreground shadow-sm p-5 sm:p-6 ${className}`}
    >
      {children}
    </motion.section>
  );
}
export function Empty({ children }: { children: ReactNode }) { return <p className="py-8 text-center text-sm text-muted-foreground">{children}</p>; }
export function Status({ status }: { status: EffectiveAppointmentStatus }) {
  const { t } = useI18n();
  return (
    <Badge variant="outline" className={getAppointmentStatusBadgeClass(status)}>
      {t.status[status]}
    </Badge>
  );
}
