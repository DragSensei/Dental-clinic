import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { HttpError, requireSession } from "@/lib/authz";
import { deletePatientFileRecord, getPatientFileById } from "@/lib/clinic-db";
import { toErrorResponse } from "@/lib/http";
import { authorizePatientFileRecord } from "@/server/clinic-db/patient-files";
import { deletePatientFile } from "@/server/r2";

const fileIdSchema = z.string().trim().min(1).max(120);

export async function DELETE(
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

    const scope = await authorizePatientFileRecord(user, record, "delete");
    await deletePatientFileRecord(record.id, scope);
    await deletePatientFile(record.storageKey).catch(() => false);

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
