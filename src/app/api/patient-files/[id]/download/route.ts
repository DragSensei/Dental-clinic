import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { HttpError, requireSession } from "@/lib/authz";
import { getPatientFileById } from "@/lib/clinic-db";
import { toErrorResponse } from "@/lib/http";
import { sanitizeFileName } from "@/lib/upload-validation";
import { authorizePatientFileRecord } from "@/server/clinic-db/patient-files";
import { getPatientFile } from "@/server/r2";

const fileIdSchema = z.string().trim().min(1).max(120);

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSession(request);
    const { id } = await context.params;
    const validId = fileIdSchema.parse(id);

    const record = await getPatientFileById(validId);
    if (!record) {
      throw new HttpError(404, "not_found");
    }

    await authorizePatientFileRecord(user, record, "read");

    const obj = await getPatientFile(record.storageKey);
    if (!obj) {
      throw new HttpError(404, "not_found");
    }

    const searchParams =
      request.nextUrl?.searchParams ?? new URL(request.url).searchParams;
    const asAttachment = searchParams.get("download") === "1";
    const safeName = sanitizeFileName(record.fileName).replace(/["\\]/g, "_");
    const disposition = `${asAttachment ? "attachment" : "inline"}; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`;

    return new NextResponse(obj.body, {
      status: 200,
      headers: {
        "Content-Type": record.contentType,
        "Content-Disposition": disposition,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
