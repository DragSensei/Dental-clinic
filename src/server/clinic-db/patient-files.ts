import {
  assertDoctorPatientRelation,
  HttpError,
  requireDoctorRecord,
  resolveAuthorizedPatientEmail,
  type AuthorizedPatientScope,
  type AuthedUser,
} from "@/lib/authz";
import { emailSchema, parseEmailParam } from "@/lib/clinic-schemas";
import prisma from "@/lib/prisma";
import type { PatientFileCategory } from "@/lib/upload-validation";

export type PatientFileDTO = {
  id: string;
  patientEmail: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  category: PatientFileCategory;
  notes?: string;
  uploadedById?: string;
  uploadedByRole: string;
  createdAt: string;
};

function normalizeCategory(raw: string): PatientFileCategory {
  if (
    raw === "medical_history" ||
    raw === "xray_scan" ||
    raw === "lab_report" ||
    raw === "other"
  ) {
    return raw;
  }
  return "other";
}

export function toPatientFileDTO(row: {
  id: string;
  patientEmail: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  category: string;
  notes: string | null;
  uploadedById: string | null;
  uploadedByRole: string;
  createdAt: Date;
}): PatientFileDTO {
  return {
    id: row.id,
    patientEmail: row.patientEmail,
    fileName: row.fileName,
    contentType: row.contentType,
    sizeBytes: row.sizeBytes,
    category: normalizeCategory(row.category),
    ...(row.notes ? { notes: row.notes } : {}),
    ...(row.uploadedById ? { uploadedById: row.uploadedById } : {}),
    uploadedByRole: row.uploadedByRole,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listPatientFiles(patientEmail: AuthorizedPatientScope): Promise<PatientFileDTO[]> {
  const normalized = patientEmail.trim().toLowerCase();
  if (!normalized) return [];
  const rows = await prisma.patientFile.findMany({
    where: { patientEmail: normalized },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return rows.map(toPatientFileDTO);
}

export async function getPatientFileById(id: string) {
  return prisma.patientFile.findUnique({ where: { id } });
}

export async function createPatientFileRecord(input: {
  patientEmail: AuthorizedPatientScope;
  storageKey: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  category: PatientFileCategory;
  notes?: string;
  uploadedById?: string;
  uploadedByRole: string;
}): Promise<PatientFileDTO> {
  const created = await prisma.patientFile.create({
    data: {
      patientEmail: input.patientEmail.trim().toLowerCase(),
      storageKey: input.storageKey,
      fileName: input.fileName,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
      category: input.category,
      notes: input.notes?.trim() || null,
      uploadedById: input.uploadedById ?? null,
      uploadedByRole: input.uploadedByRole,
    },
  });
  return toPatientFileDTO(created);
}

export async function deletePatientFileRecord(
  id: string,
  _scope?: AuthorizedPatientScope
): Promise<void> {
  await prisma.patientFile.delete({ where: { id } });
}

/**
 * Resolves and authorizes the target patient email for listing or uploading files.
 */
export async function authorizePatientFileTarget(
  user: AuthedUser,
  rawEmail: string | null | undefined,
  options?: { encoded?: boolean }
): Promise<AuthorizedPatientScope> {
  if (user.role === "patient") {
    const trimmed = rawEmail?.trim();
    const requested = trimmed
      ? options?.encoded
        ? parseEmailParam(trimmed)
        : emailSchema.parse(trimmed)
      : undefined;
    return await resolveAuthorizedPatientEmail(user, requested);
  }

  const trimmed = rawEmail?.trim() ?? "";
  if (!trimmed) {
    throw new HttpError(400, "email_required");
  }
  const targetEmail = options?.encoded
    ? parseEmailParam(trimmed)
    : emailSchema.parse(trimmed);

  return await resolveAuthorizedPatientEmail(user, targetEmail);
}

/**
 * Verifies the active session user can read or delete a specific PatientFile row.
 */
export async function authorizePatientFileRecord(
  user: AuthedUser,
  record: {
    patientEmail: string;
    uploadedById: string | null;
    uploadedByRole: string;
  },
  mode: "read" | "delete"
): Promise<AuthorizedPatientScope> {
  if (user.role === "admin" || user.role === "receptionist") {
    return await resolveAuthorizedPatientEmail(user, record.patientEmail);
  }

  if (user.role === "patient") {
    const scope = await resolveAuthorizedPatientEmail(user, record.patientEmail);
    if (mode === "delete" && record.uploadedByRole !== "patient") {
      throw new HttpError(403, "forbidden");
    }
    return scope;
  }

  if (user.role === "doctor") {
    const doctor = await requireDoctorRecord(user);
    const scope = await assertDoctorPatientRelation(doctor.id, record.patientEmail);
    if (mode === "delete" && record.uploadedById !== user.id) {
      throw new HttpError(403, "forbidden");
    }
    return scope;
  }

  throw new HttpError(403, "forbidden");
}
