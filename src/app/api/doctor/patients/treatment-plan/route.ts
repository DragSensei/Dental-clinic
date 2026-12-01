import { NextRequest, NextResponse } from "next/server";
import { assertDoctorPatientRelation, requireDoctorRecord, requireRole } from "@/lib/authz";
import { upsertDoctorTreatmentPlan } from "@/lib/clinic-db";
import { toTreatmentPlanDTO } from "@/lib/clinic-mappers";
import { patientIdQuerySchema, upsertTreatmentPlanSchema } from "@/lib/clinic-schemas";
import { getSearchParams, readJsonBody, toErrorResponse } from "@/lib/http";
import { resolvePatientEmailFromId } from "@/server/clinic-db/shared";

export async function PUT(request: NextRequest) {
  try {
    // Require doctor role and profile before reading request body.
    const user = await requireRole(request, ["doctor"]);
    const doctor = await requireDoctorRecord(user);
    const searchParams = getSearchParams(request);
    const { patientId } = patientIdQuerySchema.parse({
      patientId: searchParams.get("patientId") ?? "",
    });

    const rawPatientEmail = await resolvePatientEmailFromId(patientId);
    const patientScope = await assertDoctorPatientRelation(doctor.id, rawPatientEmail);
    const body = await readJsonBody(request);
    const parsed = upsertTreatmentPlanSchema.parse(body);

    const result = await upsertDoctorTreatmentPlan(doctor.id, patientScope, parsed.phases);

    return NextResponse.json({
      treatmentPlan: toTreatmentPlanDTO(result.plan),
      approvalReset: result.approvalReset,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
