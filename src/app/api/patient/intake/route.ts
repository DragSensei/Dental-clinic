import { NextRequest, NextResponse } from "next/server";
import { getPatientIntakeAccess, upsertPatientIntakeForm } from "@/lib/clinic-db";
import {
  requireSession,
  resolveAuthorizedPatientEmail,
  isStaff,
  HttpError,
} from "@/lib/authz";
import {
  getSearchParams,
  readJsonBody,
  SIGNATURE_MAX_BODY_BYTES,
  toErrorResponse,
} from "@/lib/http";
import {
  emailQuerySchema,
  patientIdQuerySchema,
  patientIntakeInputSchema,
} from "@/lib/clinic-schemas";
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
    const requestedEmail =
      rawPatientId && isStaff(user)
        ? await resolvePatientEmailFromId(rawPatientId)
        : emailQuerySchema.parse({
            email: searchParams.get("email")?.trim() || undefined,
          }).email;
    const scope = await resolveAuthorizedPatientEmail(user, requestedEmail);

    const access = await getPatientIntakeAccess(scope);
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
    const scope = await resolveAuthorizedPatientEmail(user, requestedEmail, {
      allowDoctor: false,
    });
    const parsed = patientIntakeInputSchema.parse(body);

    const inputData = fromIntakeInput(parsed);
    const intakeForm = await upsertPatientIntakeForm(scope, inputData, {
      role: "patient",
      name: user.name,
    });
    const access = await getPatientIntakeAccess(scope);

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
