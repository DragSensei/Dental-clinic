"use client";

import { useState } from "react";
import { CreditCard, Printer, Receipt, ShieldCheck, Sparkles, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { PatientInvoice } from "@/data/clinic-contracts";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { cn } from "@/lib/utils";
import { formatInvoiceShortId } from "./patient-helpers";

const shortDateOpts: Intl.DateTimeFormatOptions = {
  month: "short",
  day: "numeric",
  year: "numeric",
};

export function PatientCheckoutDialog({
  invoice,
  paymentMethod,
  onPaymentMethodChange,
  isProcessing,
  onClose,
  onSubmit,
}: {
  invoice: PatientInvoice | null;
  paymentMethod: "card" | "mobile_wallet";
  onPaymentMethodChange: (method: "card" | "mobile_wallet") => void;
  isProcessing: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const { t } = useI18n();
  const [cardNumber, setCardNumber] = useState("•••• •••• •••• 4242");
  const [cardExpiry, setCardExpiry] = useState("12/28");
  const [cardCvv, setCardCvv] = useState("789");
  const [mobileWalletNumber, setMobileWalletNumber] = useState("+20 10 1234 5678");

  return (
    <Dialog open={Boolean(invoice)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CreditCard className="size-5 text-brand-primary" />
            {t.patient.billing.checkoutTitle}
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            {invoice
              ? interpolate(t.patient.billing.checkoutDesc, {
                  id: formatInvoiceShortId(invoice.id),
                })
              : ""}
          </DialogDescription>
        </DialogHeader>

        {invoice && (
          <div className="space-y-5 py-2">
            {/* Balance Summary Box */}
            <div className="flex items-center justify-between rounded-xl bg-brand-subtle p-4">
              <div>
                <span className="text-xs text-muted-foreground block">
                  {t.patient.billing.amountOutstanding}
                </span>
                <span className="text-2xl font-bold text-foreground">
                  {invoice.balanceEgp} {t.patient.overview.currencyEgp}
                </span>
              </div>
              <Badge variant="outline" className="text-xs">
                {t.patient.billing.instantSettlement}
              </Badge>
            </div>

            {/* Payment Method Selector */}
            <div className="space-y-3">
              <span id="patient-payment-method-label" className="block text-xs sm:text-sm font-semibold text-foreground">
                {t.patient.billing.selectPaymentMethod}
              </span>
              <RadioGroup
                aria-labelledby="patient-payment-method-label"
                value={paymentMethod}
                onValueChange={(val) => onPaymentMethodChange(val as typeof paymentMethod)}
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
              >
                <Label
                  htmlFor="pay-card"
                  className={cn(
                    "flex min-h-11 items-center gap-3 rounded-lg p-3 text-xs sm:text-sm cursor-pointer transition-colors",
                    paymentMethod === "card"
                      ? "bg-primary/5 ring-2 ring-primary font-semibold text-foreground"
                      : "bg-muted/40 text-muted-foreground hover:bg-muted/70"
                  )}
                >
                  <RadioGroupItem value="card" id="pay-card" />
                  <CreditCard className="size-4 shrink-0 text-brand-primary" />
                  <span>{t.patient.billing.cardOptionLabel}</span>
                </Label>

                <Label
                  htmlFor="pay-wallet"
                  className={cn(
                    "flex min-h-11 items-center gap-3 rounded-lg p-3 text-xs sm:text-sm cursor-pointer transition-colors",
                    paymentMethod === "mobile_wallet"
                      ? "bg-primary/5 ring-2 ring-primary font-semibold text-foreground"
                      : "bg-muted/40 text-muted-foreground hover:bg-muted/70"
                  )}
                >
                  <RadioGroupItem value="mobile_wallet" id="pay-wallet" />
                  <Wallet className="size-4 shrink-0 text-brand-primary" />
                  <span>{t.patient.billing.walletOptionLabel}</span>
                </Label>
              </RadioGroup>
            </div>

            {/* Dynamic Mock Inputs */}
            {paymentMethod === "card" && (
              <div className="space-y-3 rounded-xl bg-muted/20 p-4">
                <div className="space-y-1.5">
                  <Label htmlFor="checkout-card" className="text-xs">{t.patient.billing.cardNumberLabel}</Label>
                  <Input
                    id="checkout-card"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    placeholder="•••• •••• •••• 4242"
                    className="bg-background text-xs font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="checkout-expiry" className="text-xs">{t.patient.billing.expiryLabel}</Label>
                    <Input
                      id="checkout-expiry"
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(e.target.value)}
                      placeholder="MM/YY"
                      className="bg-background text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="checkout-cvv" className="text-xs">{t.patient.billing.cvvLabel}</Label>
                    <Input
                      id="checkout-cvv"
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value)}
                      placeholder="123"
                      type="password"
                      className="bg-background text-xs"
                    />
                  </div>
                </div>
              </div>
            )}

            {paymentMethod === "mobile_wallet" && (
              <div className="space-y-2 rounded-xl bg-muted/20 p-4">
                <Label htmlFor="checkout-mobile" className="text-xs">
                  {t.patient.billing.walletNumberLabel}
                </Label>
                <Input
                  id="checkout-mobile"
                  value={mobileWalletNumber}
                  onChange={(e) => setMobileWalletNumber(e.target.value)}
                  placeholder="+20 10 1234 5678"
                  className="bg-background text-xs font-mono"
                />
                <p className="text-xs text-muted-foreground">
                  {t.patient.billing.walletHint}
                </p>
              </div>
            )}

            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="size-4 text-brand-primary shrink-0" />
              <span>{t.patient.billing.tlsNotice}</span>
            </div>
          </div>
        )}

        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isProcessing}
          >
            {t.patient.billing.cancelBtn}
          </Button>
          <Button
            type="button"
            variant="accent"
            onClick={onSubmit}
            disabled={isProcessing}
            className="font-semibold"
          >
            {isProcessing ? (
              <span className="flex items-center gap-2">
                <Sparkles className="size-4 animate-spin" />
                {t.patient.billing.processingBtn}
              </span>
            ) : (
              interpolate(t.patient.billing.completePaymentBtn, {
                amount: invoice?.balanceEgp ?? 0,
              })
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PatientReceiptDialog({
  invoice,
  patientDisplayName,
  patientEmail,
  onClose,
  onPrint,
}: {
  invoice: PatientInvoice | null;
  patientDisplayName: string;
  patientEmail: string;
  onClose: () => void;
  onPrint: () => void;
}) {
  const { formatDate, t } = useI18n();

  return (
    <Dialog open={Boolean(invoice)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Receipt className="size-5 text-brand-primary" />
            {t.patient.billing.paymentSuccess}
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            {invoice &&
              interpolate(t.patient.billing.receipt, {
                number: invoice.receiptNumber || "RCPT-DEMO",
              })}
          </DialogDescription>
        </DialogHeader>

        {invoice && (
          <div className="space-y-4 py-2">
            {/* Receipt Clinic Header */}
            <div className="border-b border-border pb-3 flex justify-between items-start">
              <div>
                <h3 className="font-bold text-sm text-foreground">
                  {t.brand.name}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {t.patient.billing.registrySubtitle}
                </p>
              </div>
              <Badge variant="success" className="text-xs">
                {t.patient.billing.paidInFullBadge}
              </Badge>
            </div>

            {/* Receipt Metadata */}
            <div className="grid grid-cols-2 gap-3 text-xs bg-muted/30 p-3 rounded-lg">
              <div>
                <span className="text-muted-foreground block">{t.patient.care.patientNameLabel}</span>
                <span className="font-semibold text-foreground">{patientDisplayName}</span>
                <span className="text-xs text-muted-foreground block">{patientEmail}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">{t.patient.billing.settlementDetails}</span>
                <span className="font-semibold text-foreground">
                  {interpolate(t.patient.billing.methodLine, {
                    method:
                      invoice.paymentMethod === "card"
                        ? t.patient.billing.cardOptionLabel
                        : invoice.paymentMethod === "mobile_wallet"
                          ? t.patient.billing.walletOptionLabel
                          : invoice.paymentMethod?.toUpperCase() || "ONLINE",
                  })}
                </span>
                <span className="text-xs text-muted-foreground block">
                  {formatDate(invoice.paidAt ? invoice.paidAt.slice(0, 10) : "2026-10-18", shortDateOpts)}
                </span>
              </div>
            </div>

            {/* Itemized Paid Breakdown */}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.patient.billing.colProcedure}</TableHead>
                  <TableHead className="text-end">{t.patient.billing.colAmountPaid}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoice.items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">{item.procedure}</TableCell>
                    <TableCell className="text-end font-semibold">
                      {item.feeEgp} {t.patient.overview.currencyEgp}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell className="font-bold text-foreground">
                    {t.patient.billing.totalPaidSettlement}
                  </TableCell>
                  <TableCell className="text-end font-bold text-brand-primary text-base">
                    {invoice.totalFeeEgp} {t.patient.overview.currencyEgp}
                  </TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </div>
        )}

        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t.patient.care.closeBtn}
          </Button>
          <Button type="button" variant="accent" onClick={onPrint} className="font-semibold">
            <Printer className="size-4 me-1.5" />
            {t.patient.billing.printReceiptBtn}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
