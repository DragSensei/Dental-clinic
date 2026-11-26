export const UPLOAD_FOLDERS = ["doctors", "services", "avatars"] as const;
export type UploadFolder = (typeof UPLOAD_FOLDERS)[number];

export const PATIENT_FILE_CATEGORIES = [
  "medical_history",
  "xray_scan",
  "lab_report",
  "other",
] as const;
export type PatientFileCategory = (typeof PATIENT_FILE_CATEGORIES)[number];

export const MAX_RAW_IMAGE_BYTES = 15 * 1024 * 1024;
export const MAX_COMPRESSED_UPLOAD_BYTES = 2 * 1024 * 1024;
export const MAX_PATIENT_FILE_BYTES = 10 * 1024 * 1024;

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/webp",
  "image/jpeg",
  "image/png",
] as const;

export const ALLOWED_PATIENT_FILE_MIME_TYPES = [
  "application/pdf",
  "image/webp",
  "image/jpeg",
  "image/png",
] as const;

export type DetectedImageType = {
  mime: (typeof ALLOWED_IMAGE_MIME_TYPES)[number];
  ext: "webp" | "jpg" | "png";
};

export type DetectedPatientFileType = {
  mime: (typeof ALLOWED_PATIENT_FILE_MIME_TYPES)[number];
  ext: "pdf" | "webp" | "jpg" | "png";
};

const UPLOAD_KEY_PATTERN =
  /^(doctors|services|avatars)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg|png)$/;

const PATIENT_FILE_KEY_PATTERN =
  /^patient-files\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|webp|jpg|png)$/;

/**
 * Inspects leading file magic bytes so uploads cannot spoof image extensions or MIME headers.
 */
export function detectImageType(bytes: Uint8Array): DetectedImageType | null {
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mime: "image/webp", ext: "webp" };
  }

  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }

  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }

  return null;
}

export function detectPatientFileType(bytes: Uint8Array): DetectedPatientFileType | null {
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return { mime: "application/pdf", ext: "pdf" };
  }
  return detectImageType(bytes);
}

export function isValidUploadFolder(value: unknown): value is UploadFolder {
  return typeof value === "string" && (UPLOAD_FOLDERS as readonly string[]).includes(value);
}

export function isValidUploadKey(key: string): boolean {
  return UPLOAD_KEY_PATTERN.test(key);
}

export function isValidPatientFileKey(key: string): boolean {
  return PATIENT_FILE_KEY_PATTERN.test(key);
}

export function sanitizeFileName(raw: string): string {
  const normalized = raw
    .replace(/[/\\]+/g, "_")
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "")
    .trim();
  if (!normalized) return "document";
  return normalized.slice(0, 120);
}

export function mimeFromUploadKey(key: string): DetectedImageType["mime"] | null {
  if (!isValidUploadKey(key)) return null;
  if (key.endsWith(".webp")) return "image/webp";
  if (key.endsWith(".jpg")) return "image/jpeg";
  if (key.endsWith(".png")) return "image/png";
  return null;
}

const LOCAL_UPLOAD_PROXY_PREFIX = "/api/uploads/image/";

export function extractR2KeyFromUrl(
  url: string,
  publicBaseUrl?: string | null
): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;

  const stripQueryAndHash = (value: string) => value.split(/[?#]/, 1)[0] ?? "";

  if (trimmed.startsWith(LOCAL_UPLOAD_PROXY_PREFIX)) {
    const candidate = stripQueryAndHash(trimmed.slice(LOCAL_UPLOAD_PROXY_PREFIX.length));
    return isValidUploadKey(candidate) ? candidate : null;
  }

  if (publicBaseUrl) {
    const normalizedBase = publicBaseUrl.trim().replace(/\/+$/, "");
    if (normalizedBase && trimmed.startsWith(`${normalizedBase}/`)) {
      const candidate = stripQueryAndHash(trimmed.slice(normalizedBase.length + 1));
      return isValidUploadKey(candidate) ? candidate : null;
    }
  }

  return null;
}

export function formatBytesLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}
