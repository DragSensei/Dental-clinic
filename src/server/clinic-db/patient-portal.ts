import prisma from "@/lib/prisma";
import { ClinicError } from "@/lib/clinic-errors";
import { getClinicSettings } from "@/server/clinic-db/catalog";
import {
  INVOICE_WITH_ITEMS_INCLUDE,
  TREATMENT_PLAN_INCLUDE,
  recordInvoicePaymentTx,
} from "@/server/clinic-db/shared";

// 5. Patient Portal: Digital Intake & e-Consent
export async function getPatientIntakeForm(email: string) {
  return await prisma.patientIntakeForm.findUnique({
    where: { patientEmail: email.trim().toLowerCase() },
  });
}

export async function getPatientIntakeAccess(email: string) {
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

export async function markPatientIntakePendingOnFileUpload(email: string) {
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
  email: string,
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
export async function getTreatmentPlan(email: string) {
  return await prisma.treatmentPlan.findUnique({
    where: { patientEmail: email.trim().toLowerCase() },
    include: TREATMENT_PLAN_INCLUDE,
  });
}

export async function approveTreatmentPlan(
  email: string,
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
export async function getVisitCareSummaries(email: string) {
  return await prisma.visitCareSummary.findMany({
    where: { patientEmail: email.trim().toLowerCase() },
    include: { doctor: true, service: true, prescriptions: true },
    take: 100,
    orderBy: { visitDate: "desc" },
  });
}

export async function getPatientInvoices(email: string) {
  return await prisma.patientInvoice.findMany({
    where: { patientEmail: email.trim().toLowerCase() },
    include: INVOICE_WITH_ITEMS_INCLUDE,
    take: 100,
    orderBy: { issuedDate: "desc" },
  });
}

export async function payPatientInvoice(
  invoiceId: string,
  paymentMethod: string,
  ownerEmail?: string
) {
  return await prisma.$transaction((tx) =>
    recordInvoicePaymentTx(tx, { invoiceId, paymentMethod, ownerEmail })
  );
}
