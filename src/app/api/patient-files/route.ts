import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { HttpError, requireSession } from "@/lib/authz";
import {
  createPatientFileRecord,
  listPatientFiles,
  markPatientIntakePendingOnFileUpload,
} from "@/lib/clinic-db";
import { toErrorResponse } from "@/lib/http";
import { checkRateLimitDb } from "@/lib/rate-limit";
import {
  detectPatientFileType,
  MAX_PATIENT_FILE_BYTES,
  PATIENT_FILE_CATEGORIES,
  sanitizeFileName,
} from "@/lib/upload-validation";
import { authorizePatientFileTarget } from "@/server/clinic-db/patient-files";
import { resolvePatientEmailFromId } from "@/server/clinic-db/shared";
import { deletePatientFile, uploadPatientFile } from "@/server/r2";

const MAX_MULTIPART_OVERHEAD_BYTES = 128 * 1024;

const uploadMetaSchema = z.object({
  category: z.enum(PATIENT_FILE_CATEGORIES).default("medical_history"),
  notes: z
    .string()
    .trim()
    .max(500)
    .optional(),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requireSession(request);
    const searchParams =
      request.nextUrl?.searchParams ?? new URL(request.url).searchParams;
    const rawPatientId = searchParams.get("patientId")?.trim();
    const rawEmail = rawPatientId
      ? await resolvePatientEmailFromId(rawPatientId)
      : searchParams.get("email");
    const targetEmail = await authorizePatientFileTarget(
      user,
      rawEmail,
      { encoded: false }
    );
    const files = await listPatientFiles(targetEmail);
    return NextResponse.json({ files });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireSession(request);
    const rateCheck = await checkRateLimitDb(
      `patient-files:${user.id}`,
      30,
      10 * 60 * 1000
    );
    if (!rateCheck.allowed) {
      throw new HttpError(429, "rate_limited");
    }

    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader !== null) {
      const declared = Number(contentLengthHeader);
      if (
        Number.isFinite(declared) &&
        declared > MAX_PATIENT_FILE_BYTES + MAX_MULTIPART_OVERHEAD_BYTES
      ) {
        throw new HttpError(413, "payload_too_large");
      }
    }

    const formData = await request.formData();
    const fileEntry = formData.get("file");
    const patientIdEntry = formData.get("patientId");
    const emailEntry = formData.get("patientEmail");
    const categoryEntry = formData.get("category");
    const notesEntry = formData.get("notes");

    if (!(fileEntry instanceof File)) {
      throw new HttpError(400, "invalid_input");
    }
    if (fileEntry.size <= 0) {
      throw new HttpError(400, "invalid_input");
    }
    if (fileEntry.size > MAX_PATIENT_FILE_BYTES) {
      throw new HttpError(413, "payload_too_large");
    }

    const resolvedEmail =
      typeof patientIdEntry === "string" && patientIdEntry.trim()
        ? await resolvePatientEmailFromId(patientIdEntry.trim())
        : typeof emailEntry === "string"
        ? emailEntry
        : null;

    const targetEmail = await authorizePatientFileTarget(
      user,
      resolvedEmail,
      { encoded: false }
    );

    const meta = uploadMetaSchema.parse({
      category: typeof categoryEntry === "string" && categoryEntry.trim() ? categoryEntry.trim() : undefined,
      notes: typeof notesEntry === "string" && notesEntry.trim() ? notesEntry.trim() : undefined,
    });

    const bytes = new Uint8Array(await fileEntry.arrayBuffer());
    if (bytes.byteLength <= 0) {
      throw new HttpError(400, "invalid_input");
    }
    if (bytes.byteLength > MAX_PATIENT_FILE_BYTES) {
      throw new HttpError(413, "payload_too_large");
    }

    const detected = detectPatientFileType(bytes);
    if (!detected) {
      throw new HttpError(400, "invalid_file_type");
    }

    const cleanName = sanitizeFileName(fileEntry.name || `document.${detected.ext}`);
    const uploaded = await uploadPatientFile({
      bytes,
      contentType: detected.mime,
      ext: detected.ext,
    });

    try {
      const file = await createPatientFileRecord({
        patientEmail: targetEmail,
        storageKey: uploaded.key,
        fileName: cleanName,
        contentType: detected.mime,
        sizeBytes: bytes.byteLength,
        category: meta.category,
        notes: meta.notes,
        uploadedById: user.id,
        uploadedByRole: user.role,
      });
      if (user.role === "patient" && meta.category === "medical_history") {
        await markPatientIntakePendingOnFileUpload(targetEmail).catch(() => undefined);
      }
      return NextResponse.json({ file }, { status: 201 });
    } catch (dbErr) {
      await deletePatientFile(uploaded.key).catch(() => false);
      throw dbErr;
    }
  } catch (err) {
    return toErrorResponse(err);
  }
}
