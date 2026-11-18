import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/authz";
import { getReceptionistAppointmentById } from "@/lib/clinic-db";
import { toAppointmentDTO, toInvoiceDTO } from "@/lib/clinic-mappers";
import { toErrorResponse } from "@/lib/http";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireRole(request, ["receptionist", "admin"]);
    const { id } = await context.params;
    const data = await getReceptionistAppointmentById(id);

    return NextResponse.json({
      appointment: toAppointmentDTO(data.appointment),
      alert: data.alert,
      invoices: data.invoices.map(toInvoiceDTO),
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
