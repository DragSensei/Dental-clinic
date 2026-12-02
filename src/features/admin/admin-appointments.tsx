"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { AlertTriangle, ArrowDown, ArrowRight, ArrowUp, CalendarCheck2, CheckCircle2, Clock, UserX } from "lucide-react";
import { getAvailableDates, getAvailableSlots, hydrateAppointments } from "@/data/clinic-repository";
import type { Appointment } from "@/data/clinic-contracts";
import { useClinic } from "@/data/use-clinic";
import { errorKeyFrom } from "@/i18n/errors";
import { formatShortDate, interpolate } from "@/i18n/format";
import type { ErrorKey } from "@/i18n/dictionaries";
import { useI18n } from "@/i18n/locale-provider";
import { DataTable, type DataTableColumn, type DataTableSort } from "@/components/shared/data-table";
import { useHydrationSafeNow } from "@/components/shared/clinic-big-calendar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { AppCombobox } from "@/components/ui/combobox";
import { Label } from "@/components/ui/label";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { CancelAppointmentDialog } from "@/components/shared/cancel-appointment-dialog";
import { HistoryLink } from "@/components/shared/history-link";
import { ScheduleCheckupDialog } from "@/components/shared/schedule-checkup-dialog";
import { SearchInput } from "@/components/shared/search-input";
import { Empty, PageTitle, Panel, Status } from "@/features/admin/admin-ui";
import { getEffectiveAppointmentStatus } from "@/lib/appointment-transitions";
import { hoursUntil } from "@/lib/clinic-time";
import { filterAndSortAppointments } from "@/lib/clinic-view-filters";
import { filterClinicalAlertItems } from "@/lib/intake-constants";

export function AppointmentRows({
  appointments,
  serviceFor,
  doctorFor,
  sort,
  onSortChange,
}: {
  appointments: readonly Appointment[];
  serviceFor: (id: string) => string;
  doctorFor: (id: string) => string;
  sort?: DataTableSort | null;
  onSortChange?: (next: DataTableSort) => void;
}) {
  const { locale, t } = useI18n();
  const { mounted, now } = useHydrationSafeNow();
  const nowMs = now.getTime();

  const columns = useMemo<DataTableColumn<Appointment>[]>(() => [
    {
      id: "patient",
      header: t.admin.appointments.columns[0],
      sortKey: onSortChange ? "patient" : undefined,
      cellClassName: "break-words font-medium",
      cell: (item) => (
        <>
          <div>{item.patientName}</div>
          <div className="mt-1 flex flex-wrap items-center gap-1">
            {item.reasonCategory === "checkup" && (
              <Badge
                variant="outline"
                className="border-sky-500/40 bg-sky-500/12 text-sky-900 dark:text-sky-200 text-[11px] font-normal"
              >
                <CalendarCheck2 className="size-3 me-1" />
                {t.checkups.badge}
              </Badge>
            )}
            {item.attendanceConfirmed && (
              <Badge variant="success" className="text-[11px] font-normal">
                Confirmed by Patient ✓
              </Badge>
            )}
          </div>
          {item.note && (
            <p className="mt-1 max-w-[200px] truncate text-xs italic text-muted-foreground" title={item.note}>
              &ldquo;{item.note}&rdquo;
            </p>
          )}
        </>
      ),
    },
    {
      id: "service",
      header: t.admin.appointments.columns[1],
      cellClassName: "break-words",
      cell: (item) => serviceFor(item.serviceId),
    },
    {
      id: "doctor",
      header: t.admin.appointments.columns[2],
      cellClassName: "break-words",
      cell: (item) => doctorFor(item.doctorId),
    },
    {
      id: "dateTime",
      header: t.admin.appointments.columns[3],
      sortKey: onSortChange ? "date" : undefined,
      numeric: true,
      cell: (item) => `${formatShortDate(item.date, locale)} · ${item.time}`,
    },
    {
      id: "status",
      header: t.admin.appointments.columns[4],
      cell: (item) => (
        <Status
          status={mounted ? getEffectiveAppointmentStatus(item, nowMs) : item.status}
        />
      ),
    },
    {
      id: "actions",
      header: t.admin.appointments.columns[5],
      cell: (item) => (
        <Link
          className="group/link inline-flex min-h-11 min-w-11 items-center gap-1.5 font-medium text-brand-link underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          href={`/admin/appointments/${item.id}`}
        >
          <span>{t.admin.appointments.view}</span>
          <ArrowRight aria-hidden="true" className="size-3.5 transition-transform duration-200 group-hover/link:translate-x-0.5 rtl:rotate-180 rtl:group-hover/link:-translate-x-0.5" />
        </Link>
      ),
    },
  ], [t.admin.appointments.columns, t.admin.appointments.view, t.checkups.badge, serviceFor, doctorFor, locale, onSortChange, mounted, nowMs]);

  return (
    <DataTable
      ariaLabel={t.admin.appointments.tableLabel}
      columns={columns}
      data={appointments}
      getRowId={(item) => item.id}
      tableClassName="min-w-[900px] table-fixed"
      sort={sort}
      onSortChange={onSortChange}
      emptyState={<Empty>{t.admin.appointments.noMatch}</Empty>}
      renderMobileCard={(item, index) => (
        <motion.article
          key={item.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: 0.18,
            delay: Math.min(index * 0.025, 0.15),
            ease: "easeOut",
          }}
          whileHover={{ y: -2 }}
          className="group min-w-0 rounded-xl border border-border bg-card/60 p-4 transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-sm"
        >
          <div className="flex min-w-0 items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="min-w-0 font-semibold [overflow-wrap:anywhere]">{item.patientName}</h3>
              {item.reasonCategory === "checkup" && (
                <Badge
                  variant="outline"
                  className="mt-1 me-1 border-sky-500/40 bg-sky-500/12 text-sky-900 dark:text-sky-200 text-xs"
                >
                  <CalendarCheck2 className="size-3 me-1" />
                  {t.checkups.badge}
                </Badge>
              )}
              {item.attendanceConfirmed && (
                <Badge variant="success" className="mt-1 text-xs">
                  <CheckCircle2 className="size-3 me-1" />
                  Confirmed by Patient ✓
                </Badge>
              )}
            </div>
            <Status status={mounted ? getEffectiveAppointmentStatus(item, nowMs) : item.status} />
          </div>

          <dl className="mt-3 grid min-w-0 gap-2 text-sm">
            <div className="flex min-w-0 justify-between gap-3">
              <dt className="shrink-0 text-muted-foreground">{t.labels.service}</dt>
              <dd className="min-w-0 text-end [overflow-wrap:anywhere]">{serviceFor(item.serviceId)}</dd>
            </div>
            <div className="flex min-w-0 justify-between gap-3">
              <dt className="shrink-0 text-muted-foreground">{t.labels.clinician}</dt>
              <dd className="min-w-0 text-end [overflow-wrap:anywhere]">{doctorFor(item.doctorId)}</dd>
            </div>
            <div className="flex min-w-0 justify-between gap-3">
              <dt className="shrink-0 text-muted-foreground">{t.labels.dateTime}</dt>
              <dd className="min-w-0 text-end tabular-nums">
                {formatShortDate(item.date, locale)} · {interpolate(t.labels.cairoTime, { time: item.time })}
              </dd>
            </div>
            {item.note && (
              <div className="flex min-w-0 justify-between gap-3 border-t border-border/60 pt-1.5">
                <dt className="shrink-0 text-muted-foreground">{locale === "ar" ? "ملاحظة المريض" : "Patient Note"}</dt>
                <dd className="min-w-0 text-end text-xs italic text-muted-foreground [overflow-wrap:anywhere]">
                  &ldquo;{item.note}&rdquo;
                </dd>
              </div>
            )}
          </dl>

          <Link
            className="group/link mt-3 inline-flex min-h-11 min-w-11 items-center gap-1.5 font-medium text-brand-link underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            href={`/admin/appointments/${item.id}`}
          >
            <span>{t.admin.appointments.viewAppointment}</span>
            <ArrowRight aria-hidden="true" className="size-3.5 transition-transform duration-200 group-hover/link:translate-x-0.5 rtl:rotate-180 rtl:group-hover/link:-translate-x-0.5" />
          </Link>
        </motion.article>
      )}
    />
  );
}

export function Appointments({
  appointments,
  serviceFor,
  doctorFor,
}: {
  appointments: readonly Appointment[];
  serviceFor: (id: string) => string;
  doctorFor: (id: string) => string;
}) {
  const clinic = useClinic();
  const { locale, t } = useI18n();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [checkupDialogOpen, setCheckupDialogOpen] = useState(false);
  const [checkupSuccess, setCheckupSuccess] = useState("");

  // Cancelled appointments are excluded from /appointments and moved to /admin/history.
  const activeAppointments = appointments.filter((item) => item.status !== "cancelled");

  const rows = filterAndSortAppointments(appointments, {
    query,
    status,
    sort,
    sortDir,
    serviceFor,
    doctorFor,
  });

  return (
    <MotionConfig reducedMotion="user">
      <PageTitle
        title={t.admin.appointments.title}
        description={t.admin.appointments.description}
        action={
          <div className="flex flex-wrap items-center gap-3">
            <HistoryLink href="/admin/history" label={t.history.linkLabel} />
            <Button
              type="button"
              variant="accent"
              onClick={() => setCheckupDialogOpen(true)}
              className="min-h-11 rounded-xl px-4 font-semibold"
            >
              <CalendarCheck2 aria-hidden="true" className="me-1.5 size-4" />
              <span>{t.checkups.cta}</span>
            </Button>
          </div>
        }
      />
      {checkupSuccess && (
        <Alert className="mb-4 border-primary/30 bg-brand-subtle text-foreground">
          <CheckCircle2 aria-hidden="true" className="size-4 text-brand-primary" />
          <AlertDescription className="flex items-center justify-between gap-2 text-sm">
            <span>{checkupSuccess}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setCheckupSuccess("")}
              className="min-h-11 text-xs"
            >
              {t.receptionist.dismiss}
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <Panel>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_220px_220px] xl:gap-x-6">
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="admin-appointments-search">{t.admin.appointments.search}</Label>
            <SearchInput
              id="admin-appointments-search"
              value={query}
              onValueChange={setQuery}
              clearLabel={locale === "ar" ? "مسح البحث" : "Clear search"}
              placeholder={t.admin.appointments.searchPlaceholder}
            />
          </div>
          <AppCombobox
            label={t.admin.appointments.status}
            options={[
              { value: "all", label: t.calendarFilters.allActive },
              { value: "checkup", label: t.calendarFilters.onlyCheckups },
              { value: "confirmed", label: t.status.confirmed },
              { value: "checked_in", label: t.status.checked_in },
              { value: "in_progress", label: t.status.in_progress },
              { value: "completed", label: t.calendarFilters.doneCompleted },
              { value: "no_show", label: t.status.no_show },
            ]}
            value={status}
            onValueChange={(val) => setStatus(val || "all")}
            placeholder={t.admin.appointments.filterStatus}
            readOnly
          />
          <div className="flex items-end gap-2">
            <AppCombobox
              label={t.admin.appointments.sortBy}
              options={[
                { value: "date", label: t.admin.appointments.sortDate },
                { value: "patient", label: t.admin.appointments.sortPatient },
              ]}
              value={sort}
              onValueChange={(val) => {
                if (!val) return;
                if (val !== sort) {
                  setSort(val);
                  setSortDir("asc");
                }
              }}
              placeholder={t.admin.appointments.sortPlaceholder}
              readOnly
              className="min-w-0 flex-1"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={
                sortDir === "asc"
                  ? t.admin.appointments.sortDirectionAsc
                  : t.admin.appointments.sortDirectionDesc
              }
              title={
                sortDir === "asc"
                  ? t.admin.appointments.sortDirectionAsc
                  : t.admin.appointments.sortDirectionDesc
              }
              onClick={() => setSortDir((prev) => (prev === "asc" ? "desc" : "asc"))}
              className="min-h-11 min-w-11 shrink-0 rounded-lg"
            >
              {sortDir === "asc" ? (
                <ArrowUp aria-hidden="true" className="size-4" />
              ) : (
                <ArrowDown aria-hidden="true" className="size-4" />
              )}
            </Button>
          </div>
        </div>
        {!activeAppointments.length && (
          <div className="mt-4 rounded-xl bg-muted p-4 text-sm leading-6 text-muted-foreground">
            {t.admin.appointments.none}{" "}
            <Link
              className="mt-2 inline-flex min-h-11 items-center font-medium text-brand-link underline-offset-4 hover:underline"
              href="/book"
            >
              {t.admin.appointments.createLink}
            </Link>{" "}
            {t.admin.appointments.inSession}
          </div>
        )}
        <div className="mt-5">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${status}-${rows.length === 0 ? "empty" : "list"}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
            >
              <AppointmentRows
                appointments={rows}
                serviceFor={serviceFor}
                doctorFor={doctorFor}
                sort={{ key: sort, direction: sortDir }}
                onSortChange={(next) => {
                  setSort(next.key);
                  setSortDir(next.direction);
                }}
              />
            </motion.div>
          </AnimatePresence>
        </div>
      </Panel>
      <ScheduleCheckupDialog
        open={checkupDialogOpen}
        onOpenChange={setCheckupDialogOpen}
        services={clinic.services}
        doctors={clinic.doctors}
        apiEndpoint="/api/receptionist/appointments"
        onScheduled={(created) => {
          setCheckupSuccess(
            interpolate(t.checkups.successNotice, {
              patient: created.patientName,
              date: created.date,
              time: created.time,
            })
          );
          void hydrateAppointments();
        }}
      />
    </MotionConfig>
  );
}

export function AppointmentDetail({
  id,
  appointments,
  serviceFor,
  doctorFor,
}: {
  id: string;
  appointments: readonly Appointment[];
  serviceFor: (id: string) => string;
  doctorFor: (id: string) => string;
}) {
  const { locale, t } = useI18n();
  const { mounted, now } = useHydrationSafeNow();
  const nowMs = now.getTime();
  const clinic = useClinic();
  const item = appointments.find((appointment) => appointment.id === id);
  const [date, setDate] = useState(item?.date ?? "");
  const [time, setTime] = useState(item?.time ?? "");
  const [pending, setPending] = useState(false);
  const dates = item ? getAvailableDates(item.serviceId, item.doctorId) : [];
  const slots = item && date ? getAvailableSlots(item.serviceId, item.doctorId, date) : [];
  const [error, setError] = useState<ErrorKey | "">("");
  const [notice, setNotice] = useState<
    "cancelled" | "rescheduled" | "attendedRecorded" | "markedNoShow" | ""
  >("");
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);

  if (!item) {
    return (
      <>
        <PageTitle title={t.admin.detail.notFoundTitle} description={t.admin.detail.notFoundBody} />
        <Link className={buttonVariants({ variant: "outline", className: "min-h-11" })} href="/admin/appointments">
          {t.admin.detail.back}
        </Link>
      </>
    );
  }

  const serviceDuration = clinic.services.find((srv) => srv.id === item.serviceId)?.durationMinutes;
  const effectiveStatus = mounted
    ? getEffectiveAppointmentStatus(item, nowMs, serviceDuration)
    : item.status;
  const isExpired = effectiveStatus === "expired";
  const canConfirmPreVisit =
    mounted &&
    item.status === "confirmed" &&
    !item.attendanceConfirmed &&
    hoursUntil(item.date, item.time, nowMs) > 0;

  const intake = clinic.getPatientIntakeForm(item.email);
  const clinicalAllergies = intake ? filterClinicalAlertItems(intake.allergies) : [];
  const clinicalConditions = intake ? filterClinicalAlertItems(intake.conditions) : [];
  const hasMedicalAlert = clinicalAllergies.length > 0 || clinicalConditions.length > 0;

  const reservationDetails: [string, string][] = [
    [t.labels.patient, item.patientName],
    [t.labels.email, item.email],
    [t.labels.phone, item.phone],
    [t.labels.service, serviceFor(item.serviceId)],
    [t.labels.doctor, doctorFor(item.doctorId)],
    [t.labels.dateTime, `${formatShortDate(item.date, locale)} · ${interpolate(t.labels.cairoTime, { time: item.time })}`],
    ...(item.note ? [[locale === "ar" ? "ملاحظة المريض" : "Patient Note", item.note] as [string, string]] : []),
  ];

  return (
    <MotionConfig reducedMotion="user">
      <PageTitle
        title={t.admin.detail.title}
        description={t.admin.detail.body}
        action={
          <Link className={buttonVariants({ variant: "outline", className: "min-h-11" })} href="/admin/appointments">
            {t.admin.detail.back}
          </Link>
        }
      />

      {/* Workflow #3 Step 5 System Sync: Medical Alert Banner */}
      <AnimatePresence initial={false}>
        {hasMedicalAlert && (
          <motion.div
            key="medical-alert"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
          >
            <Alert variant="destructive" className="mb-6 border-destructive/50 bg-destructive/10 text-destructive dark:border-destructive">
              <AlertTriangle className="size-5 shrink-0" />
              <div>
                <AlertTitle className="font-bold text-destructive">
                  Medical Alert: High-Risk Clinical Factors
                </AlertTitle>
                <AlertDescription className="mt-1 text-sm font-medium">
                  {clinicalAllergies.length > 0 && (
                    <span className="me-3">
                      <strong>Allergies:</strong> {clinicalAllergies.join(", ")}
                    </span>
                  )}
                  {clinicalConditions.length > 0 && (
                    <span>
                      <strong>Conditions:</strong> {clinicalConditions.join(", ")}
                    </span>
                  )}
                </AlertDescription>
              </div>
            </Alert>
          </motion.div>
        )}
      </AnimatePresence>

      <div aria-live="polite">
        <AnimatePresence initial={false}>
          {error && (
            <motion.div
              key="detail-error"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
              className="mb-4"
            >
              <AlertErrorWithEverything
                description={t.errors[error]}
                onDismiss={() => setError("")}
                dismissLabel={locale === "ar" ? "إغلاق" : "Dismiss"}
              />
            </motion.div>
          )}
          {notice && (
            <motion.p
              key="detail-notice"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
              className="mb-4 rounded-lg border border-brand-border bg-brand-subtle p-3 text-sm font-medium"
            >
              {t.admin.detail[notice]}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      <div className="grid min-w-0 gap-5 lg:grid-cols-[1.2fr_0.8fr]">
        <Panel className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">{t.admin.detail.reservation}</h2>
            <div className="flex flex-wrap items-center gap-1.5">
              {item.reasonCategory === "checkup" && (
                <Badge
                  variant="outline"
                  className="border-sky-500/40 bg-sky-500/12 text-sky-900 dark:text-sky-200 text-xs"
                >
                  <CalendarCheck2 className="size-3 me-1" />
                  {t.checkups.badge}
                </Badge>
              )}
              {item.attendanceConfirmed && (
                <Badge variant="success" className="text-xs">
                  <CheckCircle2 className="size-3 me-1" />
                  Confirmed by Patient ✓
                </Badge>
              )}
            </div>
          </div>

          <dl className="mt-5 grid min-w-0 gap-4 sm:grid-cols-2">
            {reservationDetails.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
                <dd className="mt-1 min-w-0 text-sm [overflow-wrap:anywhere]">{value}</dd>
              </div>
            ))}
            <div className="min-w-0">
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">{t.labels.status}</dt>
              <dd className="mt-1">
                <Status status={effectiveStatus} />
              </dd>
            </div>
          </dl>

          {isExpired && (
            <Alert className="mt-5 border-brand-border bg-accent/45 text-foreground">
              <Clock className="size-4 shrink-0 text-foreground" />
              <div>
                <AlertTitle className="font-semibold text-foreground">
                  {t.admin.detail.expiredNoticeTitle}
                </AlertTitle>
                <AlertDescription className="mt-1 text-xs leading-5 text-muted-foreground">
                  {t.admin.detail.expiredNoticeBody}
                </AlertDescription>
              </div>
            </Alert>
          )}

          {item.status === "confirmed" && (
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {canConfirmPreVisit && (
                <Button
                  type="button"
                  variant="accent"
                  className="min-h-11 transition-transform active:scale-[0.98]"
                  disabled={pending}
                  onClick={async () => {
                    setError("");
                    setNotice("");
                    setPending(true);
                    try {
                      await clinic.confirmAppointmentAttendance(item.id);
                    } catch (cause) {
                      setError(errorKeyFrom(cause, "invalid_transition"));
                    } finally {
                      setPending(false);
                    }
                  }}
                >
                  <CheckCircle2 className="size-4 me-1.5" />
                  {t.patient.banners.confirmAttendance}
                </Button>
              )}
              {isExpired && (
                <>
                  <Button
                    type="button"
                    variant="accent"
                    className="min-h-11 transition-transform active:scale-[0.98]"
                    disabled={pending}
                    onClick={async () => {
                      setError("");
                      setNotice("");
                      setPending(true);
                      try {
                        await clinic.recordExpiredAttendance(item.id);
                        setNotice("attendedRecorded");
                      } catch (cause) {
                        setError(errorKeyFrom(cause, "invalid_transition"));
                      } finally {
                        setPending(false);
                      }
                    }}
                  >
                    <CheckCircle2 className="size-4 me-1.5" />
                    {t.admin.detail.markAttended}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 transition-transform active:scale-[0.98]"
                    disabled={pending}
                    onClick={async () => {
                      setError("");
                      setNotice("");
                      setPending(true);
                      try {
                        await clinic.markAppointmentNoShow(item.id);
                        setNotice("markedNoShow");
                      } catch (cause) {
                        setError(errorKeyFrom(cause, "invalid_transition"));
                      } finally {
                        setPending(false);
                      }
                    }}
                  >
                    <UserX className="size-4 me-1.5" />
                    {t.admin.detail.markNoShow}
                  </Button>
                </>
              )}
              <Button
                type="button"
                className="min-h-11 transition-transform active:scale-[0.98]"
                variant="destructive"
                disabled={pending}
                onClick={() => setCancelDialogOpen(true)}
              >
                {t.admin.detail.cancel}
              </Button>
            </div>
          )}

          <CancelAppointmentDialog
            open={cancelDialogOpen}
            onOpenChange={setCancelDialogOpen}
            title={locale === "ar" ? "تأكيد إلغاء الموعد" : "Confirm Appointment Cancellation"}
            description={
              locale === "ar"
                ? `هل أنت متأكد من إلغاء موعد المريض (${item.patientName}) في ${formatShortDate(item.date, locale)} الساعة ${item.time}؟`
                : `Are you sure you want to cancel the appointment for ${item.patientName} on ${formatShortDate(item.date, locale)} at ${item.time}?`
            }
            warningTitle={
              locale === "ar" ? "تحذير: إجراء إداري نهائي" : "Warning: Irreversible Admin Action"
            }
            warningDescription={
              locale === "ar"
                ? "سيتم تحرير خانة الطبيب والعيادة فور تأكيد الإلغاء. لمنع الإلغاء العرضي، اضغط مطولاً على الزر لتأكيد العملية."
                : "This action will permanently cancel the booking and release the clinician's chair and calendar slot. To prevent accidental cancellation, press and hold the button below."
            }
            keepLabel={locale === "ar" ? "الاحتفاظ بالموعد" : "Keep Appointment"}
            holdLabel={locale === "ar" ? "اضغط مطولاً لتأكيد الإلغاء" : "Hold to Cancel Appointment"}
            holdingLabel={locale === "ar" ? "استمر بالضغط للإلغاء..." : "Keep holding to cancel..."}
            completeLabel={locale === "ar" ? "تم إلغاء الموعد" : "Appointment Cancelled"}
            pending={pending}
            onHoldComplete={async () => {
              setError("");
              setNotice("");
              setPending(true);
              try {
                await clinic.cancelAppointment(item.id);
                setNotice("cancelled");
                setTimeout(() => {
                  setCancelDialogOpen(false);
                }, 400);
              } catch (cause) {
                setError(errorKeyFrom(cause, "cancel_failed"));
              } finally {
                setPending(false);
              }
            }}
          />
        </Panel>

        <Panel className="min-w-0">
          <h2 className="text-lg font-semibold">{t.admin.detail.rescheduleTitle}</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{t.admin.detail.rescheduleBody}</p>

          {item.status !== "confirmed" ? (
            <p className="mt-5 text-sm text-muted-foreground">{t.admin.detail.cancelledNote}</p>
          ) : (
            <form
              className="mt-5 grid gap-4"
              onSubmit={async (event: FormEvent) => {
                event.preventDefault();
                setError("");
                setNotice("");
                setPending(true);
                try {
                  await clinic.rescheduleAppointment(item.id, date, time);
                  setNotice("rescheduled");
                } catch (cause) {
                  setError(errorKeyFrom(cause, "reschedule_failed"));
                } finally {
                  setPending(false);
                }
              }}
            >
              <AppCombobox
                label={t.admin.detail.availableDate}
                options={dates.map((day) => ({ value: day, label: formatShortDate(day, locale) }))}
                value={date}
                onValueChange={(nextDate) => {
                  setDate(nextDate);
                  setTime("");
                }}
                placeholder={t.admin.detail.chooseDate}
                emptyMessage={t.admin.detail.noDates}
              />
              <AppCombobox
                label={t.admin.detail.availableTime}
                options={slots.map((slot) => ({ value: slot, label: slot }))}
                value={time}
                onValueChange={setTime}
                placeholder={t.admin.detail.chooseTime}
                emptyMessage={t.admin.detail.noTimes}
                disabled={!date}
              />
              <Button
                type="submit"
                variant="accent"
                className="min-h-11 font-semibold transition-transform active:scale-[0.98]"
                disabled={pending || !date || !time || !dates.includes(date) || !slots.includes(time)}
              >
                {t.admin.detail.saveTime}
              </Button>
            </form>
          )}
        </Panel>
      </div>
    </MotionConfig>
  );
}
