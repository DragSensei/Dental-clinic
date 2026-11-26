import { NextRequest, NextResponse } from "next/server";
import { getAppointments, bookAppointment } from "@/lib/clinic-db";
import {
  getOptionalSession,
  requireSession,
  requireDoctorRecord,
  HttpError,
} from "@/lib/authz";
import { getSearchParams, readJsonBody, toErrorResponse } from "@/lib/http";
import { addIsoDays, getCairoTodayIso } from "@/lib/clinic-time";
import { checkRateLimitDb, getClientIp } from "@/lib/rate-limit";
import {
  getAppointmentsQuerySchema,
  bookAppointmentSchema,
} from "@/lib/clinic-schemas";
import { toAppointmentDTO } from "@/lib/clinic-mappers";

export async function GET(request: NextRequest) {
  try {
    const user = await requireSession(request);
    const searchParams = getSearchParams(request);
    const query = getAppointmentsQuerySchema.parse({
      email: searchParams.get("email") || undefined,
      doctorId: searchParams.get("doctorId") || undefined,
      date: searchParams.get("date") || undefined,
      from: searchParams.get("from") || undefined,
      to: searchParams.get("to") || undefined,
      status: searchParams.get("status") || undefined,
      scope: searchParams.get("scope") || undefined,
    });

    let email: string | undefined;
    const date = query.date;
    let fromDate = query.from;
    let toDate = query.to;
    let doctorId = query.doctorId;
    const status = query.status;

    if (user.role === "patient") {
      email = user.email;
    } else {
      if (user.role === "doctor") {
        const doctor = await requireDoctorRecord(user);
        doctorId = doctor.id;
      }
      email = query.email;
      if (query.scope !== "all" && !date && !fromDate && !toDate) {
        fromDate = getCairoTodayIso();
        toDate = addIsoDays(fromDate, 30);
      }
    }

    const appointments = await getAppointments({
      email,
      doctorId,
      date,
      fromDate,
      toDate,
      status,
      take: 200,
    });
    return NextResponse.json({ appointments: appointments.map(toAppointmentDTO) });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    const rateCheck = await checkRateLimitDb(`appointments:${ip}`, 10, 10 * 60 * 1000);
    if (!rateCheck.allowed) {
      throw new HttpError(429, "rate_limited");
    }

    const user = await getOptionalSession(request);
    const body = await readJsonBody(request);
    const parsed = bookAppointmentSchema.parse(body);

    let email = parsed.email;
    if (user?.role === "patient") {
      email = user.email;
    }
    if (!email) {
      throw new HttpError(400, "email_required");
    }

    const isExtendedStaffCheckup =
      Boolean(user && (user.role === "admin" || user.role === "receptionist")) &&
      parsed.reasonCategory === "checkup";

    const appointment = await bookAppointment(
      {
        ...parsed,
        email,
      },
      isExtendedStaffCheckup ? { maxDaysAhead: 365 } : undefined
    );

    return NextResponse.json({ appointment: toAppointmentDTO(appointment) }, { status: 201 });
  } catch (err: unknown) {
    return toErrorResponse(err);
  }
}
