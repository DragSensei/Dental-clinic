import { NextRequest, NextResponse } from "next/server";
import { requireDoctorRecord, requireRole } from "@/lib/authz";
import { getDoctorOverviewData } from "@/lib/clinic-db";
import { toAppointmentDTO, toDoctorDTO } from "@/lib/clinic-mappers";
import { doctorOverviewQuerySchema, paginationQuerySchema } from "@/lib/clinic-schemas";
import { getSearchParams, toErrorResponse } from "@/lib/http";

const overviewRequestQuerySchema = doctorOverviewQuerySchema.merge(paginationQuerySchema);

export async function GET(request: NextRequest) {
  try {
    // Require doctor role and profile before loading overview data.
    const user = await requireRole(request, ["doctor"]);
    const doctor = await requireDoctorRecord(user);

    const searchParams = getSearchParams(request);
    const query = overviewRequestQuerySchema.parse({
      from: searchParams.get("from") || undefined,
      to: searchParams.get("to") || undefined,
      limit: searchParams.get("limit") || undefined,
      cursor: searchParams.get("cursor") || undefined,
    });

    const overview = await getDoctorOverviewData(doctor.id, {
      fromDate: query.from,
      toDate: query.to,
      limit: query.limit,
      cursor: query.cursor,
    });

    return NextResponse.json({
      doctor: toDoctorDTO(overview.doctor),
      workingHours: overview.workingHours,
      appointments: overview.appointments.map(toAppointmentDTO),
      alertsByEmail: overview.alertsByEmail,
      patientIdsByEmail: overview.patientIdsByEmail,
      nextCursor: overview.nextCursor,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
