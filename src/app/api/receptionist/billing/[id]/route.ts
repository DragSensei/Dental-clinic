import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/authz";
import { getReceptionistInvoiceById, updateReceptionistInvoice } from "@/lib/clinic-db";
import { toAppointmentDTO, toInvoiceDTO } from "@/lib/clinic-mappers";
import { idParamSchema, patchInvoiceSchema } from "@/lib/clinic-schemas";
import { readJsonBody, toErrorResponse } from "@/lib/http";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    // Require receptionist or admin role before reading request body.
    await requireRole(request, ["receptionist", "admin"]);
    const id = idParamSchema.parse((await context.params).id);
    const data = await getReceptionistInvoiceById(id);

    return NextResponse.json({
      invoice: toInvoiceDTO(data.invoice),
      patientName: data.patientName,
      patientPhone: data.patientPhone,
      appointment: data.appointment ? toAppointmentDTO(data.appointment) : null,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    // Require receptionist or admin role before reading request body.
    await requireRole(request, ["receptionist", "admin"]);
    const id = idParamSchema.parse((await context.params).id);
    const body = await readJsonBody(request);
    const parsed = patchInvoiceSchema.parse(body);

    const invoice = await updateReceptionistInvoice(id, parsed);

    return NextResponse.json({ invoice: toInvoiceDTO(invoice) });
  } catch (err) {
    return toErrorResponse(err);
  }
}
