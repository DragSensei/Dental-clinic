import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/authz";
import { createReceptionistInvoice, getReceptionistBillingData } from "@/lib/clinic-db";
import { toInvoiceDTO } from "@/lib/clinic-mappers";
import {
  createInvoiceSchema,
  receptionistBillingQuerySchema,
} from "@/lib/clinic-schemas";
import { readJsonBody, toErrorResponse } from "@/lib/http";
import { resolvePatientEmailFromId } from "@/server/clinic-db/shared";

export async function GET(request: NextRequest) {
  try {
    await requireRole(request, ["receptionist", "admin"]);

    const searchParams =
      request.nextUrl?.searchParams ?? new URL(request.url).searchParams;
    const rawPatientId = searchParams.get("patientId")?.trim();
    const resolvedEmail = rawPatientId
      ? await resolvePatientEmailFromId(rawPatientId)
      : searchParams.get("email") || undefined;
    const query = receptionistBillingQuerySchema.parse({
      email: resolvedEmail,
      status: searchParams.get("status") || undefined,
    });

    const data = await getReceptionistBillingData({
      patientEmail: query.email,
      status: query.status,
    });

    return NextResponse.json({
      invoices: data.invoices.map(toInvoiceDTO),
      patientNamesByEmail: data.patientNamesByEmail,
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
    const parsed = createInvoiceSchema.parse(body);

    const invoice = await createReceptionistInvoice(parsed);

    return NextResponse.json({ invoice: toInvoiceDTO(invoice) }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
