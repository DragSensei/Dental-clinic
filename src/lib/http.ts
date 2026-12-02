import { unstable_rethrow } from "next/navigation";
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { ZodError } from "zod";
import { HttpError } from "@/lib/authz";
import { ClinicError, ClinicForbiddenError, type ClinicErrorCode } from "@/lib/clinic-errors";

export const CLINIC_STATUS: Record<ClinicErrorCode, number> = {
  appointment_not_found: 404,
  confirmed_not_found: 404,
  service_not_found: 404,
  doctor_not_found: 404,
  invoice_not_found: 404,
  plan_not_found: 404,
  not_found: 404,
  slot_unavailable: 409,
  duration_overlap: 409,
  time_unavailable: 409,
  conflict: 409,
  cancellation_policy_locked: 409,
  cancellation_window: 409,
  confirmation_window_closed: 409,
  invalid_transition: 409,
  phase_invoiced: 409,
  already_paid: 409,
  already_approved: 409,
  doctor_service_blocked: 409,
  cannot_deactivate_self: 409,
  medical_history_locked: 403,
  forbidden: 403,
  invalid_reference: 422,
  service_clinician_mismatch: 400,
  invalid_contact: 400,
  invalid_service: 400,
  invalid_doctor: 400,
  invalid_input: 400,
  rate_limited: 429,
  request_failed: 500,
};

function isZodError(err: unknown): err is ZodError {
  return (
    err instanceof ZodError ||
    (err instanceof Error &&
      err.name === "ZodError" &&
      "issues" in err &&
      Array.isArray((err as ZodError).issues))
  );
}

export function toErrorResponse(err: unknown): NextResponse {
  unstable_rethrow(err);
  if (err instanceof HttpError) {
    return NextResponse.json({ error: err.code }, { status: err.status });
  }
  if (isZodError(err)) {
    return NextResponse.json(
      {
        error: "invalid_input",
        issues: err.issues.map((i) => ({ path: i.path, message: i.message })),
      },
      { status: 400 }
    );
  }
  if (err instanceof SyntaxError) {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  if (err instanceof ClinicForbiddenError) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  if (err instanceof ClinicError) {
    return NextResponse.json({ error: err.code }, { status: CLINIC_STATUS[err.code] ?? 400 });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") return NextResponse.json({ error: "conflict" }, { status: 409 });
    if (err.code === "P2025") return NextResponse.json({ error: "not_found" }, { status: 404 });
    if (err.code === "P2003") return NextResponse.json({ error: "invalid_reference" }, { status: 422 });
  }
  console.error(err);
  return NextResponse.json({ error: "internal_error" }, { status: 500 });
}

export const DEFAULT_MAX_BODY_BYTES = 100 * 1024;
export const SIGNATURE_MAX_BODY_BYTES = 512 * 1024;

/** Reads and parses a JSON request body while enforcing a strict byte limit. */
export async function readJsonBody(
  request: Request,
  maxBytes: number = DEFAULT_MAX_BODY_BYTES
): Promise<unknown> {
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    const declared = Number(contentLength);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new HttpError(413, "payload_too_large");
    }
  }

  if (!request.body) {
    return JSON.parse("");
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => undefined);
          throw new HttpError(413, "payload_too_large");
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return JSON.parse(new TextDecoder().decode(combined));
}

/** Extracts URLSearchParams consistently from a NextRequest or standard Request. */
export function getSearchParams(request: Request | NextRequest): URLSearchParams {
  if ("nextUrl" in request && request.nextUrl?.searchParams) {
    return request.nextUrl.searchParams;
  }
  return new URL(request.url).searchParams;
}

const DEFAULT_MULTIPART_OVERHEAD_BYTES = 128 * 1024;

/** Parses a multipart upload and enforces strict content-length and actual file byte limits. */
export async function readMultipartFile(
  request: Request,
  options: { maxFileBytes: number; overheadBytes?: number; fieldName?: string }
): Promise<{ file: File; bytes: Uint8Array; formData: FormData }> {
  const overheadBytes = options.overheadBytes ?? DEFAULT_MULTIPART_OVERHEAD_BYTES;
  const fieldName = options.fieldName ?? "file";

  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader !== null) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > options.maxFileBytes + overheadBytes) {
      throw new HttpError(413, "payload_too_large");
    }
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    throw new HttpError(400, "invalid_input");
  }

  const fileEntry = formData.get(fieldName);
  if (!(fileEntry instanceof File)) {
    throw new HttpError(400, "invalid_input");
  }
  if (fileEntry.size <= 0) {
    throw new HttpError(400, "invalid_input");
  }
  if (fileEntry.size > options.maxFileBytes) {
    throw new HttpError(413, "payload_too_large");
  }

  const bytes = new Uint8Array(await fileEntry.arrayBuffer());
  if (bytes.byteLength <= 0) {
    throw new HttpError(400, "invalid_input");
  }
  if (bytes.byteLength > options.maxFileBytes) {
    throw new HttpError(413, "payload_too_large");
  }

  return { file: fileEntry, bytes, formData };
}
