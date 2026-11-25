import {
  assertDoctorPatientRelation,
  HttpError,
  requireDoctorRecord,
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

export async function listPatientFiles(patientEmail: string): Promise<PatientFileDTO[]> {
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
  patientEmail: string;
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

export async function deletePatientFileRecord(id: string): Promise<void> {
  await prisma.patientFile.delete({ where: { id } });
}

/**
 * Resolves and authorizes the target patient email for listing or uploading files.
 */
export async function authorizePatientFileTarget(
  user: AuthedUser,
  rawEmail: string | null | undefined,
  options?: { encoded?: boolean }
): Promise<string> {
  if (user.role === "patient") {
    const trimmed = rawEmail?.trim();
    if (trimmed) {
      const requested = options?.encoded
        ? parseEmailParam(trimmed)
        : emailSchema.parse(trimmed);
      if (requested !== user.email) {
        throw new HttpError(404, "not_found");
      }
    }
    return user.email;
  }

  const trimmed = rawEmail?.trim() ?? "";
  if (!trimmed) {
    throw new HttpError(400, "email_required");
  }
  const targetEmail = options?.encoded
    ? parseEmailParam(trimmed)
    : emailSchema.parse(trimmed);

  if (user.role === "doctor") {
    const doctor = await requireDoctorRecord(user);
    await assertDoctorPatientRelation(doctor.id, targetEmail);
    return targetEmail;
  }

  if (user.role === "receptionist" || user.role === "admin") {
    return targetEmail;
  }

  throw new HttpError(403, "forbidden");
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
): Promise<void> {
  if (user.role === "admin" || user.role === "receptionist") {
    return;
  }

  if (user.role === "patient") {
    if (record.patientEmail.toLowerCase() !== user.email) {
      throw new HttpError(404, "not_found");
    }
    if (mode === "delete" && record.uploadedByRole !== "patient") {
      throw new HttpError(403, "forbidden");
    }
    return;
  }

  if (user.role === "doctor") {
    const doctor = await requireDoctorRecord(user);
    await assertDoctorPatientRelation(doctor.id, record.patientEmail);
    if (mode === "delete" && record.uploadedById !== user.id) {
      throw new HttpError(403, "forbidden");
    }
    return;
  }

  throw new HttpError(403, "forbidden");
}
