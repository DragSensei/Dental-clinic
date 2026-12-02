import type {
  Appointment,
  Doctor,
  PatientInvoice,
  VisitCareSummary,
} from "@/data/clinic-contracts";
import { ACTIVE_APPOINTMENT_STATUSES } from "@/lib/appointment-transitions";
import { isAppointmentExpired } from "@/lib/clinic-time";

export const DEFAULT_PATIENT_EMAIL = "mariam.a@example.com";

export function resolvePatientEmail(signedInEmail?: string | null): {
  email: string;
  normalizedEmail: string;
} {
  const email = signedInEmail || DEFAULT_PATIENT_EMAIL;
  return { email, normalizedEmail: email.trim().toLowerCase() };
}

export function getDoctorInitials(name: string): string {
  const cleaned = name.replace(/^(?:Dr\.?|د\.?)\s+/i, "").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return cleaned.slice(0, 2).toUpperCase() || "DR";
}

export function getPatientUserAppointments(
  appointments: readonly Appointment[],
  email: string
): Appointment[] {
  const needle = email.trim().toLowerCase();
  return appointments
    .filter((a) => a.email.toLowerCase() === needle && a.status !== "cancelled")
    .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
}

export function getUpcomingPatientAppointments(
  userAppointments: readonly Appointment[],
  nowMs = Date.now()
): Appointment[] {
  const active: readonly string[] = ACTIVE_APPOINTMENT_STATUSES;
  return userAppointments.filter(
    (a) => active.includes(a.status) && !isAppointmentExpired(a, nowMs)
  );
}

export function getMissedPatientAppointments(
  userAppointments: readonly Appointment[],
  nowMs = Date.now()
): Appointment[] {
  return userAppointments.filter(
    (a) => a.status === "no_show" || isAppointmentExpired(a, nowMs)
  );
}

export function evaluateCancellationPolicy(
  target: Appointment | null,
  simulateUnder24h: boolean,
  canCancelFn: (apt: Appointment) => { allowed: boolean; hoursRemaining: number }
): { allowed: boolean; hoursRemaining: number } {
  if (!target) return { allowed: true, hoursRemaining: 99 };
  if (simulateUnder24h) {
    // Simulate <24h window (e.g. 6 hours before)
    return { allowed: false, hoursRemaining: 6.5 };
  }
  return canCancelFn(target);
}

export function resolvePatientBookingDoctorId({
  anyAvailableDoctor,
  selectedDoctorId,
  availableSlotsForDate,
  selectedTime,
  doctors,
}: {
  anyAvailableDoctor: boolean;
  selectedDoctorId: string;
  availableSlotsForDate: readonly { time: string; doctorId: string }[];
  selectedTime: string;
  doctors: readonly Pick<Doctor, "id">[];
}): string {
  if (!anyAvailableDoctor) return selectedDoctorId;
  const matchedSlot = availableSlotsForDate.find((s) => s.time === selectedTime);
  return matchedSlot ? matchedSlot.doctorId : doctors[0]?.id || "doctor-1";
}

export function getPatientVisitSummaries(
  summaries: readonly VisitCareSummary[],
  email: string
): VisitCareSummary[] {
  const needle = email.trim().toLowerCase();
  return [...summaries]
    .filter((s) => s.patientEmail.toLowerCase() === needle)
    .sort((a, b) => b.visitDate.localeCompare(a.visitDate));
}

export function isIsoDateString(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function isHhmmTimeString(value: string): boolean {
  return /^\d{2}:\d{2}$/.test(value);
}

export function formatVisitSummaryShortId(visitId: string): string {
  return visitId.slice(-6).toUpperCase();
}

export function formatInvoiceShortId(invoiceId: string): string {
  return invoiceId.replace("inv-", "").toUpperCase();
}

export function findDefaultPayableInvoice(
  invoices: readonly PatientInvoice[]
): PatientInvoice | undefined {
  return invoices.find((inv) => inv.status === "balance_due") || invoices[0];
}

export function computePatientBillingKpis(invoices: readonly PatientInvoice[]): {
  totalBilled: number;
  paidToDate: number;
  remainingBalance: number;
  nextInstallment: string | undefined;
} {
  const totalBilled = invoices.reduce((sum, inv) => sum + inv.totalFeeEgp, 0);
  const paidToDate = invoices.reduce((sum, inv) => sum + inv.paidAmountEgp, 0);
  const remainingBalance = invoices.reduce((sum, inv) => sum + inv.balanceEgp, 0);
  const nextInstallment = invoices.find((inv) => inv.nextInstallmentDate)?.nextInstallmentDate;

  return {
    totalBilled,
    paidToDate,
    remainingBalance,
    nextInstallment,
  };
}
