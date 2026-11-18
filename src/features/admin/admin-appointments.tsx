"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { AlertTriangle, ArrowRight, CalendarCheck2, CheckCircle2, Search, X } from "lucide-react";
import { getAvailableDates, getAvailableSlots, hydrateAppointments } from "@/data/clinic-repository";
import type { Appointment } from "@/data/mock/catalog";
import { useClinic } from "@/data/use-clinic";
import { errorKeyFrom } from "@/i18n/errors";
import { interpolate } from "@/i18n/format";
import type { ErrorKey } from "@/i18n/dictionaries";
import { useI18n } from "@/i18n/locale-provider";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { AppCombobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { HoldButton } from "@/components/ui/hold-button";
import { HistoryLink } from "@/components/shared/history-link";
import { ScheduleCheckupDialog } from "@/components/shared/schedule-checkup-dialog";
import { Empty, PageTitle, Panel, Status, field, labelClass, useDateLabel } from "@/features/admin/admin-ui";

export function AppointmentRows({
  appointments,
  serviceFor,
  doctorFor,
}: {
  appointments: readonly Appointment[];
  serviceFor: (id: string) => string;
  doctorFor: (id: string) => string;
}) {
  const { locale, t } = useI18n();
  const dateLabel = useDateLabel();
  if (!appointments.length) return <Empty>{t.admin.appointments.noMatch}</Empty>;

  return (
    <>
      <div className="grid min-w-0 gap-3 xl:hidden">
        {appointments.map((item, index) => (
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
              <Status status={item.status} />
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
                  {dateLabel(item.date)} · {interpolate(t.labels.utc, { time: item.time })}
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
              className="group/link mt-3 inline-flex min-h-11 min-w-11 items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              href={`/admin/appointments/${item.id}`}
            >
              <span>{t.admin.appointments.viewAppointment}</span>
              <ArrowRight aria-hidden="true" className="size-3.5 transition-transform duration-200 group-hover/link:translate-x-0.5 rtl:rotate-180 rtl:group-hover/link:-translate-x-0.5" />
            </Link>
          </motion.article>
        ))}
      </div>

      <div
        role="region"
        aria-label={t.admin.appointments.tableLabel}
        tabIndex={0}
        className="hidden min-w-0 overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring xl:block"
      >
        <table className="w-full min-w-[900px] table-fixed border-collapse text-start text-sm">
          <thead>
            <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
              {t.admin.appointments.columns.map((heading) => (
                <th scope="col" key={heading} className="px-3 py-3 font-medium">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {appointments.map((item, index) => (
              <motion.tr
                key={item.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.16,
                  delay: Math.min(index * 0.02, 0.14),
                  ease: "easeOut",
                }}
                className="align-middle transition-colors hover:bg-muted/35"
              >
                <td className="break-words px-3 py-4 font-medium">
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
                </td>
                <td className="break-words px-3 py-4">{serviceFor(item.serviceId)}</td>
                <td className="break-words px-3 py-4">{doctorFor(item.doctorId)}</td>
                <td className="px-3 py-4 tabular-nums">
                  {dateLabel(item.date)} · {item.time}
                </td>
                <td className="px-3 py-4">
                  <Status status={item.status} />
                </td>
                <td className="px-3 py-4">
                  <Link
                    className="group/link inline-flex min-h-11 min-w-11 items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    href={`/admin/appointments/${item.id}`}
                  >
                    <span>{t.admin.appointments.view}</span>
                    <ArrowRight aria-hidden="true" className="size-3.5 transition-transform duration-200 group-hover/link:translate-x-0.5 rtl:rotate-180 rtl:group-hover/link:-translate-x-0.5" />
                  </Link>
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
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
  const [checkupDialogOpen, setCheckupDialogOpen] = useState(false);
  const [checkupSuccess, setCheckupSuccess] = useState("");

  // Cancelled appointments are excluded from /appointments and moved to /admin/history.
  const activeAppointments = appointments.filter((item) => item.status !== "cancelled");

  const rows = activeAppointments
    .filter((item) => {
      if (status === "checkup") {
        if (item.reasonCategory !== "checkup") return false;
      } else if (status !== "all" && item.status !== status) {
        return false;
      }
      return `${item.patientName} ${item.email} ${item.phone} ${serviceFor(item.serviceId)} ${doctorFor(
        item.doctorId
      )} ${item.note ?? ""}`
        .toLowerCase()
        .includes(query.toLowerCase());
    })
    .slice()
    .sort((a, b) =>
      sort === "patient"
        ? a.patientName.localeCompare(b.patientName)
        : `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)
    );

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
          <label className={labelClass}>
            {t.admin.appointments.search}
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                className={`${field} ps-10 pe-11`}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t.admin.appointments.searchPlaceholder}
              />
              <AnimatePresence>
                {query && (
                  <motion.button
                    type="button"
                    aria-label={locale === "ar" ? "مسح البحث" : "Clear search"}
                    initial={{ opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.85 }}
                    transition={{ duration: 0.14 }}
                    onClick={() => setQuery("")}
                    className="absolute end-1 top-1/2 grid size-10 min-h-11 min-w-11 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:text-foreground"
                  >
                    <X aria-hidden="true" className="size-4" />
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
          </label>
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
            onValueChange={setStatus}
            placeholder={t.admin.appointments.filterStatus}
            readOnly
          />
          <AppCombobox
            label={t.admin.appointments.sortBy}
            options={[
              { value: "date", label: t.admin.appointments.sortDate },
              { value: "patient", label: t.admin.appointments.sortPatient },
            ]}
            value={sort}
            onValueChange={setSort}
            placeholder={t.admin.appointments.sortPlaceholder}
          />
        </div>
        {!activeAppointments.length && (
          <div className="mt-4 rounded-xl bg-muted p-4 text-sm leading-6 text-muted-foreground">
            {t.admin.appointments.none}{" "}
            <Link
              className="mt-2 inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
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
              key={`${status}-${sort}-${rows.length === 0 ? "empty" : "list"}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
            >
              <AppointmentRows appointments={rows} serviceFor={serviceFor} doctorFor={doctorFor} />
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
  const dateLabel = useDateLabel();
  const clinic = useClinic();
  const item = appointments.find((appointment) => appointment.id === id);
  const [date, setDate] = useState(item?.date ?? "");
  const [time, setTime] = useState(item?.time ?? "");
  const [pending, setPending] = useState(false);
  const dates = item ? getAvailableDates(item.serviceId, item.doctorId) : [];
  const slots = item && date ? getAvailableSlots(item.serviceId, item.doctorId, date) : [];
  const [error, setError] = useState<ErrorKey | "">("");
  const [notice, setNotice] = useState<"cancelled" | "rescheduled" | "">("");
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

  const intake = clinic.getPatientIntakeForm(item.email);
  const hasMedicalAlert = intake && (intake.allergies.length > 0 || intake.conditions.length > 0);

  const reservationDetails: [string, string][] = [
    [t.labels.patient, item.patientName],
    [t.labels.email, item.email],
    [t.labels.phone, item.phone],
    [t.labels.service, serviceFor(item.serviceId)],
    [t.labels.doctor, doctorFor(item.doctorId)],
    [t.labels.dateTime, `${dateLabel(item.date)} · ${interpolate(t.labels.utc, { time: item.time })}`],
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
                  {intake.allergies.length > 0 && (
                    <span className="me-3">
                      <strong>Allergies:</strong> {intake.allergies.join(", ")}
                    </span>
                  )}
                  {intake.conditions.length > 0 && (
                    <span>
                      <strong>Conditions:</strong> {intake.conditions.join(", ")}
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
            <motion.p
              key="detail-error"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
              className="mb-4 text-sm text-destructive"
            >
              {t.errors[error]}
            </motion.p>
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
                <Status status={item.status} />
              </dd>
            </div>
          </dl>

          {item.status === "confirmed" && (
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {!item.attendanceConfirmed && (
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

          <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
            <DialogContent className="rounded-3xl sm:max-w-md">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-lg font-bold text-destructive">
                  <AlertTriangle className="size-5 text-destructive" />
                  {locale === "ar" ? "تأكيد إلغاء الموعد" : "Confirm Appointment Cancellation"}
                </DialogTitle>
                <DialogDescription className="text-xs pt-1 leading-relaxed">
                  {locale === "ar"
                    ? `هل أنت متأكد من إلغاء موعد المريض (${item.patientName}) في ${dateLabel(item.date)} الساعة ${item.time}؟`
                    : `Are you sure you want to cancel the appointment for ${item.patientName} on ${dateLabel(item.date)} at ${item.time}?`}
                </DialogDescription>
              </DialogHeader>

              <Alert variant="destructive" className="border-destructive/30 bg-destructive/10 text-destructive my-1">
                <AlertTriangle className="size-4 text-destructive" />
                <AlertTitle className="text-xs font-semibold">
                  {locale === "ar" ? "تحذير: إجراء إداري نهائي" : "Warning: Irreversible Admin Action"}
                </AlertTitle>
                <AlertDescription className="text-xs text-destructive/90 mt-1 leading-relaxed">
                  {locale === "ar"
                    ? "سيتم تحرير خانة الطبيب والعيادة فور تأكيد الإلغاء. لمنع الإلغاء العرضي، اضغط مطولاً على الزر لتأكيد العملية."
                    : "This action will permanently cancel the booking and release the clinician's chair and calendar slot. To prevent accidental cancellation, press and hold the button below."}
                </AlertDescription>
              </Alert>

              <DialogFooter className="gap-2 sm:gap-0 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending}
                  onClick={() => setCancelDialogOpen(false)}
                  className="min-h-11 rounded-xl text-xs"
                >
                  {locale === "ar" ? "الاحتفاظ بالموعد" : "Keep Appointment"}
                </Button>
                <HoldButton
                  variant="destructive"
                  holdDuration={1500}
                  disabled={pending}
                  holdingLabel={locale === "ar" ? "استمر بالضغط للإلغاء..." : "Keep holding to cancel..."}
                  completeLabel={locale === "ar" ? "تم إلغاء الموعد" : "Appointment Cancelled"}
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
                  className="min-h-11 rounded-xl text-xs font-semibold"
                >
                  {locale === "ar" ? "اضغط مطولاً لتأكيد الإلغاء" : "Hold to Cancel Appointment"}
                </HoldButton>
              </DialogFooter>
            </DialogContent>
          </Dialog>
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
                options={dates.map((day) => ({ value: day, label: dateLabel(day) }))}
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
