import { NextRequest, NextResponse } from "next/server";
import { requireDoctorRecord, requireRole } from "@/lib/authz";
import { transitionAppointmentStatus } from "@/lib/clinic-db";
import { toAppointmentDTO } from "@/lib/clinic-mappers";
import { doctorStatusTransitionSchema, idParamSchema } from "@/lib/clinic-schemas";
import { readJsonBody, toErrorResponse } from "@/lib/http";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireRole(request, ["doctor"]);
    const doctor = await requireDoctorRecord(user);
    const { id: rawId } = await context.params;
    const id = idParamSchema.parse(rawId);
    const body = await readJsonBody(request);
    const parsed = doctorStatusTransitionSchema.parse(body);

    const appointment = await transitionAppointmentStatus({
      appointmentId: id,
      role: "doctor",
      doctorId: doctor.id,
      nextStatus: parsed.nextStatus,
    });

    return NextResponse.json({ appointment: toAppointmentDTO(appointment) });
  } catch (err) {
    return toErrorResponse(err);
  }
}
