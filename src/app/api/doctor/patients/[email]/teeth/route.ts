import { NextRequest, NextResponse } from "next/server";
import { requireDoctorRecord, requireRole } from "@/lib/authz";
import { upsertDoctorToothRecords } from "@/lib/clinic-db";
import { toTreatmentPlanDTO } from "@/lib/clinic-mappers";
import { parseEmailParam, upsertTeethSchema } from "@/lib/clinic-schemas";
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
    const teeth = upsertTeethSchema.parse(body);

    const plan = await upsertDoctorToothRecords(doctor.id, patientEmail, teeth);

    return NextResponse.json({ treatmentPlan: toTreatmentPlanDTO(plan) });
  } catch (err) {
    return toErrorResponse(err);
  }
}
