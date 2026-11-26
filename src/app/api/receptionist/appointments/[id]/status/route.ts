import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/authz";
import { transitionAppointmentStatus } from "@/lib/clinic-db";
import { toAppointmentDTO } from "@/lib/clinic-mappers";
import { idParamSchema, receptionistStatusTransitionSchema } from "@/lib/clinic-schemas";
import { readJsonBody, toErrorResponse } from "@/lib/http";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireRole(request, ["receptionist", "admin"]);
    const id = idParamSchema.parse((await context.params).id);
    const body = await readJsonBody(request);
    const parsed = receptionistStatusTransitionSchema.parse(body);

    const appointment = await transitionAppointmentStatus({
      appointmentId: id,
      role: user.role as "admin" | "receptionist",
      nextStatus: parsed.nextStatus,
    });

    return NextResponse.json({ appointment: toAppointmentDTO(appointment) });
  } catch (err) {
    return toErrorResponse(err);
  }
}
