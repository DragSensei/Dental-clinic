import { NextRequest, NextResponse } from "next/server";
import { ClinicError } from "@/lib/clinic-errors";
import {
  HttpError,
  isStaff,
  requireSession,
  resolveAuthorizedPatientEmail,
  resolveOwnPatientScope,
} from "@/lib/authz";
import { getSearchParams, readJsonBody, toErrorResponse } from "@/lib/http";
import { emailQuerySchema, paginationQuerySchema, payInvoiceSchema } from "@/lib/clinic-schemas";
import { toInvoiceDTO } from "@/lib/clinic-mappers";
import { getPatientInvoicesPage, payPatientInvoice } from "@/server/clinic-db/patient-portal";

export async function GET(request: Request | NextRequest) {
  try {
    const user = await requireSession(request);
    const searchParams = getSearchParams(request);
    const { email: requestedEmail } = emailQuerySchema.parse({
      email: searchParams.get("email")?.trim() || undefined,
    });
    const email = await resolveAuthorizedPatientEmail(user, requestedEmail, {
      allowDoctor: false,
    });

    const pagination = paginationQuerySchema.parse({
      limit: searchParams.get("limit") ?? undefined,
      cursor: searchParams.get("cursor") ?? undefined,
    });
    const page = await getPatientInvoicesPage(email, pagination);
    return NextResponse.json({ invoices: page.items.map(toInvoiceDTO), nextCursor: page.nextCursor });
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
    const ownerScope = resolveOwnPatientScope(user);
    const body = await readJsonBody(request);
    const parsed = payInvoiceSchema.parse(body);

    const updatedInvoice = await payPatientInvoice(parsed.invoiceId, parsed.paymentMethod, ownerScope);
    if (!updatedInvoice) {
      throw new ClinicError("invoice_not_found");
    }
    return NextResponse.json({ invoice: toInvoiceDTO(updatedInvoice) });
  } catch (error: unknown) {
    return toErrorResponse(error);
  }
}
