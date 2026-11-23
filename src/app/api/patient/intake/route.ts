import { NextRequest, NextResponse } from "next/server";
import { getPatientIntakeForm, upsertPatientIntakeForm } from "@/lib/clinic-db";
import { requireSession, resolvePatientEmail, isStaff, HttpError } from "@/lib/authz";
import { readJsonBody, SIGNATURE_MAX_BODY_BYTES, toErrorResponse } from "@/lib/http";
import { patientIntakeInputSchema } from "@/lib/clinic-schemas";
import { toIntakeDTO, fromIntakeInput } from "@/lib/clinic-mappers";

export async function GET(request: Request | NextRequest) {
  try {
    const user = await requireSession(request);
    const { searchParams } = new URL(request.url);
    const email = resolvePatientEmail(user, searchParams.get("email"));

    const intakeForm = await getPatientIntakeForm(email);
    return NextResponse.json({ intakeForm: intakeForm ? toIntakeDTO(intakeForm) : null });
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
    const intakeForm = await upsertPatientIntakeForm(email, inputData);

    return NextResponse.json({ intakeForm: toIntakeDTO(intakeForm) });
  } catch (error) {
    return toErrorResponse(error);
  }
}
