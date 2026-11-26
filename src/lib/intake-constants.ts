export const MEDICAL_CONDITIONS = [
  "Diabetes",
  "High Blood Pressure",
  "Pregnancy",
  "Heart Condition",
  "Asthma",
  "Bleeding Disorder",
] as const;

export const ALLERGIES_LIST = [
  "Penicillin / Antibiotics",
  "Local Anesthetics (Lidocaine)",
  "Latex",
  "Aspirin / NSAIDs",
  "Sulfa Drugs",
] as const;

export const NONE_REPORTED = "None reported";
export const NO_KNOWN_ALLERGIES = "No known allergies";

export const BENIGN_ALERT_PATTERN =
  /^(?:none|none reported|none currently|no known allerg(?:y|ies)|.*:\s*no (?:known )?allerg(?:y|ies)|n\/a)$/i;

/** Filters empty or benign placeholder entries from clinical condition/allergy arrays. */
export function filterClinicalAlertItems(items: readonly string[]): string[] {
  return items
    .map((item) => item.trim())
    .filter((item) => Boolean(item) && !BENIGN_ALERT_PATTERN.test(item));
}
