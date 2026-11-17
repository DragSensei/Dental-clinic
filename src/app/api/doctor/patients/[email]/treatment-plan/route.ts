import { NextRequest, NextResponse } from "next/server";
import { requireDoctorRecord, requireRole } from "@/lib/authz";
import { upsertDoctorTreatmentPlan } from "@/lib/clinic-db";
import { toTreatmentPlanDTO } from "@/lib/clinic-mappers";
import { parseEmailParam, upsertTreatmentPlanSchema } from "@/lib/clinic-schemas";
import { toErrorResponse } from "@/lib/http";

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ email: string }> }
) {
  try {
    const user = await requireRole(request, ["doctor"]);
    const doctor = await requireDoctorRecord(user);
    const { email } = await context.params;
    const patientEmail = parseEmailParam(email);
    const body = await request.json();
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
