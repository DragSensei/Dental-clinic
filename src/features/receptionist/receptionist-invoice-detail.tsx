"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  Banknote,
  Calendar,
  CheckCircle2,
  CreditCard,
  Lock,
  Mail,
  Receipt,
  Stethoscope,
  UserRound,
} from "lucide-react";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Appointment, PatientInvoice } from "@/data/mock/catalog";
import { localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import { useClinic } from "@/data/use-clinic";
import { errorKeyFrom } from "@/i18n/errors";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import {
  DeskRecordPaymentDialog,
  DeskVoidInvoiceDialog,
} from "./receptionist-invoice-dialog";
import {
  fetchReceptionistInvoiceDetail,
  ReceptionistPhoneLink,
  ReceptionistStatusBadge,
} from "./receptionist-shared";

export function ReceptionistInvoiceDetail({ id }: { id: string }) {
  const { locale, formatDate, formatTime, t } = useI18n();
  const copy = t.receptionist;
  const clinic = useClinic();

  const [invoice, setInvoice] = useState<PatientInvoice | null>(null);
  const [patientName, setPatientName] = useState<string | null>(null);
  const [patientPhone, setPatientPhone] = useState<string | null>(null);
  const [linkedAppointment, setLinkedAppointment] = useState<Appointment | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFoundError, setNotFoundError] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [payOpen, setPayOpen] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    setNotFoundError(false);
    try {
      const data = await fetchReceptionistInvoiceDetail(id);
      setInvoice(data.invoice);
      setPatientName(data.patientName ?? null);
      setPatientPhone(data.patientPhone ?? null);
      setLinkedAppointment(data.appointment ?? null);
    } catch (err) {
      const key = errorKeyFrom(err, "submit_failed");
      if (key === "invoice_not_found") {
        setNotFoundError(true);
      } else {
        setErrorMsg(t.errors[key] || copy.loadFailed);
      }
    } finally {
      setLoading(false);
    }
  }, [copy.loadFailed, id, t.errors]);

  useEffect(() => {
    let active = true;
    fetchReceptionistInvoiceDetail(id)
      .then((data) => {
        if (!active) return;
        setInvoice(data.invoice);
        setPatientName(data.patientName ?? null);
        setPatientPhone(data.patientPhone ?? null);
        setLinkedAppointment(data.appointment ?? null);
        setErrorMsg("");
        setNotFoundError(false);
      })
      .catch((err) => {
        if (!active) return;
        const key = errorKeyFrom(err, "submit_failed");
        if (key === "invoice_not_found") {
          setNotFoundError(true);
        } else {
          setErrorMsg(t.errors[key] || copy.loadFailed);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [copy.loadFailed, id, t.errors]);

  const doctorName = useMemo(() => {
    if (!invoice) return "";
    const doc = clinic.doctors.find((d) => d.id === invoice.doctorId);
    return doc ? localizedDoctor(doc, locale).name : invoice.doctorId;
  }, [clinic.doctors, invoice, locale]);

  const linkedServiceTitle = useMemo(() => {
    if (!linkedAppointment) return "";
    const srv = clinic.services.find((s) => s.id === linkedAppointment.serviceId);
    return srv ? localizedService(srv, locale).title : linkedAppointment.serviceId;
  }, [clinic.services, linkedAppointment, locale]);

  const formatPaymentMethod = (method?: string) => {
    if (method === "cash") return copy.paymentMethodCash;
    if (method === "card") return copy.paymentMethodCard;
    if (method === "other") return copy.paymentMethodOther;
    return method?.toUpperCase() ?? "—";
  };

  if (loading) {
    return (
      <div role="status" aria-live="polite" aria-busy="true" className="max-w-7xl space-y-6">
        <span className="sr-only">{copy.loading}</span>
        <div aria-hidden="true" className="space-y-3 border-b border-border pb-5">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <div aria-hidden="true" className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-48 rounded-2xl border border-border" />
          <Skeleton className="h-48 rounded-2xl border border-border" />
        </div>
        <Skeleton aria-hidden="true" className="h-64 rounded-2xl border border-border" />
      </div>
    );
  }

  if (notFoundError || (!invoice && !errorMsg)) {
    return (
      <div className="max-w-7xl space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/receptionist/history#invoice-history"
            className={buttonVariants({
              variant: "outline",
              size: "sm",
              className: "min-h-11 rounded-xl px-3.5 text-xs font-semibold",
            })}
          >
            <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
            <span>{copy.backToHistory}</span>
          </Link>
        </div>
        <Card className="rounded-2xl border border-border bg-card p-10 text-center">
          <Receipt aria-hidden="true" className="mx-auto mb-3 size-10 text-muted-foreground/60" />
          <p className="text-sm font-medium text-foreground">{copy.invoiceNotFound}</p>
        </Card>
      </div>
    );
  }

  if (errorMsg || !invoice) {
    return (
      <div className="max-w-7xl space-y-6">
        <Link
          href="/receptionist/history#invoice-history"
          className={buttonVariants({
            variant: "outline",
            size: "sm",
            className: "min-h-11 rounded-xl px-3.5 text-xs font-semibold",
          })}
        >
          <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
          <span>{copy.backToHistory}</span>
        </Link>
        <AlertErrorWithEverything
          description={errorMsg || copy.loadFailed}
          onRetry={loadDetail}
          retryLabel={copy.retry}
        />
      </div>
    );
  }

  const isBalanceDue = invoice.status === "balance_due";
  const isPaid = invoice.status === "paid";
  const displayPatient = patientName || invoice.patientEmail;

  return (
    <div className="max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/receptionist/history#invoice-history"
          className={buttonVariants({
            variant: "outline",
            size: "sm",
            className: "min-h-11 rounded-xl px-3.5 text-xs font-semibold",
          })}
        >
          <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
          <span>{copy.backToHistory}</span>
        </Link>
        <Link
          href="/receptionist/billing"
          className={buttonVariants({
            variant: "ghost",
            size: "sm",
            className: "min-h-11 rounded-xl px-3.5 text-xs font-semibold",
          })}
        >
          <CreditCard aria-hidden="true" className="size-4" />
          <span>{copy.backToBilling}</span>
        </Link>
      </div>

      <header className="flex flex-col gap-4 border-b border-border pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 space-y-2">
          <p className="eyebrow">{copy.invoiceDetailsEyebrow}</p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              {interpolate(copy.invoiceNumber, {
                id: invoice.id.replace("inv-", "").slice(-6).toUpperCase(),
              })}
            </h1>
            {isPaid ? (
              <Badge variant="success" className="text-xs font-semibold">
                <CheckCircle2 aria-hidden="true" className="size-3.5" />
                {copy.statusPaid}
              </Badge>
            ) : isBalanceDue ? (
              <Badge variant="destructive" className="text-xs font-semibold">
                {copy.statusBalanceDue} ({invoice.balanceEgp.toLocaleString()} {copy.currencyEgp})
              </Badge>
            ) : (
              <Badge variant="secondary" className="text-xs font-semibold">
                <Ban aria-hidden="true" className="size-3.5" />
                {copy.statusVoid}
              </Badge>
            )}
            {!isBalanceDue && (
              <Badge variant="outline" className="text-xs text-muted-foreground">
                <Lock aria-hidden="true" className="size-3" />
                {copy.immutableBadge}
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">{copy.invoiceDetailsSubtitle}</p>
        </div>

        {isBalanceDue && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="accent"
              onClick={() => setPayOpen(true)}
              className="min-h-11 rounded-xl px-4 text-xs font-semibold"
            >
              <Banknote aria-hidden="true" className="me-1.5 size-4" />
              {copy.recordPayment}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setVoidOpen(true)}
              className="min-h-11 rounded-xl px-4 text-xs font-medium text-destructive hover:bg-destructive/10"
            >
              <Ban aria-hidden="true" className="me-1.5 size-4" />
              {copy.voidInvoice}
            </Button>
          </div>
        )}
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="rounded-2xl border border-border bg-card shadow-xs">
          <CardHeader className="border-b border-border pb-3">
            <CardTitle className="text-base font-semibold">{copy.patientInfoTitle}</CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {copy.colPatient}
                </dt>
                <dd className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-foreground [overflow-wrap:anywhere]">
                  <UserRound aria-hidden="true" className="size-4 shrink-0 text-primary" />
                  <span>{displayPatient}</span>
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {copy.patientEmailTitle}
                </dt>
                <dd className="mt-1 flex items-center gap-1.5 text-sm text-foreground [overflow-wrap:anywhere]">
                  <Mail aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  <span>{invoice.patientEmail}</span>
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {copy.selectDoctorLabel}
                </dt>
                <dd className="mt-1 flex items-center gap-1.5 text-sm text-foreground">
                  <Stethoscope aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  <span>{doctorName}</span>
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {copy.issuedDateLabel}
                </dt>
                <dd className="mt-1 text-sm tabular-nums text-foreground">
                  {formatDate(invoice.issuedDate, {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </dd>
              </div>
              {patientPhone && (
                <div className="min-w-0 sm:col-span-2">
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {copy.patientPhoneTitle}
                  </dt>
                  <dd className="mt-1">
                    <ReceptionistPhoneLink phone={patientPhone} />
                  </dd>
                </div>
              )}
            </dl>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-border bg-card shadow-xs">
          <CardHeader className="border-b border-border pb-3">
            <CardTitle className="text-base font-semibold">{copy.paymentInfoTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 p-5">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {copy.colStatus}
                </dt>
                <dd className="mt-1 text-sm font-medium text-foreground">
                  {isPaid ? copy.statusPaid : isBalanceDue ? copy.statusBalanceDue : copy.statusVoid}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {copy.paymentMethodLabel}
                </dt>
                <dd className="mt-1 text-sm text-foreground">
                  {invoice.paymentMethod ? formatPaymentMethod(invoice.paymentMethod) : "—"}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {interpolate(copy.receiptPrefix, { number: "" }).replace(/:\s*$/, "")}
                </dt>
                <dd className="mt-1 font-mono text-sm text-brand-primary">
                  {invoice.receiptNumber || (isBalanceDue ? copy.noReceiptYet : "—")}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {invoice.voidedAt
                    ? interpolate(copy.voidedAtLabel, { date: "" }).replace(/:\s*$/, "")
                    : interpolate(copy.paidAtLabel, { date: "" }).replace(/:\s*$/, "")}
                </dt>
                <dd className="mt-1 text-sm tabular-nums text-foreground">
                  {invoice.voidedAt
                    ? formatDate(invoice.voidedAt.slice(0, 10), {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })
                    : invoice.paidAt
                    ? formatDate(invoice.paidAt.slice(0, 10), {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })
                    : "—"}
                </dd>
              </div>
            </dl>

            {isBalanceDue && invoice.nextInstallmentDate && invoice.balanceEgp > 0 && (
              <p className="flex items-center gap-1.5 rounded-xl bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                <Calendar aria-hidden="true" className="size-3.5 text-brand-primary" />
                <span>
                  {interpolate(copy.nextInstallmentLabel, {
                    date: formatDate(invoice.nextInstallmentDate, {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    }),
                  })}
                </span>
              </p>
            )}

            {linkedAppointment && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/25 p-3">
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-medium text-muted-foreground">
                    {copy.linkedAppointmentTitle}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-foreground">
                      {linkedServiceTitle}
                    </span>
                    <ReceptionistStatusBadge status={linkedAppointment.status} />
                  </div>
                  <p className="text-xs tabular-nums text-muted-foreground">
                    {formatDate(linkedAppointment.date, {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}{" "}
                    · {formatTime(linkedAppointment.time)}
                  </p>
                </div>
                <Link
                  href={`/receptionist/appointments/${encodeURIComponent(linkedAppointment.id)}`}
                  className={buttonVariants({
                    variant: "outline",
                    size: "sm",
                    className: "min-h-11 rounded-xl px-3.5 text-xs font-semibold",
                  })}
                >
                  <span>{copy.openAppointmentDetails}</span>
                  <ArrowRight aria-hidden="true" className="size-3.5 rtl:rotate-180" />
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
        <CardHeader className="border-b border-border bg-muted/30 pb-4">
          <CardTitle className="text-base font-semibold">{copy.invoiceItemsTitle}</CardTitle>
          <CardDescription className="text-xs">
            {interpolate(copy.issuedOn, {
              date: formatDate(invoice.issuedDate, {
                month: "short",
                day: "numeric",
                year: "numeric",
              }),
            })}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 sm:p-5">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{copy.colProcedure}</TableHead>
                <TableHead className="sm:w-[120px]">{copy.colTooth}</TableHead>
                <TableHead className="whitespace-nowrap text-end sm:w-[150px]">
                  {copy.colFee}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoice.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="whitespace-normal font-medium text-foreground">
                    {item.procedure}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {item.tooth || copy.generalToothLabel}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-end font-semibold tabular-nums text-foreground">
                    {item.feeEgp.toLocaleString()} {copy.currencyEgp}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell colSpan={2} className="font-semibold text-foreground">
                  {copy.totalLabel}
                </TableCell>
                <TableCell className="whitespace-nowrap text-end font-bold tabular-nums text-foreground">
                  {invoice.totalFeeEgp.toLocaleString()} {copy.currencyEgp}
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell colSpan={2} className="text-muted-foreground">
                  {copy.paidLabel}
                </TableCell>
                <TableCell className="whitespace-nowrap text-end font-medium tabular-nums text-brand-primary">
                  {invoice.paidAmountEgp.toLocaleString()} {copy.currencyEgp}
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell colSpan={2} className="font-bold text-foreground">
                  {copy.balanceDueLabel}
                </TableCell>
                <TableCell
                  className={`whitespace-nowrap text-end font-bold tabular-nums ${
                    invoice.balanceEgp > 0 ? "text-destructive" : "text-foreground"
                  }`}
                >
                  {invoice.balanceEgp.toLocaleString()} {copy.currencyEgp}
                </TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </CardContent>
      </Card>

      <DeskRecordPaymentDialog
        invoice={payOpen ? invoice : null}
        onOpenChange={setPayOpen}
        onPaid={(updated) => setInvoice(updated)}
      />

      <DeskVoidInvoiceDialog
        invoice={voidOpen ? invoice : null}
        onOpenChange={setVoidOpen}
        onVoided={(updated) => setInvoice(updated)}
      />
    </div>
  );
}

export default ReceptionistInvoiceDetail;
