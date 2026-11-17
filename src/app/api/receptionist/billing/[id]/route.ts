import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/authz";
import { updateReceptionistInvoice } from "@/lib/clinic-db";
import { toInvoiceDTO } from "@/lib/clinic-mappers";
import { patchInvoiceSchema } from "@/lib/clinic-schemas";
import { toErrorResponse } from "@/lib/http";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireRole(request, ["receptionist", "admin"]);
    const { id } = await context.params;
    const body = await request.json();
    const parsed = patchInvoiceSchema.parse(body);

    const invoice = await updateReceptionistInvoice(id, parsed);

    return NextResponse.json({ invoice: toInvoiceDTO(invoice) });
  } catch (err) {
    return toErrorResponse(err);
  }
}
