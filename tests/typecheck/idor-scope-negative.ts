import {
  assertDoctorPatientRelation,
  resolveAuthorizedPatientEmail,
  resolveOwnPatientScope,
  resolvePatientEmail,
  type AuthedUser,
} from "@/lib/authz";
import {
  getPatientIntakeAccess,
  getPatientInvoicesPage,
  getTreatmentPlan,
  getVisitCareSummariesPage,
  payPatientInvoice,
} from "@/server/clinic-db/patient-portal";
import { getDoctorPatientChart } from "@/server/clinic-db/doctor";
import { listPatientFiles } from "@/server/clinic-db/patient-files";
import { resolvePatientEmailFromId } from "@/server/clinic-db/shared";

export async function vulnerableRawCalls(user: AuthedUser, request: Request, doctorId: string) {
  const sp = new URL(request.url).searchParams;
  const rawEmail = sp.get("email") ?? "";
  const unsafeResolved = resolvePatientEmail(user, rawEmail);
  const rawIdEmail = await resolvePatientEmailFromId(sp.get("patientId") ?? "");

  // Each of these MUST fail tsc with TS2345 because raw strings cannot satisfy AuthorizedPatientScope:
  await getPatientInvoicesPage(rawEmail);
  await getVisitCareSummariesPage(unsafeResolved);
  await getPatientIntakeAccess(rawEmail);
  await getTreatmentPlan(unsafeResolved);
  await listPatientFiles(rawIdEmail);
  await getDoctorPatientChart(doctorId, rawIdEmail);
  await payPatientInvoice("inv-1", "card", user.email);
}

export async function validAuthorizedCalls(user: AuthedUser, request: Request, doctorId: string) {
  const sp = new URL(request.url).searchParams;
  const rawEmail = sp.get("email") ?? undefined;
  const scope = await resolveAuthorizedPatientEmail(user, rawEmail);
  const docScope = await assertDoctorPatientRelation(doctorId, rawEmail ?? "");
  const ownScope = resolveOwnPatientScope(user);

  await getPatientInvoicesPage(scope);
  await getVisitCareSummariesPage(scope);
  await getPatientIntakeAccess(scope);
  await getTreatmentPlan(scope);
  await listPatientFiles(scope);
  await getDoctorPatientChart(doctorId, docScope);
  await payPatientInvoice("inv-1", "card", ownScope);
}
