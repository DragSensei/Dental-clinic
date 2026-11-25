import prisma from "@/lib/prisma";
import { ClinicError } from "@/lib/clinic-errors";
import { getClinicSettings } from "@/server/clinic-db/catalog";

// 5. Patient Portal: Digital Intake & e-Consent
export async function getPatientIntakeForm(email: string) {
  return await prisma.patientIntakeForm.findUnique({
    where: { patientEmail: email.toLowerCase() },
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
    where: { patientEmail: email.toLowerCase() },
    include: {
      doctor: true,
      teeth: { orderBy: { toothNumber: "asc" } },
      phases: {
        include: { service: true, scheduledAppointment: true },
        orderBy: { order: "asc" },
      },
    },
  });
}

export async function approveTreatmentPlan(email: string, signatureDataUrl: string, signedByName: string) {
  const patientEmail = email.toLowerCase();
  const existing = await prisma.treatmentPlan.findUnique({ where: { patientEmail } });
  if (!existing) {
    throw new ClinicError("plan_not_found");
  }
  if (existing.status === "approved") {
    throw new ClinicError("already_approved");
  }

  return await prisma.treatmentPlan.update({
    where: { patientEmail },
    data: {
      status: "approved",
      signatureDataUrl,
      signedByName,
      approvedAt: new Date(),
    },
    include: {
      doctor: true,
      teeth: true,
      phases: { include: { service: true } },
    },
  });
}

// 7. Patient Portal: Care Summaries & Invoices
export async function getVisitCareSummaries(email: string) {
  return await prisma.visitCareSummary.findMany({
    where: { patientEmail: email.toLowerCase() },
    include: { doctor: true, service: true, prescriptions: true },
    take: 100,
    orderBy: { visitDate: "desc" },
  });
}

export async function getPatientInvoices(email: string) {
  return await prisma.patientInvoice.findMany({
    where: { patientEmail: email.toLowerCase() },
    include: { doctor: true, items: true },
    take: 100,
    orderBy: { issuedDate: "desc" },
  });
}

export async function payPatientInvoice(invoiceId: string, paymentMethod: string, ownerEmail?: string) {
  const receiptNumber = `REC-${Date.now().toString().slice(-6)}`;
  return await prisma.$transaction(async (tx) => {
    const existing = await tx.patientInvoice.findUnique({ where: { id: invoiceId } });
    if (!existing) {
      throw new ClinicError("invoice_not_found");
    }
    if (ownerEmail && existing.patientEmail.toLowerCase() !== ownerEmail.toLowerCase()) {
      throw new ClinicError("invoice_not_found");
    }
    if (existing.status === "paid") {
      throw new ClinicError("already_paid");
    }
    if (existing.status !== "balance_due") {
      throw new ClinicError("invalid_transition");
    }

    const r = await tx.patientInvoice.updateMany({
      where: {
        id: invoiceId,
        status: "balance_due",
        ...(ownerEmail ? { patientEmail: ownerEmail.toLowerCase() } : {}),
      },
      data: {
        paidAmountEgp: existing.totalFeeEgp,
        balanceEgp: 0,
        status: "paid",
        paymentMethod,
        receiptNumber,
        paidAt: new Date(),
      },
    });

    if (r.count === 0) {
      const latest = await tx.patientInvoice.findUnique({ where: { id: invoiceId } });
      if (latest?.status === "paid") {
        throw new ClinicError("already_paid");
      }
      throw new ClinicError("invalid_transition");
    }

    return await tx.patientInvoice.findUnique({
      where: { id: invoiceId },
      include: { doctor: true, items: true },
    });
  });
}
