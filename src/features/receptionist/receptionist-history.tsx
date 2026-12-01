"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Ban, CheckCircle2, Receipt } from "lucide-react";
import { AppointmentHistoryView } from "@/components/shared/appointment-history-view";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { HistoryLink } from "@/components/shared/history-link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Appointment, PatientInvoice } from "@/data/clinic-contracts";
import { useClinic } from "@/data/use-clinic";
import { errorKeyFrom } from "@/i18n/errors";
import { formatEgp, interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { filterClosedHistoryInvoices } from "@/lib/clinic-view-filters";
import { formatInvoiceShortId } from "@/lib/utils";
import { fetchReceptionistAppointments, fetchReceptionistBilling } from "./receptionist-shared";

export function ReceptionistHistory() {
  const clinic = useClinic();
  const { locale, t } = useI18n();
  const copy = t.receptionist;
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [closedInvoices, setClosedInvoices] = useState<PatientInvoice[]>([]);
  const [patientNamesByEmail, setPatientNamesByEmail] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const [apptsData, billingData] = await Promise.all([
        fetchReceptionistAppointments(),
        fetchReceptionistBilling(),
      ]);
      setAppointments(apptsData.appointments);
      setClosedInvoices(filterClosedHistoryInvoices(billingData.invoices));
      setPatientNamesByEmail(billingData.patientNamesByEmail);
    } catch (err) {
      const key = errorKeyFrom(err, "submit_failed");
      setErrorMsg(t.errors[key] || copy.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [copy.loadFailed, t.errors]);

  useEffect(() => {
    let active = true;
    Promise.all([fetchReceptionistAppointments(), fetchReceptionistBilling()])
      .then(([apptsData, billingData]) => {
        if (!active) return;
        setAppointments(apptsData.appointments);
        setClosedInvoices(filterClosedHistoryInvoices(billingData.invoices));
        setPatientNamesByEmail(billingData.patientNamesByEmail);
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

  const invoiceColumns = useMemo<DataTableColumn<PatientInvoice>[]>(
    () => [
      {
        id: "invoice",
        header: copy.colInvoice,
        cellClassName: "font-semibold text-foreground",
        cell: (inv) =>
          interpolate(copy.invoiceNumber, {
            id: formatInvoiceShortId(inv.id, 6),
          }),
      },
      {
        id: "patient",
        header: copy.colPatient,
        cellClassName: "font-medium text-foreground",
        cell: (inv) => patientNamesByEmail[inv.patientEmail.toLowerCase()] || inv.patientEmail,
      },
      {
        id: "status",
        header: copy.colStatus,
        cell: (inv) =>
          inv.status === "paid" ? (
            <Badge variant="success" className="text-xs font-semibold">
              <CheckCircle2 aria-hidden="true" className="size-3.5" />
              {copy.statusPaid}
            </Badge>
          ) : (
            <Badge variant="secondary" className="text-xs font-semibold">
              <Ban aria-hidden="true" className="size-3.5" />
              {copy.statusVoid}
            </Badge>
          ),
      },
      {
        id: "total",
        header: copy.colTotal,
        align: "end",
        numeric: true,
        cell: (inv) => {
          const total = inv.totalFeeEgp || inv.balanceEgp + inv.paidAmountEgp;
          return (
            <span
              className={
                inv.status === "paid"
                  ? "font-semibold text-foreground"
                  : "font-semibold text-muted-foreground line-through"
              }
            >
              {formatEgp(total, locale, copy.currencyEgp)}
            </span>
          );
        },
      },
      {
        id: "details",
        header: copy.colDetails,
        align: "end",
        cell: (inv) => (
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
        ),
      },
    ],
    [copy, locale, patientNamesByEmail]
  );

  return (
    <div className="w-full space-y-10">
      <AppointmentHistoryView
        role="receptionist"
        appointments={appointments}
        services={clinic.services}
        doctors={clinic.doctors}
        loading={loading}
        error={errorMsg}
        onRetry={loadHistory}
        backHref="/receptionist/schedule"
        backLabel={t.history.backToSchedule}
        detailHrefFor={(appt) => `/receptionist/appointments/${encodeURIComponent(appt.id)}`}
        detailLabel={copy.viewDetails}
        compactTable
      />

      <section id="invoice-history" className="w-full">
        <Card className="rounded-2xl border border-border bg-card shadow-xs">
          <CardHeader className="flex flex-col gap-2 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <CardTitle className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                {copy.voidedInvoicesTitle}
              </CardTitle>
              <CardDescription className="mt-1 text-sm text-muted-foreground">
                {copy.voidedInvoicesSubtitle}
              </CardDescription>
            </div>
            <HistoryLink
              href="/receptionist/billing"
              label={copy.openBillingCta}
              showHistoryIcon={false}
            />
          </CardHeader>

          <CardContent className="p-5">
            <DataTable
              ariaLabel={copy.voidedInvoicesTitle}
              columns={invoiceColumns}
              data={closedInvoices}
              getRowId={(inv) => inv.id}
              desktopBreakpoint="lg"
              tableClassName="min-w-[560px]"
              loading={loading}
              loadingLabel={copy.loading}
              emptyState={
                <div className="rounded-2xl border border-dashed border-border bg-muted/25 p-8 text-center">
                  <Receipt
                    aria-hidden="true"
                    className="mx-auto mb-2.5 size-9 text-muted-foreground/60"
                  />
                  <p className="text-sm text-muted-foreground">{copy.voidedInvoicesEmpty}</p>
                </div>
              }
              renderMobileCard={(inv) => {
                const patientName =
                  patientNamesByEmail[inv.patientEmail.toLowerCase()] || inv.patientEmail;
                const isPaid = inv.status === "paid";
                const total = inv.totalFeeEgp || inv.balanceEgp + inv.paidAmountEgp;

                return (
                  <article
                    key={inv.id}
                    className="space-y-3 rounded-2xl border border-border bg-background/60 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-foreground">
                          {interpolate(copy.invoiceNumber, {
                            id: formatInvoiceShortId(inv.id, 6),
                          })}
                        </h3>
                        <p className="mt-0.5 text-xs font-medium text-muted-foreground [overflow-wrap:anywhere]">
                          {patientName}
                        </p>
                      </div>
                      {isPaid ? (
                        <Badge variant="success" className="text-xs font-semibold">
                          <CheckCircle2 aria-hidden="true" className="size-3.5" />
                          {copy.statusPaid}
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-xs font-semibold">
                          <Ban aria-hidden="true" className="size-3.5" />
                          {copy.statusVoid}
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
                      <p
                        className={
                          isPaid
                            ? "text-sm font-semibold tabular-nums text-foreground"
                            : "text-sm font-semibold tabular-nums text-muted-foreground line-through"
                        }
                      >
                        {formatEgp(total, locale, copy.currencyEgp)}
                      </p>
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
                    </div>
                  </article>
                );
              }}
            />
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

export default ReceptionistHistory;
