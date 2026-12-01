"use client";

import { motion } from "motion/react";
import { Calendar, CreditCard, Receipt } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { InvoiceLineItemsTable } from "@/components/shared/invoice-line-items-table";
import type { PatientInvoice } from "@/data/clinic-contracts";
import { formatEgp, interpolate, intlLocale } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { formatInvoiceShortId } from "./patient-helpers";

const shortDateOpts: Intl.DateTimeFormatOptions = {
  month: "short",
  day: "numeric",
  year: "numeric",
};

export function PatientInvoiceCard({
  invoice,
  doctorName,
  index,
  onSelectReceipt,
  onSelectPay,
}: {
  invoice: PatientInvoice;
  doctorName: string;
  index: number;
  onSelectReceipt: (invoice: PatientInvoice) => void;
  onSelectPay: (invoice: PatientInvoice) => void;
}) {
  const { locale, formatDate, t } = useI18n();
  const isPaid = invoice.status === "paid";
  const isVoid = invoice.status === "void";

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.22,
        delay: Math.min(index * 0.05, 0.18),
        ease: "easeOut",
      }}
      whileHover={{ y: -3 }}
    >
      <Card className="border-border bg-card shadow-xs overflow-hidden transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-md">
        <CardHeader className="bg-muted/30 border-b border-border pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-base sm:text-lg font-bold text-foreground">
                  {interpolate(t.patient.billing.invoiceNumber, {
                    id: formatInvoiceShortId(invoice.id),
                  })}
                </span>
                {isPaid ? (
                  <Badge variant="success" className="text-xs font-semibold">
                    {t.patient.billing.statusPaid} ✓
                  </Badge>
                ) : isVoid ? (
                  <Badge variant="secondary" className="text-xs font-semibold">
                    {t.status.void}
                  </Badge>
                ) : (
                  <Badge variant="destructive" className="text-xs font-semibold">
                    {t.patient.billing.statusBalanceDue} (
                    {formatEgp(invoice.balanceEgp, locale, t.patient.overview.currencyEgp)})
                  </Badge>
                )}
              </div>
              <CardDescription className="text-xs flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>
                  {interpolate(t.patient.billing.issuedOn, {
                    date: formatDate(invoice.issuedDate, shortDateOpts),
                  })}
                </span>
                <span>•</span>
                <span>{interpolate(t.patient.billing.attendingPrefix, { name: doctorName })}</span>
                {invoice.receiptNumber && (
                  <>
                    <span>•</span>
                    <span className="font-mono text-brand-primary">
                      {interpolate(t.patient.billing.receiptPrefix, { number: invoice.receiptNumber })}
                    </span>
                  </>
                )}
              </CardDescription>
            </div>

            <div className="flex items-center gap-2">
              {isPaid ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onSelectReceipt(invoice)}
                  className="min-h-11 font-medium"
                >
                  <Receipt className="size-3.5 me-1.5" />
                  {t.patient.billing.downloadReceipt}
                </Button>
              ) : isVoid ? null : (
                <Button
                  variant="accent"
                  size="sm"
                  onClick={() => onSelectPay(invoice)}
                  className="min-h-11 font-semibold"
                >
                  <CreditCard className="size-3.5 me-1.5" />
                  {interpolate(t.patient.billing.payNowBtn, { amount: invoice.balanceEgp })}
                </Button>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-4 space-y-4">
          <InvoiceLineItemsTable
            items={invoice.items}
            totalFeeEgp={invoice.totalFeeEgp}
            paidAmountEgp={invoice.paidAmountEgp}
            balanceEgp={invoice.balanceEgp}
            formatAmount={(amount) =>
              new Intl.NumberFormat(intlLocale[locale]).format(amount)
            }
            labels={{
              procedure: t.patient.billing.itemDescription,
              tooth: t.patient.billing.itemTooth,
              fee: t.patient.billing.itemFee,
              generalTooth: t.patient.billing.generalArch,
              total: t.patient.billing.total,
              paid: t.patient.billing.paid,
              balanceDue: t.patient.billing.balanceDue,
              currency: t.patient.overview.currencyEgp,
            }}
          />

          {invoice.nextInstallmentDate && invoice.balanceEgp > 0 && (
            <div className="flex items-center gap-2 rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
              <Calendar className="size-4 text-brand-primary shrink-0" />
              <span>
                {interpolate(t.patient.billing.installmentNote, {
                  date: formatDate(invoice.nextInstallmentDate, shortDateOpts),
                })}
              </span>
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
