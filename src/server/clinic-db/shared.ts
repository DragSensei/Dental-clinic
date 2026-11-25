import prisma from "@/lib/prisma";
import { HttpError } from "@/lib/authz";

/**
 * Converts a "HH:MM" 24-hour wall-clock string into minutes since midnight.
 */
export const minutes = (time: string) => {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
};

const BENIGN_ALERT_PATTERN =
  /^(?:none|none reported|none currently|no known allerg(?:y|ies)|.*:\s*no (?:known )?allerg(?:y|ies)|n\/a)$/i;

function filterAlertItems(items: readonly string[]): string[] {
  return items
    .map((item) => item.trim())
    .filter((item) => Boolean(item) && !BENIGN_ALERT_PATTERN.test(item));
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
    const conditions = filterAlertItems(row.conditions);
    const allergies = filterAlertItems(row.allergies);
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
    where: { email: { in: emails } },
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
    select: { email: true },
  });
  if (!user) {
    throw new HttpError(404, "not_found");
  }
  return user.email.trim().toLowerCase();
}
