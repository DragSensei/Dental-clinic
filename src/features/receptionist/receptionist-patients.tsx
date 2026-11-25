"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  ArrowRight,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  FolderOpen,
  Mail,
  Search,
  ShieldCheck,
  UserCheck,
  UserRound,
  X,
} from "lucide-react";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { DASHBOARD_EASE, DashboardMotionRoot } from "@/components/shared/dashboard-motion";
import { PaginationBar } from "@/components/shared/pagination-bar";
import { usePortalNavigation } from "@/components/shared/portal-navigation-context";
import { ScheduleCheckupDialog } from "@/components/shared/schedule-checkup-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import { useClinic } from "@/data/use-clinic";
import { errorKeyFrom } from "@/i18n/errors";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import {
  fetchReceptionistPatients,
  getCachedReceptionistPatients,
  ReceptionistMedicalHistoryBadge,
  ReceptionistPhoneLink,
  ReceptionistStatusBadge,
  type ReceptionistPatientRecord,
  type ReceptionistPatientVisitSummary,
} from "./receptionist-shared";

const PATIENTS_PAGE_SIZE = 6;

export function ReceptionistPatients() {
  const router = useRouter();
  const { beginNavigation, prefetch } = usePortalNavigation();
  const { locale, formatDate, formatTime, t } = useI18n();
  const copy = t.receptionist;
  const clinic = useClinic();

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [patients, setPatients] = useState<ReceptionistPatientRecord[]>(
    () => getCachedReceptionistPatients() ?? []
  );
  const [loading, setLoading] = useState(() => !getCachedReceptionistPatients());
  const [errorMsg, setErrorMsg] = useState("");
  const [checkupPatient, setCheckupPatient] = useState<ReceptionistPatientRecord | null>(null);
  const [checkupSuccess, setCheckupSuccess] = useState("");

  useEffect(() => {
    prefetch("/receptionist/patients/files");
  }, [prefetch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const loadPatients = useCallback(
    async (q: string) => {
      setLoading(true);
      setErrorMsg("");
      try {
        const list = await fetchReceptionistPatients(q, { force: true });
        setPatients(list);
      } catch (err) {
        const key = errorKeyFrom(err, "submit_failed");
        setErrorMsg(t.errors[key] || copy.loadFailed);
      } finally {
        setLoading(false);
      }
    },
    [copy.loadFailed, t.errors]
  );

  useEffect(() => {
    let active = true;
    fetchReceptionistPatients(debouncedQuery)
      .then((list) => {
        if (!active) return;
        setPatients(list);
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
  }, [debouncedQuery, copy.loadFailed, t.errors]);

  const serviceMap = useMemo(
    () => new Map(clinic.services.map((s) => [s.id, s])),
    [clinic.services]
  );
  const doctorMap = useMemo(
    () => new Map(clinic.doctors.map((d) => [d.id, d])),
    [clinic.doctors]
  );

  const renderVisitLine = (visit: ReceptionistPatientVisitSummary | null) => {
    if (!visit) {
      return <span className="text-xs text-muted-foreground">{copy.noVisitRecorded}</span>;
    }
    const srv = serviceMap.get(visit.serviceId);
    const doc = doctorMap.get(visit.doctorId);
    const srvTitle = srv ? localizedService(srv, locale).title : visit.serviceId;
    const docName = doc ? localizedDoctor(doc, locale).name : visit.doctorId;

    return (
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-foreground">{srvTitle}</span>
          <ReceptionistStatusBadge status={visit.status} />
        </div>
        <p className="text-xs text-muted-foreground tabular-nums">
          {formatDate(visit.date, { weekday: "short", month: "short", day: "numeric" })} ·{" "}
          {formatTime(visit.time)} · {docName}
        </p>
      </div>
    );
  };

  const totalPages = Math.max(1, Math.ceil(patients.length / PATIENTS_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visiblePatients = patients.slice(
    (safePage - 1) * PATIENTS_PAGE_SIZE,
    safePage * PATIENTS_PAGE_SIZE
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    setPage(1);
    setDebouncedQuery(trimmed);
    void loadPatients(trimmed);
  };

  return (
    <DashboardMotionRoot>
    <div className="w-full space-y-6">
      <header className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">{copy.portalTitle}</p>
          <h1 className="mt-1.5 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            {copy.patientsTitle}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{copy.patientsSubtitle}</p>
        </div>
        <Badge
          variant="outline"
          className="h-auto w-fit max-w-full shrink whitespace-normal py-1.5 text-start text-xs leading-snug"
        >
          <ShieldCheck aria-hidden="true" className="size-3.5 shrink-0" />
          <span>{copy.clinicalReadOnlyHint}</span>
        </Badge>
      </header>

      <Card className="rounded-2xl border border-border bg-card shadow-xs">
        <CardHeader className="border-b border-border pb-4">
          <CardTitle className="text-base font-semibold">{copy.patientsSearchLabel}</CardTitle>
          <form
            onSubmit={handleSubmit}
            className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center"
          >
            <div className="relative flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={copy.patientsSearchPlaceholder}
                aria-label={copy.patientsSearchLabel}
                className="min-h-11 ps-9 pe-11"
              />
              {query && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={copy.clearSearch}
                  onClick={() => {
                    setQuery("");
                    setDebouncedQuery("");
                  }}
                  className="absolute end-1 top-1/2 min-h-11 min-w-11 -translate-y-1/2 rounded-lg text-muted-foreground"
                >
                  <X aria-hidden="true" className="size-4" />
                </Button>
              )}
            </div>
            <Button
              type="submit"
              variant="accent"
              className="min-h-11 rounded-xl px-5 font-semibold"
            >
              {copy.searchBtn}
            </Button>
          </form>
        </CardHeader>

        <CardContent className="space-y-4 p-5">
          {checkupSuccess && (
            <Alert className="border-primary/30 bg-brand-subtle text-foreground">
              <CheckCircle2 aria-hidden="true" className="size-4 text-brand-primary" />
              <AlertDescription className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                <span>{checkupSuccess}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setCheckupSuccess("")}
                  className="min-h-11 text-xs"
                >
                  {copy.dismiss}
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {errorMsg && (
            <AlertErrorWithEverything
              description={errorMsg}
              onRetry={() => loadPatients(debouncedQuery)}
              onDismiss={() => setErrorMsg("")}
              retryLabel={copy.retry}
              dismissLabel={copy.dismiss}
            />
          )}

          {loading ? (
            <div role="status" aria-live="polite" aria-busy="true" className="space-y-3">
              <span className="sr-only">{copy.loading}</span>
              <Skeleton aria-hidden="true" className="h-32 w-full rounded-2xl border border-border" />
              <Skeleton aria-hidden="true" className="h-32 w-full rounded-2xl border border-border" />
            </div>
          ) : patients.length === 0 ? (
            <p className="rounded-xl bg-muted/40 py-10 text-center text-sm text-muted-foreground">
              {copy.patientsEmpty}
            </p>
          ) : (
            <>
            <div key={safePage} className="grid gap-4 tab-panel-enter">
              {visiblePatients.map((patient, index) => {
                const targetPatientId = patient.patientId || patient.id || "";
                const filesHref = `/receptionist/patients/files?patientId=${encodeURIComponent(targetPatientId)}`;
                return (
                <motion.article
                  key={patient.email}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.22,
                    delay: Math.min(index, 6) * 0.03,
                    ease: DASHBOARD_EASE,
                  }}
                  whileHover={{ y: -2 }}
                  onMouseEnter={() => {
                    if (targetPatientId) prefetch(filesHref);
                  }}
                  onFocus={() => {
                    if (targetPatientId) prefetch(filesHref);
                  }}
                  onClick={(e) => {
                    if (
                      (e.target as HTMLElement).closest(
                        "a,button,input,select,textarea,[role='button']"
                      )
                    ) {
                      return;
                    }
                    if (targetPatientId) {
                      beginNavigation(filesHref);
                      router.push(filesHref);
                    }
                  }}
                  className="cursor-pointer space-y-3 rounded-2xl border border-border bg-background/60 p-4 transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-md"
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold text-foreground">
                          {patient.name}
                        </h2>
                        {patient.hasAccount ? (
                          <Badge variant="success" className="text-xs">
                            <UserCheck aria-hidden="true" className="size-3.5" />
                            {copy.registeredBadge}
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="text-xs">
                            <UserRound aria-hidden="true" className="size-3.5" />
                            {copy.guestBadge}
                          </Badge>
                        )}
                        <ReceptionistMedicalHistoryBadge alert={patient.intakeStatus} />
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5 break-all">
                          <Mail aria-hidden="true" className="size-3.5 shrink-0" />
                          {patient.email}
                        </span>
                        <ReceptionistPhoneLink phone={patient.phone} />
                      </div>
                    </div>

                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="flex flex-wrap items-center gap-3"
                    >
                      <div className="rounded-xl border border-border bg-card px-3 py-2 text-xs">
                        <span className="block text-muted-foreground">
                          {copy.unpaidSummaryLabel}
                        </span>
                        <span
                          className={`font-semibold tabular-nums ${
                            patient.unpaidBalanceEgp > 0
                              ? "text-destructive"
                              : "text-foreground"
                          }`}
                        >
                          {patient.unpaidBalanceEgp.toLocaleString()} {copy.currencyEgp}
                        </span>
                        {patient.unpaidInvoiceCount > 0 && (
                          <span className="ms-1.5 text-[11px] text-muted-foreground">
                            (
                            {interpolate(copy.unpaidCountLabel, {
                              count: patient.unpaidInvoiceCount,
                            })}
                            )
                          </span>
                        )}
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setCheckupPatient(patient)}
                        className="min-h-11 rounded-xl px-3.5 text-xs font-semibold"
                      >
                        <CalendarCheck2 aria-hidden="true" className="me-1.5 size-4" />
                        <span>{t.checkups.cta}</span>
                      </Button>

                      <Link
                        href={filesHref}
                        prefetch
                        className={buttonVariants({
                          variant: "outline",
                          size: "sm",
                          className: "min-h-11 rounded-xl px-3.5 text-xs font-semibold",
                        })}
                      >
                        <FolderOpen aria-hidden="true" className="me-1.5 size-4" />
                        <span>{copy.openFilesBtn}</span>
                      </Link>

                      <Link
                        href={`/receptionist/billing?patientId=${encodeURIComponent(targetPatientId)}`}
                        prefetch
                        className={buttonVariants({
                          variant: "outline",
                          size: "sm",
                          className: "min-h-11 rounded-xl px-3.5 text-xs font-semibold",
                        })}
                      >
                        <CreditCard aria-hidden="true" className="me-1.5 size-4" />
                        <span>{copy.openBillingBtn}</span>
                        <ArrowRight
                          aria-hidden="true"
                          className="ms-1.5 size-3.5 rtl:rotate-180"
                        />
                      </Link>
                    </div>
                  </div>

                  <div className="grid gap-3 border-t border-border/70 pt-3 sm:grid-cols-2">
                    <div className="rounded-xl bg-muted/35 p-3">
                      <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        <CalendarClock aria-hidden="true" className="size-3.5" />
                        {copy.latestVisitLabel}
                      </p>
                      {renderVisitLine(patient.latestVisit)}
                    </div>
                    <div className="rounded-xl bg-muted/35 p-3">
                      <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        <CalendarClock aria-hidden="true" className="size-3.5" />
                        {copy.nextVisitLabel}
                      </p>
                      {renderVisitLine(patient.nextVisit)}
                    </div>
                  </div>
                </motion.article>
                );
              })}
            </div>
            <PaginationBar
              page={safePage}
              totalItems={patients.length}
              pageSize={PATIENTS_PAGE_SIZE}
              onPageChange={setPage}
            />
            </>
          )}
        </CardContent>
      </Card>

      <ScheduleCheckupDialog
        open={Boolean(checkupPatient)}
        onOpenChange={(open) => {
          if (!open) setCheckupPatient(null);
        }}
        services={clinic.services}
        doctors={clinic.doctors}
        defaultPatient={
          checkupPatient
            ? {
                name: checkupPatient.name,
                email: checkupPatient.email,
                phone: checkupPatient.phone,
              }
            : undefined
        }
        apiEndpoint="/api/receptionist/appointments"
        onScheduled={(created) => {
          setCheckupSuccess(
            interpolate(t.checkups.successNotice, {
              patient: created.patientName,
              date: formatDate(created.date, {
                weekday: "short",
                month: "short",
                day: "numeric",
              }),
              time: formatTime(created.time),
            })
          );
          void loadPatients(debouncedQuery);
        }}
      />
    </div>
    </DashboardMotionRoot>
  );
}

export default ReceptionistPatients;
