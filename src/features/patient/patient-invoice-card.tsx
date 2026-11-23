"use client";

import { motion } from "motion/react";
import { Calendar, CreditCard, Receipt } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { PatientInvoice } from "@/data/mock/catalog";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { cn } from "@/lib/utils";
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
  const { formatDate, t } = useI18n();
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
                    {t.patient.billing.statusBalanceDue} ({invoice.balanceEgp} {t.patient.overview.currencyEgp})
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
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t.patient.billing.itemDescription}</TableHead>
                <TableHead className="w-32">{t.patient.billing.itemTooth}</TableHead>
                <TableHead className="text-end w-36">{t.patient.billing.itemFee}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoice.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-medium text-foreground">
                    {item.procedure}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {item.tooth || t.patient.billing.generalArch}
                  </TableCell>
                  <TableCell className="text-end font-semibold tabular-nums text-foreground">
                    {item.feeEgp} {t.patient.overview.currencyEgp}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell colSpan={2} className="font-semibold text-foreground">
                  {t.patient.billing.total}
                </TableCell>
                <TableCell className="text-end font-bold tabular-nums text-foreground">
                  {invoice.totalFeeEgp} {t.patient.overview.currencyEgp}
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell colSpan={2} className="text-muted-foreground">
                  {t.patient.billing.paid}
                </TableCell>
                <TableCell className="text-end text-brand-primary font-medium tabular-nums">
                  {invoice.paidAmountEgp} {t.patient.overview.currencyEgp}
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell colSpan={2} className="font-bold text-foreground">
                  {t.patient.billing.balanceDue}
                </TableCell>
                <TableCell
                  className={cn(
                    "text-end font-bold text-base tabular-nums",
                    invoice.balanceEgp > 0 ? "text-destructive" : "text-brand-primary"
                  )}
                >
                  {invoice.balanceEgp} {t.patient.overview.currencyEgp}
                </TableCell>
              </TableRow>
            </TableFooter>
          </Table>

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
