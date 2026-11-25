export { cn } from "cn";

/**
 * Strips formatting from a phone string, keeping only digits and leading/inline '+'.
 */
export function normalizePhone(value: string): string {
  return value.replace(/[^0-9+]/g, "");
}

/**
 * Formats an invoice ID into a compact uppercase reference (optionally trailing-trimmed).
 */
export function formatInvoiceShortId(invoiceId: string, maxLength?: number): string {
  const stripped = invoiceId.replace(/^inv-/i, "").toUpperCase();
  return maxLength && maxLength > 0 ? stripped.slice(-maxLength) : stripped;
}

/**
 * Extracts 1-2 uppercase initials from a person or doctor display name.
 */
export function getInitials(name: string, fallback = "DR"): string {
  const cleaned = name.replace(/^(?:Dr\.?|د\.?)\s+/i, "").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return cleaned.slice(0, 2).toUpperCase() || fallback;
}
