import { NextRequest, NextResponse } from "next/server";
import { HttpError, requireDoctorRecord, requireRole } from "@/lib/authz";
import { upsertDoctorTreatmentPlan } from "@/lib/clinic-db";
import { toTreatmentPlanDTO } from "@/lib/clinic-mappers";
import { upsertTreatmentPlanSchema } from "@/lib/clinic-schemas";
import { readJsonBody, toErrorResponse } from "@/lib/http";
import { resolvePatientEmailFromId } from "@/server/clinic-db/shared";

export async function PUT(request: NextRequest) {
  try {
    // Require doctor role and profile before reading request body.
    const user = await requireRole(request, ["doctor"]);
    const doctor = await requireDoctorRecord(user);
    const searchParams =
      request.nextUrl?.searchParams ?? new URL(request.url).searchParams;
    const rawPatientId = searchParams.get("patientId")?.trim() ?? "";
    if (!rawPatientId) {
      throw new HttpError(400, "invalid_input");
    }

    const patientEmail = await resolvePatientEmailFromId(rawPatientId);
    const body = await readJsonBody(request);
    const parsed = upsertTreatmentPlanSchema.parse(body);

    const result = await upsertDoctorTreatmentPlan(doctor.id, patientEmail, parsed.phases);

    return NextResponse.json({
      treatmentPlan: toTreatmentPlanDTO(result.plan),
      approvalReset: result.approvalReset,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
