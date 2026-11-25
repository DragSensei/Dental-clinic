/**
 * Reads an environment variable, trims whitespace, and filters known placeholder values.
 */
export function envValue(
  name: string,
  placeholders: readonly string[] = []
): string | undefined {
  const trimmed = process.env[name]?.trim();
  if (!trimmed || placeholders.includes(trimmed)) return undefined;
  return trimmed;
}
