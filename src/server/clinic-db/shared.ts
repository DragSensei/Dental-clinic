import crypto from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import { HttpError } from "@/lib/authz";
import { ClinicError } from "@/lib/clinic-errors";
import { formatCairoIsoDate } from "@/lib/clinic-time";
import { BENIGN_ALERT_PATTERN, filterClinicalAlertItems } from "@/lib/intake-constants";

export const APPOINTMENT_WITH_RELATIONS_INCLUDE = {
  service: true,
  doctor: true,
} as const satisfies Prisma.AppointmentInclude;

export const TREATMENT_PLAN_INCLUDE = {
  doctor: true,
  teeth: { orderBy: { toothNumber: "asc" } },
  phases: {
    include: { service: true, scheduledAppointment: true },
    orderBy: { order: "asc" },
  },
} as const satisfies Prisma.TreatmentPlanInclude;

export const INVOICE_WITH_ITEMS_INCLUDE = {
  doctor: true,
  items: true,
} as const satisfies Prisma.PatientInvoiceInclude;

/**
 * Converts a "HH:MM" 24-hour wall-clock string into minutes since midnight.
 */
export const minutes = (time: string) => {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
};

/** Builds a Prisma date string or range filter from optional date/fromDate/toDate bounds. */
export function buildDateFilter(filter?: {
  date?: string;
  fromDate?: string;
  toDate?: string;
}): string | { gte?: string; lte?: string } | undefined {
  if (filter?.date) {
    return filter.date;
  }
  if (filter?.fromDate || filter?.toDate) {
    return {
      ...(filter.fromDate ? { gte: filter.fromDate } : {}),
      ...(filter.toDate ? { lte: filter.toDate } : {}),
    };
  }
  return undefined;
}

export type PatientAlertSummary = {
  hasIntake: boolean;
  consentSigned: boolean;
  hasMedicalAlert: boolean;
  conditions: string[];
  allergies: string[];
  medications: string;
  receptionConfirmed?: boolean;
  receptionConfirmedAt?: string;
  receptionConfirmedByName?: string;
  updatedAt?: string;
  lastUpdatedByRole?: string;
  lastUpdatedByName?: string;
  receptionistNotes?: string;
};

/**
 * Batch-loads patient intake medical alerts for up to 200 normalized emails.
 */
export async function loadPatientAlertsByEmail(
  rawEmails: readonly string[]
): Promise<Record<string, PatientAlertSummary>> {
  const emails = Array.from(
    new Set(rawEmails.map((e) => e.trim().toLowerCase()).filter(Boolean))
  ).slice(0, 200);

  if (emails.length === 0) return {};

  const intakes = await prisma.patientIntakeForm.findMany({
    where: { patientEmail: { in: emails } },
    select: {
      patientEmail: true,
      conditions: true,
      allergies: true,
      medications: true,
      consentSigned: true,
      receptionConfirmed: true,
      receptionConfirmedAt: true,
      receptionConfirmedByName: true,
      updatedAt: true,
      lastUpdatedByRole: true,
      lastUpdatedByName: true,
      receptionistNotes: true,
    },
    take: 200,
  });

  const byEmail = new Map(intakes.map((row) => [row.patientEmail.toLowerCase(), row]));
  const result: Record<string, PatientAlertSummary> = {};

  for (const email of emails) {
    const row = byEmail.get(email);
    if (!row) {
      result[email] = {
        hasIntake: false,
        consentSigned: false,
        hasMedicalAlert: false,
        conditions: [],
        allergies: [],
        medications: "",
        receptionConfirmed: false,
      };
      continue;
    }
    const conditions = filterClinicalAlertItems(row.conditions);
    const allergies = filterClinicalAlertItems(row.allergies);
    const meds = row.medications?.trim() ?? "";
    const filteredMed = meds && !BENIGN_ALERT_PATTERN.test(meds) ? meds : "";
    result[email] = {
      hasIntake: true,
      consentSigned: Boolean(row.consentSigned),
      hasMedicalAlert: conditions.length > 0 || allergies.length > 0,
      conditions,
      allergies,
      medications: filteredMed,
      receptionConfirmed: Boolean(row.receptionConfirmed),
      ...(row.receptionConfirmedAt
        ? { receptionConfirmedAt: row.receptionConfirmedAt.toISOString() }
        : {}),
      ...(row.receptionConfirmedByName
        ? { receptionConfirmedByName: row.receptionConfirmedByName }
        : {}),
      updatedAt: row.updatedAt.toISOString(),
      ...(row.lastUpdatedByRole ? { lastUpdatedByRole: row.lastUpdatedByRole } : {}),
      ...(row.lastUpdatedByName ? { lastUpdatedByName: row.lastUpdatedByName } : {}),
      ...(row.receptionistNotes ? { receptionistNotes: row.receptionistNotes } : {}),
    };
  }

  return result;
}

/**
 * Batch-resolves opaque patient IDs (user ID or "guest-<appointmentId>") for up to 200 emails.
 */
export async function loadPatientIdsByEmail(
  rawEmails: readonly string[],
  guestFallbackApptIdByEmail?: ReadonlyMap<string, string>
): Promise<Record<string, string>> {
  const emails = Array.from(
    new Set(rawEmails.map((e) => e.trim().toLowerCase()).filter(Boolean))
  ).slice(0, 200);

  if (emails.length === 0) return {};

  const users = await prisma.user.findMany({
    where: { email: { in: emails }, role: "patient" },
    select: { id: true, email: true },
    take: 200,
  });

  const result: Record<string, string> = {};
  for (const u of users) {
    result[u.email.trim().toLowerCase()] = u.id;
  }

  if (guestFallbackApptIdByEmail) {
    for (const email of emails) {
      if (!result[email]) {
        const apptId = guestFallbackApptIdByEmail.get(email);
        if (apptId) {
          result[email] = `guest-${apptId}`;
        }
      }
    }
  }

  return result;
}

/**
 * Resolves an opaque patientId query parameter (User.id or "guest-<appointmentId>")
 * to a normalized patient email address. Never accepts raw email addresses.
 */
export async function resolvePatientEmailFromId(rawPatientId: string): Promise<string> {
  const trimmed = rawPatientId.trim();
  if (!trimmed || trimmed.length > 128 || trimmed.includes("@")) {
    throw new HttpError(400, "invalid_input");
  }

  if (trimmed.startsWith("guest-")) {
    const apptId = trimmed.slice(6);
    if (!apptId) {
      throw new HttpError(400, "invalid_input");
    }
    const appt = await prisma.appointment.findUnique({
      where: { id: apptId },
      select: { email: true },
    });
    if (!appt) {
      throw new HttpError(404, "not_found");
    }
    return appt.email.trim().toLowerCase();
  }

  const user = await prisma.user.findUnique({
    where: { id: trimmed },
    select: { email: true, role: true },
  });
  if (!user || user.role !== "patient") {
    throw new HttpError(404, "not_found");
  }
  return user.email.trim().toLowerCase();
}

/**
 * Batch-enriches appointment rows with patient medical alerts and opaque patient IDs.
 */
export async function enrichAppointmentsWithPatientMeta(
  appointments: ReadonlyArray<{ id: string; email: string }>
): Promise<{
  alertsByEmail: Record<string, PatientAlertSummary>;
  patientIdsByEmail: Record<string, string>;
}> {
  const guestFallbackMap = new Map<string, string>();
  for (const appt of appointments) {
    const emailKey = appt.email.trim().toLowerCase();
    if (emailKey && !guestFallbackMap.has(emailKey)) {
      guestFallbackMap.set(emailKey, appt.id);
    }
  }

  const emails = appointments.map((a) => a.email);
  const [alertsByEmail, patientIdsByEmail] = await Promise.all([
    loadPatientAlertsByEmail(emails),
    loadPatientIdsByEmail(emails, guestFallbackMap),
  ]);

  return { alertsByEmail, patientIdsByEmail };
}

/** Generates a collision-safe receipt identifier in `REC-YYYYMMDD-XXXXXX` format. */
export function generateReceiptNumber(now: Date = new Date()): string {
  const datePart = formatCairoIsoDate(now).replace(/-/g, "");
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `REC-${datePart}-${suffix}`;
}

/**
 * Atomically transitions an invoice from `balance_due` to `paid` inside a Prisma transaction,
 * optionally enforcing patient ownership (404-equivalent `invoice_not_found` on mismatch).
 */
export async function recordInvoicePaymentTx(
  tx: Prisma.TransactionClient,
  {
    invoiceId,
    paymentMethod,
    ownerEmail,
    now = new Date(),
  }: {
    invoiceId: string;
    paymentMethod: string;
    ownerEmail?: string;
    now?: Date;
  }
) {
  const normalizedOwner = ownerEmail?.trim().toLowerCase();
  const existing = await tx.patientInvoice.findUnique({ where: { id: invoiceId } });
  if (!existing) {
    throw new ClinicError("invoice_not_found");
  }
  if (normalizedOwner && existing.patientEmail.toLowerCase() !== normalizedOwner) {
    throw new ClinicError("invoice_not_found");
  }
  if (existing.status === "paid") {
    throw new ClinicError("already_paid");
  }
  if (existing.status !== "balance_due") {
    throw new ClinicError("invalid_transition");
  }

  const receiptNumber = generateReceiptNumber(now);
  const updated = await tx.patientInvoice.updateMany({
    where: {
      id: invoiceId,
      status: "balance_due",
      ...(normalizedOwner ? { patientEmail: normalizedOwner } : {}),
    },
    data: {
      paidAmountEgp: existing.totalFeeEgp,
      balanceEgp: 0,
      status: "paid",
      paymentMethod,
      receiptNumber,
      paidAt: now,
    },
  });

  if (updated.count === 0) {
    const latest = await tx.patientInvoice.findUnique({ where: { id: invoiceId } });
    if (latest?.status === "paid") {
      throw new ClinicError("already_paid");
    }
    throw new ClinicError("invalid_transition");
  }

  return (await tx.patientInvoice.findUnique({
    where: { id: invoiceId },
    include: INVOICE_WITH_ITEMS_INCLUDE,
  }))!;
}

/** Counts DB references across doctors, services, and users for an R2 image URL. */
export async function countR2ImageReferences(imageUrl: string): Promise<number> {
  const [doctorRefs, serviceRefs, userRefs] = await Promise.all([
    prisma.doctor.count({ where: { image: imageUrl } }),
    prisma.service.count({ where: { image: imageUrl } }),
    prisma.user.count({ where: { image: imageUrl } }),
  ]);
  return doctorRefs + serviceRefs + userRefs;
}

/** Creates a Doctor profile, validates & links services, and seeds 7-day working hours in a tx. */
export async function provisionDoctorProfileTx(
  tx: Prisma.TransactionClient,
  userId: string,
  input: {
    name: string;
    specialty?: string;
    bio?: string;
    image?: string | null;
    credentials?: string | null;
    experienceBadge?: string | null;
    experienceSummary?: string | null;
    languages?: string | null;
    comfortFocus?: string | null;
    serviceIds?: string[];
    status?: string;
  }
) {
  const cleanImage = input.image?.trim() || null;
  if (cleanImage) {
    await tx.user.update({
      where: { id: userId },
      data: { image: cleanImage },
    });
  }

  const doctor = await tx.doctor.create({
    data: {
      userId,
      name: input.name,
      specialty: input.specialty || "General Dentistry",
      bio: input.bio || "",
      image: cleanImage,
      credentials: input.credentials?.trim() || null,
      experienceBadge: input.experienceBadge?.trim() || null,
      experienceSummary: input.experienceSummary?.trim() || null,
      languages: input.languages?.trim() || null,
      comfortFocus: input.comfortFocus?.trim() || null,
      status: input.status || "active",
    },
  });

  if (input.serviceIds && input.serviceIds.length > 0) {
    const services = await tx.service.findMany({
      where: { id: { in: input.serviceIds } },
      select: { id: true },
      take: 100,
    });
    if (services.length !== input.serviceIds.length) {
      throw new HttpError(422, "invalid_reference");
    }
    await tx.doctorService.createMany({
      data: input.serviceIds.map((serviceId) => ({
        doctorId: doctor.id,
        serviceId,
      })),
    });
  }

  await tx.doctorWorkingHours.createMany({
    data: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      doctorId: doctor.id,
      dayOfWeek,
      isOff: dayOfWeek === 5,
      startTime: "09:00",
      endTime: "16:45",
    })),
  });

  return doctor;
}

/** Loads a User record with linked doctor profile and service assignments. */
export async function findAccountByUserId(userId: string) {
  return await prisma.user.findUnique({
    where: { id: userId },
    include: { doctorProfile: { include: { services: true } } },
  });
}
