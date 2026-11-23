import prisma from "@/lib/prisma";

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
    };
  }

  return result;
}
