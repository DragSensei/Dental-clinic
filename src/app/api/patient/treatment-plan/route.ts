import { NextRequest, NextResponse } from "next/server";
import { getTreatmentPlan, approveTreatmentPlan } from "@/lib/clinic-db";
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
import { approveTreatmentPlanSchema, emailQuerySchema } from "@/lib/clinic-schemas";
import { toTreatmentPlanDTO } from "@/lib/clinic-mappers";

export async function GET(request: Request | NextRequest) {
  try {
    const user = await requireSession(request);
    const searchParams = getSearchParams(request);
    const { email: requestedEmail } = emailQuerySchema.parse({
      email: searchParams.get("email")?.trim() || undefined,
    });
    const scope = await resolveAuthorizedPatientEmail(user, requestedEmail);

    const treatmentPlan = await getTreatmentPlan(scope);
    // No plan yet is a normal state, not an error (matches the intake route's null shape).
    return NextResponse.json({
      treatmentPlan: treatmentPlan ? toTreatmentPlanDTO(treatmentPlan) : null,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request | NextRequest) {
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
    const parsed = approveTreatmentPlanSchema.parse(body);

    const treatmentPlan = await approveTreatmentPlan(
      scope,
      parsed.signatureDataUrl,
      parsed.signedByName
    );
    return NextResponse.json({ treatmentPlan: toTreatmentPlanDTO(treatmentPlan) });
  } catch (error) {
    return toErrorResponse(error);
  }
}
