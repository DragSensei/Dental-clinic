"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Phone,
  PhoneCall,
  RotateCcw,
  UserCheck,
  UserX,
} from "lucide-react";
import {
  getAppointmentStatusBadgeClass,
  type ClinicAlertSummary,
} from "@/components/shared/clinic-big-calendar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HoldButton } from "@/components/ui/hold-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type {
  Appointment,
  AppointmentStatus,
  PatientInvoice,
  TreatmentPlan,
} from "@/data/mock/catalog";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { getAllowedTransitions } from "@/lib/appointment-transitions";
import { ClinicError, type ClinicErrorCode } from "@/lib/clinic-errors";

export type ReceptionistAppointmentsData = {
  appointments: Appointment[];
  alertsByEmail: Record<string, ClinicAlertSummary>;
};

export type ReceptionistPatientVisitSummary = {
  id: string;
  date: string;
  time: string;
  status: AppointmentStatus;
  doctorId: string;
  serviceId: string;
};

export type ReceptionistPatientRecord = {
  id?: string;
  email: string;
  name: string;
  phone: string;
  hasAccount: boolean;
  intakeStatus: ClinicAlertSummary;
  latestVisit: ReceptionistPatientVisitSummary | null;
  nextVisit: ReceptionistPatientVisitSummary | null;
  unpaidBalanceEgp: number;
  unpaidInvoiceCount: number;
};

export type ReceptionistBillingData = {
  invoices: PatientInvoice[];
  patientNamesByEmail: Record<string, string>;
};

export type ReceptionistAppointmentDetailData = {
  appointment: Appointment;
  alert?: ClinicAlertSummary;
  invoices: PatientInvoice[];
};

export type ReceptionistInvoiceDetailData = {
  invoice: PatientInvoice;
  patientName?: string | null;
  patientPhone?: string | null;
  appointment?: Appointment | null;
};

async function receptionistApi<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: ClinicErrorCode };
  if (!res.ok) {
    throw new ClinicError(body.error ?? "request_failed");
  }
  return body;
}

export async function fetchReceptionistAppointments(): Promise<ReceptionistAppointmentsData> {
  const body = await receptionistApi<Partial<ReceptionistAppointmentsData>>(
    "/api/receptionist/appointments"
  );
  return {
    appointments: Array.isArray(body.appointments) ? body.appointments : [],
    alertsByEmail: body.alertsByEmail ?? {},
  };
}

export async function fetchReceptionistAppointmentDetail(
  appointmentId: string
): Promise<ReceptionistAppointmentDetailData> {
  const body = await receptionistApi<Partial<ReceptionistAppointmentDetailData>>(
    `/api/receptionist/appointments/${encodeURIComponent(appointmentId)}`
  );
  if (!body.appointment) {
    throw new ClinicError("appointment_not_found");
  }
  return {
    appointment: body.appointment,
    alert: body.alert,
    invoices: Array.isArray(body.invoices) ? body.invoices : [],
  };
}

export async function transitionReceptionistAppointment(
  appointmentId: string,
  nextStatus: "checked_in" | "confirmed" | "no_show" | "cancelled"
): Promise<Appointment> {
  const body = await receptionistApi<{ appointment?: Appointment }>(
    `/api/receptionist/appointments/${encodeURIComponent(appointmentId)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ nextStatus }),
    }
  );
  if (!body.appointment) {
    throw new ClinicError("request_failed");
  }
  return body.appointment;
}

export async function confirmReceptionistAttendance(
  appointmentId: string
): Promise<Appointment> {
  const body = await receptionistApi<{ appointment?: Appointment }>(
    `/api/appointments/${encodeURIComponent(appointmentId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ action: "confirm_attendance" }),
    }
  );
  if (!body.appointment) {
    throw new ClinicError("request_failed");
  }
  return body.appointment;
}

export async function deskBookAppointment(input: {
  serviceId: string;
  doctorId: string;
  date: string;
  time: string;
  patientName: string;
  email: string;
  phone: string;
  note?: string;
}): Promise<Appointment> {
  const body = await receptionistApi<{ appointment?: Appointment }>(
    "/api/receptionist/appointments",
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
  if (!body.appointment) {
    throw new ClinicError("request_failed");
  }
  return body.appointment;
}

export async function rescheduleDeskAppointment(
  appointmentId: string,
  date: string,
  time: string
): Promise<Appointment> {
  const body = await receptionistApi<{ appointment?: Appointment }>(
    `/api/appointments/${encodeURIComponent(appointmentId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ action: "reschedule", date, time }),
    }
  );
  if (!body.appointment) {
    throw new ClinicError("request_failed");
  }
  return body.appointment;
}

export async function fetchAvailabilityDates(
  serviceId: string,
  doctorId: string
): Promise<string[]> {
  const params = new URLSearchParams({ serviceId, doctorId });
  const body = await receptionistApi<{ dates?: string[] }>(
    `/api/availability?${params.toString()}`
  );
  return Array.isArray(body.dates) ? body.dates : [];
}

export async function fetchAvailabilitySlots(
  serviceId: string,
  doctorId: string,
  date: string
): Promise<string[]> {
  const params = new URLSearchParams({ serviceId, doctorId, date });
  const body = await receptionistApi<{ slots?: string[] }>(
    `/api/availability?${params.toString()}`
  );
  return Array.isArray(body.slots) ? body.slots : [];
}

export async function fetchReceptionistPatients(
  query?: string
): Promise<ReceptionistPatientRecord[]> {
  const q = query?.trim();
  const suffix = q ? `?q=${encodeURIComponent(q)}` : "";
  const body = await receptionistApi<{ patients?: ReceptionistPatientRecord[] }>(
    `/api/receptionist/patients${suffix}`
  );
  return Array.isArray(body.patients) ? body.patients : [];
}

export async function fetchReceptionistBilling(filter?: {
  email?: string;
  status?: "balance_due" | "paid" | "void";
}): Promise<ReceptionistBillingData> {
  const params = new URLSearchParams();
  if (filter?.email?.trim()) params.set("email", filter.email.trim().toLowerCase());
  if (filter?.status) params.set("status", filter.status);
  const qs = params.toString();
  const body = await receptionistApi<Partial<ReceptionistBillingData>>(
    `/api/receptionist/billing${qs ? `?${qs}` : ""}`
  );
  return {
    invoices: Array.isArray(body.invoices) ? body.invoices : [],
    patientNamesByEmail: body.patientNamesByEmail ?? {},
  };
}

export async function fetchReceptionistInvoiceDetail(
  invoiceId: string
): Promise<ReceptionistInvoiceDetailData> {
  const body = await receptionistApi<Partial<ReceptionistInvoiceDetailData>>(
    `/api/receptionist/billing/${encodeURIComponent(invoiceId)}`
  );
  if (!body.invoice) {
    throw new ClinicError("invoice_not_found");
  }
  return {
    invoice: body.invoice,
    patientName: body.patientName ?? null,
    patientPhone: body.patientPhone ?? null,
    appointment: body.appointment ?? null,
  };
}

export async function fetchPatientTreatmentPlanOptional(
  email: string
): Promise<TreatmentPlan | null> {
  const res = await fetch(
    `/api/patient/treatment-plan?email=${encodeURIComponent(email.trim().toLowerCase())}`,
    { credentials: "include" }
  );
  if (res.status === 404) return null;
  const body = (await res.json().catch(() => ({}))) as {
    treatmentPlan?: TreatmentPlan | null;
    error?: ClinicErrorCode;
  };
  if (!res.ok) {
    throw new ClinicError(body.error ?? "request_failed");
  }
  return body.treatmentPlan ?? null;
}

export async function createReceptionistInvoice(input: {
  patientEmail: string;
  doctorId?: string;
  appointmentId?: string;
  nextInstallmentDate?: string;
  items: Array<{
    treatmentPhaseId?: string;
    procedure: string;
    tooth?: string;
    feeEgp: number;
  }>;
}): Promise<PatientInvoice> {
  const body = await receptionistApi<{ invoice?: PatientInvoice }>(
    "/api/receptionist/billing",
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
  if (!body.invoice) {
    throw new ClinicError("request_failed");
  }
  return body.invoice;
}

export async function patchReceptionistInvoice(
  invoiceId: string,
  payload:
    | { action: "record_payment"; paymentMethod: "cash" | "card" | "other" }
    | { action: "void" }
): Promise<PatientInvoice> {
  const body = await receptionistApi<{ invoice?: PatientInvoice }>(
    `/api/receptionist/billing/${encodeURIComponent(invoiceId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
  if (!body.invoice) {
    throw new ClinicError("request_failed");
  }
  return body.invoice;
}

export function getCairoTodayIso(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function ReceptionistStatusBadge({ status }: { status: AppointmentStatus }) {
  const { t } = useI18n();
  return (
    <Badge variant="outline" className={getAppointmentStatusBadgeClass(status)}>
      {t.status[status] ?? status}
    </Badge>
  );
}

export function ReceptionistConfirmationBadge({
  attendanceConfirmed,
}: {
  attendanceConfirmed?: boolean;
}) {
  const { t } = useI18n();
  const copy = t.receptionist;
  if (attendanceConfirmed) {
    return (
      <Badge variant="success" className="text-xs">
        <CheckCircle2 aria-hidden="true" className="size-3.5" />
        {copy.patientConfirmedBadge}
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="border-amber-500/40 bg-amber-500/10 text-xs text-amber-900 dark:text-amber-200"
    >
      <PhoneCall aria-hidden="true" className="size-3.5" />
      {copy.unconfirmedBadge}
    </Badge>
  );
}

export function ReceptionistPhoneLink({
  phone,
  className = "",
}: {
  phone?: string;
  className?: string;
}) {
  const { t } = useI18n();
  if (!phone) return null;
  const telHref = `tel:${phone.replace(/[^\d+]/g, "")}`;
  return (
    <a
      href={telHref}
      aria-label={interpolate(t.receptionist.callPatientLabel, { phone })}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-brand-link underline-offset-4 hover:bg-muted/60 hover:underline focus-visible:outline-2 focus-visible:outline-ring tabular-nums ${className}`}
    >
      <Phone aria-hidden="true" className="size-3.5 shrink-0" />
      <span>{phone}</span>
    </a>
  );
}

export function ReceptionistMedicalAlertSummary({
  alert,
  compact = false,
}: {
  alert?: ClinicAlertSummary;
  compact?: boolean;
}) {
  const { t } = useI18n();
  const copy = t.receptionist;

  if (!alert || !alert.hasIntake) {
    return (
      <Badge variant="outline" className="text-xs text-muted-foreground">
        {copy.intakeMissingBadge}
      </Badge>
    );
  }

  if (!alert.hasMedicalAlert) {
    if (alert.consentSigned) {
      return null;
    }
    return (
      <Badge variant="outline" className="text-xs">
        {copy.intakeMissingBadge}
      </Badge>
    );
  }

  const allergies = alert.allergies ?? [];
  const conditions = alert.conditions ?? [];
  const medications = alert.medications?.trim() ?? "";

  if (compact) {
    return (
      <Badge variant="destructive" className="text-xs">
        <AlertTriangle aria-hidden="true" className="size-3.5" />
        {copy.medicalAlertBadge}
      </Badge>
    );
  }

  return (
    <div
      role="note"
      aria-label={copy.medicalAlertBadge}
      className="rounded-xl border border-destructive/35 bg-destructive/10 p-3 text-xs text-destructive"
    >
      <div className="flex items-center gap-1.5 font-semibold">
        <AlertTriangle aria-hidden="true" className="size-4 shrink-0" />
        <span>{copy.medicalAlertBadge}</span>
      </div>
      <dl className="mt-1.5 space-y-1 text-foreground">
        {allergies.length > 0 && (
          <div className="flex flex-wrap gap-1">
            <dt className="font-medium text-destructive">{copy.allergiesLabel}:</dt>
            <dd>{allergies.join(", ")}</dd>
          </div>
        )}
        {conditions.length > 0 && (
          <div className="flex flex-wrap gap-1">
            <dt className="font-medium text-destructive">{copy.conditionsLabel}:</dt>
            <dd>{conditions.join(", ")}</dd>
          </div>
        )}
        {medications && (
          <div className="flex flex-wrap gap-1">
            <dt className="font-medium text-destructive">{copy.medicationsLabel}:</dt>
            <dd>{medications}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

export function ReceptionistVisitActions({
  appointment,
  updating,
  onTransition,
  onConfirmAttendance,
}: {
  appointment: Appointment;
  updating: boolean;
  onTransition: (nextStatus: "checked_in" | "confirmed" | "no_show" | "cancelled") => Promise<void> | void;
  onConfirmAttendance?: () => Promise<void> | void;
}) {
  const { formatDate, formatTime, t } = useI18n();
  const copy = t.receptionist;
  const allowed = getAllowedTransitions("receptionist", appointment.status);
  const [cancelOpen, setCancelOpen] = useState(false);

  if (allowed.length === 0) return null;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {appointment.status === "confirmed" && !appointment.attendanceConfirmed && onConfirmAttendance && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={updating}
            onClick={() => void onConfirmAttendance()}
            className="min-h-11 rounded-xl px-3.5 text-xs font-semibold"
          >
            <CheckCircle2 aria-hidden="true" className="me-1.5 size-4 text-primary" />
            {updating ? copy.updatingStatus : t.patient.banners.confirmAttendance}
          </Button>
        )}
        {allowed.map((nextStatus) => {
          if (nextStatus === "checked_in") {
            return (
              <Button
                key={nextStatus}
                type="button"
                variant="accent"
                size="sm"
                disabled={updating}
                onClick={() => void onTransition("checked_in")}
                className="min-h-11 rounded-xl px-3.5 text-xs font-semibold"
              >
                <UserCheck aria-hidden="true" className="me-1.5 size-4" />
                {updating ? copy.updatingStatus : copy.checkIn}
              </Button>
            );
          }
          if (nextStatus === "confirmed") {
            return (
              <Button
                key={nextStatus}
                type="button"
                variant="outline"
                size="sm"
                disabled={updating}
                onClick={() => void onTransition("confirmed")}
                className="min-h-11 rounded-xl px-3.5 text-xs font-medium"
              >
                <RotateCcw aria-hidden="true" className="me-1.5 size-4" />
                {updating ? copy.updatingStatus : copy.undoCheckIn}
              </Button>
            );
          }
          if (nextStatus === "no_show") {
            return (
              <Button
                key={nextStatus}
                type="button"
                variant="outline"
                size="sm"
                disabled={updating}
                onClick={() => void onTransition("no_show")}
                className="min-h-11 rounded-xl px-3.5 text-xs font-medium text-destructive hover:bg-destructive/10"
              >
                <UserX aria-hidden="true" className="me-1.5 size-4" />
                {updating ? copy.updatingStatus : copy.markNoShow}
              </Button>
            );
          }
          if (nextStatus === "cancelled") {
            return (
              <Button
                key={nextStatus}
                type="button"
                variant="outline"
                size="sm"
                disabled={updating}
                onClick={() => setCancelOpen(true)}
                className="min-h-11 rounded-xl px-3.5 text-xs font-medium text-destructive hover:bg-destructive/10"
              >
                <Ban aria-hidden="true" className="me-1.5 size-4" />
                {copy.cancelVisit}
              </Button>
            );
          }
          return null;
        })}
      </div>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-semibold text-destructive">
              <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
              {copy.cancelDialogTitle}
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed sm:text-sm">
              {interpolate(copy.cancelDialogDesc, {
                patient: appointment.patientName,
                date: formatDate(appointment.date, {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                }),
                time: formatTime(appointment.time),
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={updating}
              onClick={() => setCancelOpen(false)}
              className="min-h-11 rounded-xl text-xs font-medium"
            >
              {copy.cancelKeepBtn}
            </Button>
            <HoldButton
              variant="destructive"
              holdDuration={1500}
              disabled={updating}
              holdingLabel={copy.updatingStatus}
              completeLabel={copy.confirmCancelBtn}
              onHoldComplete={async () => {
                await onTransition("cancelled");
                setCancelOpen(false);
              }}
              className="min-h-11 rounded-xl text-xs font-semibold"
            >
              {updating ? copy.updatingStatus : copy.confirmCancelBtn}
            </HoldButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
