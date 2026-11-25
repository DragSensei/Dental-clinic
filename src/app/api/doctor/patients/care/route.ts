import { NextRequest, NextResponse } from "next/server";
import { HttpError, requireDoctorRecord, requireRole } from "@/lib/authz";
import { createDoctorVisitCare } from "@/lib/clinic-db";
import { toCareSummaryDTO } from "@/lib/clinic-mappers";
import { createVisitCareSchema } from "@/lib/clinic-schemas";
import { readJsonBody, toErrorResponse } from "@/lib/http";
import { resolvePatientEmailFromId } from "@/server/clinic-db/shared";

export async function POST(request: NextRequest) {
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
    const parsed = createVisitCareSchema.parse(body);

    const careSummary = await createDoctorVisitCare(doctor.id, patientEmail, parsed);

    return NextResponse.json({ careSummary: toCareSummaryDTO(careSummary) }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
