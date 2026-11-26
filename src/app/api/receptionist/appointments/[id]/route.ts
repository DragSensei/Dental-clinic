import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/authz";
import { getReceptionistAppointmentById } from "@/lib/clinic-db";
import { toAppointmentDTO, toIntakeDTO, toInvoiceDTO } from "@/lib/clinic-mappers";
import { idParamSchema } from "@/lib/clinic-schemas";
import { toErrorResponse } from "@/lib/http";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    // Require receptionist or admin role before loading appointment detail.
    await requireRole(request, ["receptionist", "admin"]);
    const id = idParamSchema.parse((await context.params).id);
    const data = await getReceptionistAppointmentById(id);

    return NextResponse.json({
      appointment: toAppointmentDTO(data.appointment),
      alert: data.alert,
      patientId: data.patientId,
      invoices: data.invoices.map(toInvoiceDTO),
      intakeForm: data.intakeForm ? toIntakeDTO(data.intakeForm) : null,
      hasAccount: data.hasAccount,
      insuranceSectionEnabled: data.insuranceSectionEnabled,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
