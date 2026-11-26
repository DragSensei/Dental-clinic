import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/authz";
import { bookAppointment, getReceptionistAppointments } from "@/lib/clinic-db";
import { toAppointmentDTO } from "@/lib/clinic-mappers";
import {
  deskBookAppointmentSchema,
  getAppointmentsQuerySchema,
  paginationQuerySchema,
} from "@/lib/clinic-schemas";
import { getSearchParams, readJsonBody, toErrorResponse } from "@/lib/http";

export async function GET(request: NextRequest) {
  try {
    await requireRole(request, ["receptionist", "admin"]);

    const searchParams = getSearchParams(request);
    const query = getAppointmentsQuerySchema.parse({
      doctorId: searchParams.get("doctorId") || undefined,
      date: searchParams.get("date") || undefined,
      from: searchParams.get("from") || undefined,
      to: searchParams.get("to") || undefined,
      status: searchParams.get("status") || undefined,
    });
    const pagination = paginationQuerySchema.parse({
      limit: searchParams.get("limit") ?? undefined,
      cursor: searchParams.get("cursor") ?? undefined,
    });

    const data = await getReceptionistAppointments({
      doctorId: query.doctorId,
      date: query.date,
      fromDate: query.from,
      toDate: query.to,
      status: query.status,
      limit: pagination.limit,
      cursor: pagination.cursor,
    });

    return NextResponse.json({
      appointments: data.appointments.map(toAppointmentDTO),
      alertsByEmail: data.alertsByEmail,
      patientIdsByEmail: data.patientIdsByEmail,
      nextCursor: data.nextCursor,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    // Require receptionist or admin role before reading request body.
    await requireRole(request, ["receptionist", "admin"]);
    const body = await readJsonBody(request);
    const parsed = deskBookAppointmentSchema.parse(body);

    const appointment = await bookAppointment(
      parsed,
      parsed.reasonCategory === "checkup" ? { maxDaysAhead: 365 } : undefined
    );

    return NextResponse.json({ appointment: toAppointmentDTO(appointment) }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
