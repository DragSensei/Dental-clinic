import { NextRequest, NextResponse } from "next/server";
import { requireDoctorRecord, requireRole } from "@/lib/authz";
import { createDoctorVisitCare } from "@/lib/clinic-db";
import { toCareSummaryDTO } from "@/lib/clinic-mappers";
import { createVisitCareSchema, parseEmailParam } from "@/lib/clinic-schemas";
import { readJsonBody, toErrorResponse } from "@/lib/http";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ email: string }> }
) {
  try {
    // Require doctor role and profile before reading request body.
    const user = await requireRole(request, ["doctor"]);
    const doctor = await requireDoctorRecord(user);
    const { email } = await context.params;
    const patientEmail = parseEmailParam(email);
    const body = await readJsonBody(request);
    const parsed = createVisitCareSchema.parse(body);

    const careSummary = await createDoctorVisitCare(doctor.id, patientEmail, parsed);

    return NextResponse.json({ careSummary: toCareSummaryDTO(careSummary) }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
