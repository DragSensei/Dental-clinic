import type { Account, Appointment, PatientIntakeForm, PatientInvoice, TreatmentPlan, VisitCareSummary } from "@/data/clinic-contracts";
import { apiJson } from "@/lib/client-api";
import { ClinicError } from "@/lib/clinic-errors";

export async function readSessionAppointments(): Promise<Appointment[]> {
  const data = await apiJson<{ appointments?: Appointment[] }>("/api/appointments?scope=all");
  if (!Array.isArray(data.appointments)) throw new ClinicError("request_failed");
  return data.appointments;
}

export async function readAdminAccounts(): Promise<Account[]> {
  const data = await apiJson<{ accounts?: Account[] }>("/api/admin/accounts");
  if (!Array.isArray(data.accounts)) throw new ClinicError("request_failed");
  return data.accounts.map((account) => Object.freeze(account));
}

type PatientWorkflowState = {
  intakeForms: readonly PatientIntakeForm[];
  treatmentPlans: readonly TreatmentPlan[];
  visitSummaries: readonly VisitCareSummary[];
  invoices: readonly PatientInvoice[];
  hydratedPatientEmails: Readonly<Record<string, boolean>>;
};

export async function readPatientWorkflows(cleanEmail: string) {
  const [intakeRes, planRes, careRes, billingRes] = await Promise.allSettled([
    apiJson<{ intakeForm?: PatientIntakeForm | null }>(
      `/api/patient/intake?email=${encodeURIComponent(cleanEmail)}`
    ),
    apiJson<{ treatmentPlan?: TreatmentPlan | null }>(
      `/api/patient/treatment-plan?email=${encodeURIComponent(cleanEmail)}`
    ),
    apiJson<{ careSummaries?: VisitCareSummary[] }>(
      `/api/patient/care?email=${encodeURIComponent(cleanEmail)}`
    ),
    apiJson<{ invoices?: PatientInvoice[] }>(
      `/api/patient/billing?email=${encodeURIComponent(cleanEmail)}`
    ),
  ]);
  return { intakeRes, planRes, careRes, billingRes };
}

export function applyPatientWorkflows(
  snapshot: PatientWorkflowState,
  cleanEmail: string,
  { intakeRes, planRes, careRes, billingRes }: Awaited<ReturnType<typeof readPatientWorkflows>>
) {
  let nextForms = snapshot.intakeForms;
  let nextPlans = snapshot.treatmentPlans;
  let nextSummaries = snapshot.visitSummaries;
  let nextInvoices = snapshot.invoices;

  if (intakeRes.status === "fulfilled") {
    nextForms = nextForms.filter((f) => f.patientEmail.toLowerCase() !== cleanEmail);
    if (intakeRes.value.intakeForm) {
      nextForms = [...nextForms, Object.freeze(intakeRes.value.intakeForm)];
    }
  }

  const planNotFound =
    planRes.status === "rejected" &&
    planRes.reason instanceof ClinicError &&
    planRes.reason.code === "not_found";

  if (planRes.status === "fulfilled") {
    nextPlans = nextPlans.filter((p) => p.patientEmail.toLowerCase() !== cleanEmail);
    if (planRes.value.treatmentPlan) {
      nextPlans = [...nextPlans, Object.freeze(planRes.value.treatmentPlan)];
    }
  } else if (planNotFound) {
    nextPlans = nextPlans.filter((p) => p.patientEmail.toLowerCase() !== cleanEmail);
  }

  if (careRes.status === "fulfilled" && Array.isArray(careRes.value.careSummaries)) {
    nextSummaries = [
      ...nextSummaries.filter((s) => s.patientEmail.toLowerCase() !== cleanEmail),
      ...careRes.value.careSummaries.map((s) => Object.freeze(s)),
    ];
  }

  if (billingRes.status === "fulfilled" && Array.isArray(billingRes.value.invoices)) {
    nextInvoices = [
      ...nextInvoices.filter((i) => i.patientEmail.toLowerCase() !== cleanEmail),
      ...billingRes.value.invoices.map((i) => Object.freeze(i)),
    ];
  }

  // Only mark patient hydrated when all required patient workflow endpoints succeed.
  const allHydrated =
    intakeRes.status === "fulfilled" &&
    (planRes.status === "fulfilled" || planNotFound) &&
    careRes.status === "fulfilled" &&
    billingRes.status === "fulfilled";

  const nextHydrated = allHydrated
    ? Object.freeze({ ...snapshot.hydratedPatientEmails, [cleanEmail]: true })
    : snapshot.hydratedPatientEmails;

  return {
    intakeForms: nextForms,
    treatmentPlans: nextPlans,
    visitSummaries: nextSummaries,
    invoices: nextInvoices,
    hydratedPatientEmails: nextHydrated,
    allHydrated,
  };
}
