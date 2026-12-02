import { NextRequest, NextResponse } from "next/server";
import {
  ClinicError,
  cancelAppointment,
  rescheduleAppointment,
  confirmAppointmentAttendance,
  recordExpiredAttendance,
} from "@/lib/clinic-db";
import { getAppointmentOwnershipInfo } from "@/server/clinic-db/appointments";
import { requireSession, requireDoctorRecord, isStaff, HttpError } from "@/lib/authz";
import { readJsonBody, toErrorResponse } from "@/lib/http";
import { idParamSchema, patchAppointmentSchema } from "@/lib/clinic-schemas";
import { toAppointmentDTO } from "@/lib/clinic-mappers";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSession(request);
    const { id: rawId } = await params;
    const id = idParamSchema.parse(rawId);
    const body = await readJsonBody(request);
    const parsed = patchAppointmentSchema.parse(body);

    let doctorId: string | undefined;
    if (user.role === "doctor") {
      const doctor = await requireDoctorRecord(user);
      const existing = await getAppointmentOwnershipInfo(id);
      if (!existing) {
        throw new ClinicError("appointment_not_found");
      }
      if (existing.doctorId !== doctor.id) {
        throw new HttpError(403, "forbidden");
      }
      doctorId = doctor.id;
    }

    let appointment;
    if (parsed.action === "cancel") {
      appointment = await cancelAppointment(id, user.role, user.email, doctorId);
    } else if (parsed.action === "reschedule") {
      appointment = await rescheduleAppointment(id, parsed.date, parsed.time, user.role, user.email);
    } else if (parsed.action === "record_attended") {
      appointment = await recordExpiredAttendance(id, { email: user.email, isStaff: isStaff(user), role: user.role });
    } else {
      appointment = await confirmAppointmentAttendance(id, { email: user.email, isStaff: isStaff(user), role: user.role });
    }

    return NextResponse.json({ appointment: toAppointmentDTO(appointment) });
  } catch (err: unknown) {
    return toErrorResponse(err);
  }
}
