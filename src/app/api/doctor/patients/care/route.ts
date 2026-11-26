import { NextRequest, NextResponse } from "next/server";
import { requireDoctorRecord, requireRole } from "@/lib/authz";
import { createDoctorVisitCare } from "@/lib/clinic-db";
import { toCareSummaryDTO } from "@/lib/clinic-mappers";
import { createVisitCareSchema, patientIdQuerySchema } from "@/lib/clinic-schemas";
import { getSearchParams, readJsonBody, toErrorResponse } from "@/lib/http";
import { resolvePatientEmailFromId } from "@/server/clinic-db/shared";

export async function POST(request: NextRequest) {
  try {
    // Require doctor role and profile before reading request body.
    const user = await requireRole(request, ["doctor"]);
    const doctor = await requireDoctorRecord(user);
    const searchParams = getSearchParams(request);
    const { patientId } = patientIdQuerySchema.parse({
      patientId: searchParams.get("patientId") ?? "",
    });

    const patientEmail = await resolvePatientEmailFromId(patientId);
    const body = await readJsonBody(request);
    const parsed = createVisitCareSchema.parse(body);

    const careSummary = await createDoctorVisitCare(doctor.id, patientEmail, parsed);

    return NextResponse.json({ careSummary: toCareSummaryDTO(careSummary) }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
