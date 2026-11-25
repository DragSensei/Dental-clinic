import { NextRequest, NextResponse } from "next/server";
import { requireDoctorRecord, requireRole } from "@/lib/authz";
import { getDoctorOverviewData } from "@/lib/clinic-db";
import { toAppointmentDTO, toDoctorDTO } from "@/lib/clinic-mappers";
import { doctorOverviewQuerySchema } from "@/lib/clinic-schemas";
import { toErrorResponse } from "@/lib/http";

export async function GET(request: NextRequest) {
  try {
    // Require doctor role and profile before loading overview data.
    const user = await requireRole(request, ["doctor"]);
    const doctor = await requireDoctorRecord(user);

    const searchParams =
      request.nextUrl?.searchParams ?? new URL(request.url).searchParams;
    const query = doctorOverviewQuerySchema.parse({
      from: searchParams.get("from") || undefined,
      to: searchParams.get("to") || undefined,
    });

    const overview = await getDoctorOverviewData(doctor.id, {
      fromDate: query.from,
      toDate: query.to,
    });

    return NextResponse.json({
      doctor: toDoctorDTO(overview.doctor),
      workingHours: overview.workingHours,
      appointments: overview.appointments.map(toAppointmentDTO),
      alertsByEmail: overview.alertsByEmail,
      patientIdsByEmail: overview.patientIdsByEmail,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
