import { NextRequest, NextResponse } from "next/server";
import { ClinicError, getPatientInvoices, payPatientInvoice } from "@/lib/clinic-db";
import { HttpError, isStaff, requireSession, resolvePatientEmail } from "@/lib/authz";
import { getSearchParams, readJsonBody, toErrorResponse } from "@/lib/http";
import { payInvoiceSchema } from "@/lib/clinic-schemas";
import { toInvoiceDTO } from "@/lib/clinic-mappers";

export async function GET(request: Request | NextRequest) {
  try {
    const user = await requireSession(request);
    const searchParams = getSearchParams(request);
    const email = resolvePatientEmail(user, searchParams.get("email"));

    const invoices = await getPatientInvoices(email);
    return NextResponse.json({ invoices: invoices.map(toInvoiceDTO) });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request | NextRequest) {
  try {
    // Require active user session before reading request body.
    const user = await requireSession(request);
    if (isStaff(user)) {
      throw new HttpError(403, "forbidden");
    }
    const body = await readJsonBody(request);
    const parsed = payInvoiceSchema.parse(body);

    const updatedInvoice = await payPatientInvoice(parsed.invoiceId, parsed.paymentMethod, user.email);
    if (!updatedInvoice) {
      throw new ClinicError("invoice_not_found");
    }
    return NextResponse.json({ invoice: toInvoiceDTO(updatedInvoice) });
  } catch (error: unknown) {
    return toErrorResponse(error);
  }
}
