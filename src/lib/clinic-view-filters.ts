import type { Account, Appointment, PatientInvoice } from "@/data/clinic-contracts";
import type { DataTableSort } from "@/components/shared/data-table";
import { ACTIVE_APPOINTMENT_STATUSES } from "./appointment-transitions";
import { isAppointmentExpired } from "./clinic-time";

export function filterActiveBillingInvoices(
  invoices: readonly PatientInvoice[],
  emailFilter: string
): PatientInvoice[] {
  const emailNeedle = emailFilter.trim().toLowerCase();
  return invoices.filter((inv) => {
    if (inv.status !== "balance_due") return false;
    if (emailNeedle && !inv.patientEmail.toLowerCase().includes(emailNeedle)) return false;
    return true;
  });
}

export function filterClosedHistoryInvoices(
  invoices: readonly PatientInvoice[]
): PatientInvoice[] {
  return invoices.filter((inv) => inv.status !== "balance_due");
}

export function filterAndSortAccounts(
  allAccounts: readonly Account[],
  {
    query,
    roleFilter,
    statusFilter,
    sort,
  }: {
    query: string;
    roleFilter: string;
    statusFilter: string;
    sort: DataTableSort | null;
  }
): Account[] {
  const q = query.trim().toLowerCase();
  const list = allAccounts.filter((account) => {
    if (roleFilter !== "all" && account.role !== roleFilter) return false;
    if (statusFilter !== "all" && account.status !== statusFilter) return false;
    if (!q) return true;
    const haystack = `${account.name} ${account.email} ${account.phone} ${account.specialty ?? ""} ${account.role}`.toLowerCase();
    return haystack.includes(q);
  });

  if (!sort) return list;
  return [...list].sort((a, b) => {
    let cmp = 0;
    if (sort.key === "name") cmp = a.name.localeCompare(b.name);
    else if (sort.key === "role") cmp = a.role.localeCompare(b.role);
    else if (sort.key === "status") cmp = a.status.localeCompare(b.status);
    return sort.direction === "desc" ? -cmp : cmp;
  });
}

export function filterAndSortAppointments(
  appointments: readonly Appointment[],
  {
    query,
    status,
    sort,
    sortDir,
    serviceFor,
    doctorFor,
  }: {
    query: string;
    status: string;
    sort: string;
    sortDir: "asc" | "desc";
    serviceFor: (id: string) => string;
    doctorFor: (id: string) => string;
  }
): Appointment[] {
  const activeAppointments = appointments.filter((item) => item.status !== "cancelled");
  return activeAppointments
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
    .sort((a, b) => {
      const cmp =
        sort === "patient"
          ? a.patientName.localeCompare(b.patientName)
          : `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);
      return sortDir === "desc" ? -cmp : cmp;
    });
}

export function findNextActivePatientAppointment(
  appointments: readonly Appointment[],
  email: string,
  nowMs = Date.now()
): Appointment | null {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return null;
  const activeStatuses: readonly string[] = ACTIVE_APPOINTMENT_STATUSES;
  return (
    appointments
      .filter(
        (a) =>
          a.email.trim().toLowerCase() === normalizedEmail &&
          activeStatuses.includes(a.status) &&
          !isAppointmentExpired(a, nowMs)
      )
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))[0] ?? null
  );
}

export function findLatestMissedPatientAppointment(
  appointments: readonly Appointment[],
  email: string,
  nowMs = Date.now()
): Appointment | null {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return null;
  return (
    appointments
      .filter(
        (a) =>
          a.email.trim().toLowerCase() === normalizedEmail &&
          (a.status === "no_show" || isAppointmentExpired(a, nowMs))
      )
      .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))[0] ?? null
  );
}
