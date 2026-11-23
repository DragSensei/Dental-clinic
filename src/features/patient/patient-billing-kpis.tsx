"use client";

import { motion } from "motion/react";
import { Card, CardContent } from "@/components/ui/card";
import { useI18n } from "@/i18n/locale-provider";
import { cn } from "@/lib/utils";

const shortDateOpts: Intl.DateTimeFormatOptions = {
  month: "short",
  day: "numeric",
  year: "numeric",
};

export function PatientBillingKpiGrid({
  totalBilled,
  paidToDate,
  remainingBalance,
  nextInstallment,
}: {
  totalBilled: number;
  paidToDate: number;
  remainingBalance: number;
  nextInstallment?: string;
}) {
  const { formatDate, t } = useI18n();

  const cards = [
    {
      key: "total-billed",
      delay: 0.03,
      title: t.patient.billing.totalBilledTitle,
      value: `${totalBilled} ${t.patient.overview.currencyEgp}`,
      valueClass: "text-2xl font-bold text-foreground mt-1 tabular-nums",
      description: t.patient.billing.totalBilledDesc,
    },
    {
      key: "paid-to-date",
      delay: 0.06,
      title: t.patient.billing.paidToDateTitle,
      value: `${paidToDate} ${t.patient.overview.currencyEgp}`,
      valueClass: "text-2xl font-bold text-brand-primary mt-1 tabular-nums",
      description: t.patient.billing.paidToDateDesc,
    },
    {
      key: "balance-due",
      delay: 0.09,
      title: t.patient.billing.remainingBalanceTitle,
      value: `${remainingBalance} ${t.patient.overview.currencyEgp}`,
      valueClass: cn(
        "text-2xl font-bold mt-1 tabular-nums",
        remainingBalance > 0 ? "text-destructive" : "text-foreground"
      ),
      description:
        remainingBalance > 0
          ? t.patient.billing.paymentPendingNote
          : t.patient.billing.accountsCurrentNote,
    },
    {
      key: "next-installment",
      delay: 0.12,
      title: t.patient.billing.nextInstallmentTitle,
      value: nextInstallment ? formatDate(nextInstallment, shortDateOpts) : t.patient.billing.noneDue,
      valueClass: "text-lg font-bold text-foreground mt-1 truncate tabular-nums",
      description: t.patient.billing.phasedBillingNote,
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => (
        <motion.div
          key={card.key}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: card.delay, ease: "easeOut" }}
          whileHover={{ y: -3 }}
          className="h-full"
        >
          <Card className="h-full border-border bg-card shadow-xs transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-md">
            <CardContent className="p-4 sm:p-5">
              <span className="text-xs text-muted-foreground uppercase font-medium">
                {card.title}
              </span>
              <div className={card.valueClass}>{card.value}</div>
              <p className="text-xs text-muted-foreground mt-1">{card.description}</p>
            </CardContent>
          </Card>
        </motion.div>
      ))}
    </div>
  );
}
