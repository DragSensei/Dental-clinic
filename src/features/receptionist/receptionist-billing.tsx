"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowRight,
  Ban,
  Banknote,
  Calendar,
  CheckCircle2,
  Lock,
  Plus,
  Receipt,
  Search,
  X,
} from "lucide-react";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { DASHBOARD_EASE, DashboardMotionRoot } from "@/components/shared/dashboard-motion";
import { HistoryLink } from "@/components/shared/history-link";
import { PaginationBar } from "@/components/shared/pagination-bar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { localizedDoctor } from "@/data/mock/localized-copy";
import { useClinic } from "@/data/use-clinic";
import { errorKeyFrom } from "@/i18n/errors";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { filterActiveBillingInvoices } from "@/lib/clinic-view-filters";
import {
  CreateInvoiceDialog,
  DeskRecordPaymentDialog,
  DeskVoidInvoiceDialog,
} from "./receptionist-invoice-dialog";
import {
  fetchReceptionistAppointments,
  fetchReceptionistBilling,
  fetchReceptionistPatients,
  getCachedReceptionistAppointments,
  getCachedReceptionistBilling,
  getCachedReceptionistPatients,
  type ReceptionistPatientRecord,
} from "./receptionist-shared";

const BILLING_PAGE_SIZE = 6;

function ReceptionistBillingContent() {
  const searchParams = useSearchParams();
  const initialEmailParam = searchParams.get("email") ?? "";
  const initialPatientIdParam = searchParams.get("patientId") ?? "";

  const { locale, formatDate, t } = useI18n();
  const copy = t.receptionist;
  const clinic = useClinic();

  const [invoices, setInvoices] = useState<PatientInvoice[]>(
    () => getCachedReceptionistBilling()?.invoices ?? []
  );
  const [patientNamesByEmail, setPatientNamesByEmail] = useState<Record<string, string>>(
    () => getCachedReceptionistBilling()?.patientNamesByEmail ?? {}
  );
  const [patients, setPatients] = useState<ReceptionistPatientRecord[]>(
    () => getCachedReceptionistPatients() ?? []
  );
  const [appointments, setAppointments] = useState<Appointment[]>(
    () => getCachedReceptionistAppointments()?.appointments ?? []
  );
  const [loading, setLoading] = useState(
    () =>
      !(
        getCachedReceptionistBilling() &&
        getCachedReceptionistPatients() &&
        getCachedReceptionistAppointments()
      )
  );
  const [errorMsg, setErrorMsg] = useState("");

  const [emailFilter, setEmailFilter] = useState(initialEmailParam);
  const [patientIdFilter, setPatientIdFilter] = useState(initialPatientIdParam);
  const [billingPage, setBillingPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [payTarget, setPayTarget] = useState<PatientInvoice | null>(null);
  const [voidTarget, setVoidTarget] = useState<PatientInvoice | null>(null);

  const loadBilling = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const [billingData, patientsList, apptsData] = await Promise.all([
        fetchReceptionistBilling(undefined, { force: true }),
        fetchReceptionistPatients(undefined, { force: true }),
        fetchReceptionistAppointments({ force: true }),
      ]);
      setInvoices(billingData.invoices);
      setPatientNamesByEmail(billingData.patientNamesByEmail);
      setPatients(patientsList);
      setAppointments(apptsData.appointments);
    } catch (err) {
      const key = errorKeyFrom(err, "submit_failed");
      setErrorMsg(t.errors[key] || copy.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [copy.loadFailed, t.errors]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchReceptionistBilling(),
      fetchReceptionistPatients(),
      fetchReceptionistAppointments(),
    ])
      .then(([billingData, patientsList, apptsData]) => {
        if (!active) return;
        setInvoices(billingData.invoices);
        setPatientNamesByEmail(billingData.patientNamesByEmail);
        setPatients(patientsList);
        setAppointments(apptsData.appointments);
        setErrorMsg("");
      })
      .catch((err) => {
        if (!active) return;
        const key = errorKeyFrom(err, "submit_failed");
        setErrorMsg(t.errors[key] || copy.loadFailed);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [copy.loadFailed, t.errors]);

  const doctorMap = useMemo(
    () => new Map(clinic.doctors.map((d) => [d.id, d])),
    [clinic.doctors]
  );

  const matchedPatientEmail = useMemo(() => {
    if (!patientIdFilter) return "";
    return (
      patients.find((p) => (p.patientId || p.id) === patientIdFilter)?.email ?? ""
    );
  }, [patientIdFilter, patients]);

  const effectiveFilter = emailFilter.trim() ? emailFilter : matchedPatientEmail;

  const filteredInvoices = useMemo(
    () => filterActiveBillingInvoices(invoices, effectiveFilter),
    [invoices, effectiveFilter]
  );

  const totalBillingPages = Math.max(
    1,
    Math.ceil(filteredInvoices.length / BILLING_PAGE_SIZE)
  );
  const safeBillingPage = Math.min(billingPage, totalBillingPages);
  const visibleInvoices = filteredInvoices.slice(
    (safeBillingPage - 1) * BILLING_PAGE_SIZE,
    safeBillingPage * BILLING_PAGE_SIZE
  );

  const kpis = useMemo(() => {
    const activeInvoices = invoices.filter((i) => i.status === "balance_due");
    const outstandingEgp = activeInvoices.reduce((sum, i) => sum + i.balanceEgp, 0);
    const collectedEgp = invoices
      .filter((i) => i.status === "paid")
      .reduce((sum, i) => sum + i.paidAmountEgp, 0);
    const voidCount = invoices.filter((i) => i.status === "void").length;
    const historyCount = invoices.length - activeInvoices.length;
    return {
      total: activeInvoices.length,
      outstandingEgp,
      collectedEgp,
      voidCount,
      historyCount,
    };
  }, [invoices]);

  const formatPaymentMethod = (method?: string) => {
    if (method === "cash") return copy.paymentMethodCash;
    if (method === "card") return copy.paymentMethodCard;
    if (method === "other") return copy.paymentMethodOther;
    return method?.toUpperCase() ?? "";
  };

  return (
    <DashboardMotionRoot>
    <div className="w-full space-y-6">
      <header className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">{copy.portalTitle}</p>
          <h1 className="mt-1.5 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            {copy.billingTitle}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{copy.billingSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <HistoryLink
            href="/receptionist/history#invoice-history"
            label={`${copy.viewVoidedHistory} (${kpis.historyCount})`}
          />
          <Button
            type="button"
            variant="accent"
            onClick={() => setCreateOpen(true)}
            className="min-h-11 rounded-xl px-4 font-semibold"
          >
            <Plus aria-hidden="true" className="me-2 size-4" />
            <span>{copy.createInvoice}</span>
          </Button>
        </div>
      </header>

      {/* KPI Strip */}
      <motion.section
        aria-label={copy.billingTitle}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: DASHBOARD_EASE }}
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <Card className="rounded-2xl border border-border bg-card shadow-xs transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">{copy.kpiTotalInvoices}</p>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
              {kpis.total}
            </p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border border-border bg-card shadow-xs transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">{copy.kpiOutstandingEgp}</p>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums text-destructive">
              {kpis.outstandingEgp.toLocaleString()} {copy.currencyEgp}
            </p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border border-border bg-card shadow-xs transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">{copy.kpiCollectedEgp}</p>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums text-brand-primary">
              {kpis.collectedEgp.toLocaleString()} {copy.currencyEgp}
            </p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border border-border bg-card shadow-xs transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">{copy.kpiVoidCount}</p>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums text-muted-foreground">
              {kpis.voidCount}
            </p>
          </CardContent>
        </Card>
      </motion.section>

      {/* Filter Bar */}
      <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
        <div className="grid gap-1.5">
          <Label htmlFor="billing-email-filter">
            {copy.filterEmailLabel}
          </Label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id="billing-email-filter"
              value={emailFilter || matchedPatientEmail}
              onChange={(e) => {
                setPatientIdFilter("");
                setBillingPage(1);
                setEmailFilter(e.target.value);
              }}
              placeholder={copy.filterEmailPlaceholder}
              className="min-h-11 ps-9 pe-11"
            />
            {(emailFilter || patientIdFilter) && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={copy.clearFilterBtn}
                onClick={() => {
                  setPatientIdFilter("");
                  setBillingPage(1);
                  setEmailFilter("");
                }}
                className="absolute end-1 top-1/2 min-h-11 min-w-11 -translate-y-1/2 rounded-lg text-muted-foreground"
              >
                <X aria-hidden="true" className="size-4" />
              </Button>
            )}
          </div>
        </div>
      </div>

      {errorMsg && (
        <AlertErrorWithEverything
          description={errorMsg}
          onRetry={loadBilling}
          onDismiss={() => setErrorMsg("")}
          retryLabel={copy.retry}
          dismissLabel={copy.dismiss}
        />
      )}

      {loading ? (
        <div role="status" aria-live="polite" aria-busy="true" className="space-y-4">
          <span className="sr-only">{copy.loading}</span>
          <Skeleton aria-hidden="true" className="h-44 w-full rounded-2xl border border-border" />
          <Skeleton aria-hidden="true" className="h-44 w-full rounded-2xl border border-border" />
        </div>
      ) : filteredInvoices.length === 0 ? (
        <Card className="rounded-2xl border border-border bg-card p-10 text-center">
          <Receipt aria-hidden="true" className="mx-auto mb-3 size-10 text-muted-foreground/60" />
          <p className="text-sm text-muted-foreground">{copy.billingEmpty}</p>
        </Card>
      ) : (
        <div key={safeBillingPage} className="space-y-4 tab-panel-enter">
          {visibleInvoices.map((inv, index) => {
            const doc = doctorMap.get(inv.doctorId);
            const docName = doc ? localizedDoctor(doc, locale).name : inv.doctorId;
            const patientName =
              patientNamesByEmail[inv.patientEmail.toLowerCase()] || inv.patientEmail;
            const isBalanceDue = inv.status === "balance_due";
            const isPaid = inv.status === "paid";

            return (
              <motion.div
                key={inv.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.22,
                  delay: Math.min(index, 6) * 0.03,
                  ease: DASHBOARD_EASE,
                }}
              >
              <Card
                className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs transition-[border-color,box-shadow] duration-200 hover:border-primary/35 hover:shadow-md"
              >
                <CardHeader className="border-b border-border bg-muted/30 pb-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-base font-bold sm:text-lg">
                          {interpolate(copy.invoiceNumber, {
                            id: inv.id.replace("inv-", "").slice(-6).toUpperCase(),
                          })}
                        </CardTitle>
                        {isPaid ? (
                          <Badge variant="success" className="text-xs font-semibold">
                            <CheckCircle2 aria-hidden="true" className="size-3.5" />
                            {copy.statusPaid}
                          </Badge>
                        ) : isBalanceDue ? (
                          <Badge variant="destructive" className="text-xs font-semibold">
                            {copy.statusBalanceDue} ({inv.balanceEgp.toLocaleString()}{" "}
                            {copy.currencyEgp})
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="text-xs font-semibold">
                            <Ban aria-hidden="true" className="size-3.5" />
                            {copy.statusVoid}
                          </Badge>
                        )}
                        {!isBalanceDue && (
                          <Badge variant="outline" className="text-[11px] text-muted-foreground">
                            <Lock aria-hidden="true" className="size-3" />
                            {copy.immutableBadge}
                          </Badge>
                        )}
                      </div>

                      <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        <span className="font-semibold text-foreground">{patientName}</span>
                        <span>·</span>
                        <span>{inv.patientEmail}</span>
                        <span>·</span>
                        <span>
                          {interpolate(copy.issuedOn, {
                            date: formatDate(inv.issuedDate, {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            }),
                          })}
                        </span>
                        <span>·</span>
                        <span>{interpolate(copy.attendingDoctor, { name: docName })}</span>
                      </CardDescription>

                      {(inv.receiptNumber || inv.paidAt || inv.voidedAt) && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-muted-foreground">
                          {inv.receiptNumber && (
                            <span className="font-mono text-brand-primary">
                              {interpolate(copy.receiptPrefix, { number: inv.receiptNumber })}
                            </span>
                          )}
                          {inv.paymentMethod && (
                            <span>
                              {interpolate(copy.paidMethodPrefix, {
                                method: formatPaymentMethod(inv.paymentMethod),
                              })}
                            </span>
                          )}
                          {inv.paidAt && (
                            <span>
                              {interpolate(copy.paidAtLabel, {
                                date: formatDate(inv.paidAt.slice(0, 10), {
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                }),
                              })}
                            </span>
                          )}
                          {inv.voidedAt && (
                            <span>
                              {interpolate(copy.voidedAtLabel, {
                                date: formatDate(inv.voidedAt.slice(0, 10), {
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                }),
                              })}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/receptionist/billing/${encodeURIComponent(inv.id)}`}
                        className={buttonVariants({
                          variant: "outline",
                          size: "sm",
                          className: "min-h-11 rounded-xl px-3.5 text-xs font-semibold",
                        })}
                      >
                        <span>{copy.viewDetails}</span>
                        <ArrowRight aria-hidden="true" className="size-3.5 rtl:rotate-180" />
                      </Link>
                      {isBalanceDue && (
                        <>
                          <Button
                            type="button"
                            variant="accent"
                            size="sm"
                            onClick={() => setPayTarget(inv)}
                            className="min-h-11 rounded-xl px-3.5 text-xs font-semibold"
                          >
                            <Banknote aria-hidden="true" className="me-1.5 size-4" />
                            {copy.recordPayment}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setVoidTarget(inv)}
                            className="min-h-11 rounded-xl px-3.5 text-xs font-medium text-destructive hover:bg-destructive/10"
                          >
                            <Ban aria-hidden="true" className="me-1.5 size-4" />
                            {copy.voidInvoice}
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3 pt-4">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{copy.colProcedure}</TableHead>
                        <TableHead className="w-[110px]">{copy.colTooth}</TableHead>
                        <TableHead className="w-[140px] text-end">{copy.colFee}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {inv.items.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell className="font-medium text-foreground">
                            {item.procedure}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {item.tooth || copy.generalToothLabel}
                          </TableCell>
                          <TableCell className="text-end font-semibold tabular-nums text-foreground">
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
                        <TableCell className="text-end font-bold tabular-nums text-foreground">
                          {inv.totalFeeEgp.toLocaleString()} {copy.currencyEgp}
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell colSpan={2} className="text-muted-foreground">
                          {copy.paidLabel}
                        </TableCell>
                        <TableCell className="text-end font-medium tabular-nums text-brand-primary">
                          {inv.paidAmountEgp.toLocaleString()} {copy.currencyEgp}
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell colSpan={2} className="font-bold text-foreground">
                          {copy.balanceDueLabel}
                        </TableCell>
                        <TableCell
                          className={`text-end font-bold tabular-nums ${
                            inv.balanceEgp > 0 ? "text-destructive" : "text-foreground"
                          }`}
                        >
                          {inv.balanceEgp.toLocaleString()} {copy.currencyEgp}
                        </TableCell>
                      </TableRow>
                    </TableFooter>
                  </Table>

                  {inv.nextInstallmentDate && inv.balanceEgp > 0 && (
                    <p className="flex items-center gap-1.5 rounded-lg bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                      <Calendar aria-hidden="true" className="size-3.5 text-brand-primary" />
                      <span>
                        {interpolate(copy.nextInstallmentLabel, {
                          date: formatDate(inv.nextInstallmentDate, {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          }),
                        })}
                      </span>
                    </p>
                  )}
                </CardContent>
              </Card>
              </motion.div>
            );
          })}
          <PaginationBar
            page={safeBillingPage}
            totalItems={filteredInvoices.length}
            pageSize={BILLING_PAGE_SIZE}
            onPageChange={setBillingPage}
          />
        </div>
      )}

      <CreateInvoiceDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        patients={patients}
        appointments={appointments}
        initialPatientEmail={effectiveFilter || initialEmailParam}
        onCreated={(created) => {
          setInvoices((prev) => [created, ...prev]);
          void loadBilling();
        }}
      />

      <DeskRecordPaymentDialog
        invoice={payTarget}
        onOpenChange={(open) => {
          if (!open) setPayTarget(null);
        }}
        onPaid={(updated) => {
          setInvoices((prev) =>
            prev.map((inv) => (inv.id === updated.id ? updated : inv))
          );
        }}
      />

      <DeskVoidInvoiceDialog
        invoice={voidTarget}
        onOpenChange={(open) => {
          if (!open) setVoidTarget(null);
        }}
        onVoided={(updated) => {
          setInvoices((prev) =>
            prev.map((inv) => (inv.id === updated.id ? updated : inv))
          );
        }}
      />
    </div>
    </DashboardMotionRoot>
  );
}

export function ReceptionistBilling() {
  const { t } = useI18n();
  return (
    <Suspense
      fallback={
        <Skeleton label={t.receptionist.loading} className="h-24 w-full rounded-2xl border border-border" />
      }
    >
      <ReceptionistBillingContent />
    </Suspense>
  );
}

export default ReceptionistBilling;
