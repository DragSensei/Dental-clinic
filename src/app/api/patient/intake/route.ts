import { NextRequest, NextResponse } from "next/server";
import { getPatientIntakeAccess, upsertPatientIntakeForm } from "@/lib/clinic-db";
import { requireSession, resolvePatientEmail, isStaff, HttpError } from "@/lib/authz";
import {
  getSearchParams,
  readJsonBody,
  SIGNATURE_MAX_BODY_BYTES,
  toErrorResponse,
} from "@/lib/http";
import { patientIdQuerySchema, patientIntakeInputSchema } from "@/lib/clinic-schemas";
import { toIntakeDTO, fromIntakeInput } from "@/lib/clinic-mappers";
import { resolvePatientEmailFromId } from "@/server/clinic-db/shared";

export async function GET(request: Request | NextRequest) {
  try {
    const user = await requireSession(request);
    const searchParams = getSearchParams(request);
    const rawPatientIdParam = searchParams.get("patientId")?.trim();
    const rawPatientId = rawPatientIdParam
      ? patientIdQuerySchema.parse({ patientId: rawPatientIdParam }).patientId
      : undefined;
    const rawEmail =
      rawPatientId && isStaff(user)
        ? await resolvePatientEmailFromId(rawPatientId)
        : searchParams.get("email");
    const email = resolvePatientEmail(user, rawEmail);

    const access = await getPatientIntakeAccess(email);
    const canEdit = isStaff(user)
      ? user.role === "receptionist" || user.role === "admin"
      : access.canEdit;

    return NextResponse.json({
      intakeForm: access.intakeForm ? toIntakeDTO(access.intakeForm) : null,
      canEdit,
      allowMedicalHistoryEdit: access.allowMedicalHistoryEdit,
      insuranceSectionEnabled: access.insuranceSectionEnabled,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PUT(request: Request | NextRequest) {
  try {
    // Require active user session before reading request body.
    const user = await requireSession(request);
    if (isStaff(user)) {
      throw new HttpError(403, "forbidden");
    }
    const body = await readJsonBody(request, SIGNATURE_MAX_BODY_BYTES);
    const requestedEmail =
      body && typeof body === "object" && "email" in body && typeof body.email === "string"
        ? body.email
        : undefined;
    const email = resolvePatientEmail(user, requestedEmail);
    const parsed = patientIntakeInputSchema.parse(body);

    const inputData = fromIntakeInput(parsed);
    const intakeForm = await upsertPatientIntakeForm(email, inputData, {
      role: "patient",
      name: user.name,
    });
    const access = await getPatientIntakeAccess(email);

    return NextResponse.json({
      intakeForm: toIntakeDTO(intakeForm),
      canEdit: access.allowMedicalHistoryEdit,
      allowMedicalHistoryEdit: access.allowMedicalHistoryEdit,
      insuranceSectionEnabled: access.insuranceSectionEnabled,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
