import prisma from "@/lib/prisma";
import type { AuthorizedPatientScope } from "@/lib/authz";
import type { HistoryPageOptions } from "@/data/clinic-contracts";
import { ClinicError } from "@/lib/clinic-errors";
import { getClinicSettings } from "@/server/clinic-db/catalog";
import { historyPage, historyPageLimit } from "@/server/clinic-db/history-page";
import {
  INVOICE_WITH_ITEMS_INCLUDE,
  TREATMENT_PLAN_INCLUDE,
  recordInvoicePaymentTx,
} from "@/server/clinic-db/shared";

// 5. Patient Portal: Digital Intake & e-Consent
export async function getPatientIntakeForm(email: AuthorizedPatientScope) {
  return await prisma.patientIntakeForm.findUnique({
    where: { patientEmail: email.trim().toLowerCase() },
  });
}

export async function getPatientIntakeAccess(email: AuthorizedPatientScope) {
  const patientEmail = email.trim().toLowerCase();
  const [intakeForm, userRow, settings] = await Promise.all([
    prisma.patientIntakeForm.findUnique({ where: { patientEmail } }),
    prisma.user.findUnique({
      where: { email: patientEmail },
      select: { allowMedicalHistoryEdit: true },
    }),
    getClinicSettings(),
  ]);
  const allowMedicalHistoryEdit = Boolean(userRow?.allowMedicalHistoryEdit);
  const canEdit = !intakeForm || allowMedicalHistoryEdit;
  return {
    intakeForm,
    allowMedicalHistoryEdit,
    canEdit,
    insuranceSectionEnabled: settings.insuranceSectionEnabled,
  };
}

export async function markPatientIntakePendingOnFileUpload(email: AuthorizedPatientScope) {
  const patientEmail = email.trim().toLowerCase();
  if (!patientEmail) return;
  await prisma.patientIntakeForm.updateMany({
    where: { patientEmail, receptionConfirmed: true },
    data: {
      receptionConfirmed: false,
      receptionConfirmedAt: null,
      receptionConfirmedByName: null,
    },
  });
}

export async function upsertPatientIntakeForm(
  email: AuthorizedPatientScope,
  input: {
    phone: string;
    emergencyContact: string;
    noChangesVerified?: boolean;
    insuranceEnabled?: boolean;
    insuranceProvider?: string;
    insuranceMemberId?: string;
    conditions: string[];
    allergies: string[];
    medications?: string;
    consentSigned?: boolean;
    signatureDataUrl?: string;
    signedByName?: string;
  },
  actor?: { role: "patient" | "receptionist" | "admin"; name?: string }
) {
  const patientEmail = email.trim().toLowerCase();
  return await prisma.$transaction(async (tx) => {
    const [existing, patientUser] = await Promise.all([
      tx.patientIntakeForm.findUnique({ where: { patientEmail } }),
      tx.user.findUnique({
        where: { email: patientEmail },
        select: { id: true, phone: true, allowMedicalHistoryEdit: true },
      }),
    ]);

    const isPatientActor = !actor || actor.role === "patient";
    if (isPatientActor && existing && !patientUser?.allowMedicalHistoryEdit) {
      throw new ClinicError("medical_history_locked");
    }

    const resolvedPhone =
      input.phone.trim() || existing?.phone || patientUser?.phone || "";
    const resolvedEmergency =
      input.emergencyContact.trim() || existing?.emergencyContact || "";

    const baseData = {
      phone: resolvedPhone,
      emergencyContact: resolvedEmergency,
      noChangesVerified: input.noChangesVerified ?? false,
      insuranceEnabled: input.insuranceEnabled ?? false,
      insuranceProvider: input.insuranceProvider,
      insuranceMemberId: input.insuranceMemberId,
      conditions: input.conditions,
      allergies: input.allergies,
      medications: input.medications,
      consentSigned: input.consentSigned ?? false,
      signatureDataUrl: input.signatureDataUrl,
      signedByName: input.signedByName,
      signedAt: input.consentSigned ? new Date() : undefined,
      receptionConfirmed: false,
      receptionConfirmedAt: null,
      receptionConfirmedByName: null,
      lastUpdatedByRole: actor?.role ?? "patient",
      lastUpdatedByName: actor?.name?.trim() || null,
    };

    return await tx.patientIntakeForm.upsert({
      where: { patientEmail },
      update: baseData,
      create: {
        patientEmail,
        ...baseData,
      },
    });
  });
}

// 6. Patient Portal: FDI 32-Tooth Treatment Plans
export async function getTreatmentPlan(email: AuthorizedPatientScope) {
  return await prisma.treatmentPlan.findUnique({
    where: { patientEmail: email.trim().toLowerCase() },
    include: TREATMENT_PLAN_INCLUDE,
  });
}

export async function approveTreatmentPlan(
  email: AuthorizedPatientScope,
  signatureDataUrl: string,
  signedByName: string
) {
  const patientEmail = email.trim().toLowerCase();
  return await prisma.$transaction(async (tx) => {
    const existing = await tx.treatmentPlan.findUnique({ where: { patientEmail } });
    if (!existing) {
      throw new ClinicError("plan_not_found");
    }
    if (existing.status === "approved") {
      throw new ClinicError("already_approved");
    }

    const updated = await tx.treatmentPlan.updateMany({
      where: { patientEmail, status: { not: "approved" } },
      data: {
        status: "approved",
        signatureDataUrl,
        signedByName,
        approvedAt: new Date(),
      },
    });
    if (updated.count === 0) {
      throw new ClinicError("already_approved");
    }

    return (await tx.treatmentPlan.findUnique({
      where: { patientEmail },
      include: TREATMENT_PLAN_INCLUDE,
    }))!;
  });
}

// 7. Patient Portal: Care Summaries & Invoices
export async function getVisitCareSummariesPage(
  email: AuthorizedPatientScope,
  options: HistoryPageOptions = {}
) {
  const patientEmail = email.trim().toLowerCase();
  const limit = historyPageLimit(options.limit);
  const anchor = options.cursor
    ? await prisma.visitCareSummary.findFirst({
      where: { id: options.cursor, patientEmail },
      select: { id: true, visitDate: true },
    })
    : null;
  const rows = await prisma.visitCareSummary.findMany({
    where: {
      patientEmail,
      OR: anchor ? [
        { visitDate: { lt: anchor.visitDate } },
        { visitDate: anchor.visitDate, id: { lt: anchor.id } },
      ] : undefined,
    },
    include: { doctor: true, service: true, prescriptions: true },
    take: limit + 1,
    orderBy: [{ visitDate: "desc" }, { id: "desc" }],
  });
  return historyPage(rows, limit);
}

export async function getPatientInvoicesPage(
  email: AuthorizedPatientScope,
  options: HistoryPageOptions = {}
) {
  const patientEmail = email.trim().toLowerCase();
  const limit = historyPageLimit(options.limit);
  const anchor = options.cursor
    ? await prisma.patientInvoice.findFirst({
      where: { id: options.cursor, patientEmail },
      select: { id: true, issuedDate: true },
    })
    : null;
  const rows = await prisma.patientInvoice.findMany({
    where: {
      patientEmail,
      OR: anchor ? [
        { issuedDate: { lt: anchor.issuedDate } },
        { issuedDate: anchor.issuedDate, id: { lt: anchor.id } },
      ] : undefined,
    },
    include: INVOICE_WITH_ITEMS_INCLUDE,
    take: limit + 1,
    orderBy: [{ issuedDate: "desc" }, { id: "desc" }],
  });
  return historyPage(rows, limit);
}

/** Bounded recent care summaries for callers that only need the first page. */
export async function getVisitCareSummaries(email: AuthorizedPatientScope) {
  return (await getVisitCareSummariesPage(email)).items;
}

/** Bounded recent invoices for callers that only need the first page. */
export async function getPatientInvoices(email: AuthorizedPatientScope) {
  return (await getPatientInvoicesPage(email)).items;
}

export async function payPatientInvoice(
  invoiceId: string,
  paymentMethod: string,
  ownerEmail?: AuthorizedPatientScope
) {
  return await prisma.$transaction((tx) =>
    recordInvoicePaymentTx(tx, { invoiceId, paymentMethod, ownerEmail })
  );
}
