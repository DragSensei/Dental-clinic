import { NextRequest, NextResponse } from "next/server";
import { requireDoctorRecord, requireRole } from "@/lib/authz";
import { bookAppointment } from "@/lib/clinic-db";
import { toAppointmentDTO } from "@/lib/clinic-mappers";
import { scheduleCheckupSchema } from "@/lib/clinic-schemas";
import { readJsonBody, toErrorResponse } from "@/lib/http";

export async function POST(request: NextRequest) {
  try {
    // Require doctor role and profile before reading request body.
    const user = await requireRole(request, ["doctor"]);
    const doctor = await requireDoctorRecord(user);
    const body = await readJsonBody(request);
    const parsed = scheduleCheckupSchema.parse(body);

    const appointment = await bookAppointment(
      {
        serviceId: parsed.serviceId,
        doctorId: doctor.id,
        date: parsed.date,
        time: parsed.time,
        patientName: parsed.patientName,
        email: parsed.email,
        phone: parsed.phone,
        note: parsed.note,
        reasonCategory: "checkup",
      },
      { maxDaysAhead: 365 }
    );

    return NextResponse.json({ appointment: toAppointmentDTO(appointment) }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
