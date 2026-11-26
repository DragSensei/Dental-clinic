import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/authz";
import { createReceptionistInvoice, getReceptionistBillingData } from "@/lib/clinic-db";
import { toInvoiceDTO } from "@/lib/clinic-mappers";
import {
  createInvoiceSchema,
  paginationQuerySchema,
  patientIdQuerySchema,
  receptionistBillingQuerySchema,
} from "@/lib/clinic-schemas";
import { getSearchParams, readJsonBody, toErrorResponse } from "@/lib/http";
import { resolvePatientEmailFromId } from "@/server/clinic-db/shared";

export async function GET(request: NextRequest) {
  try {
    await requireRole(request, ["receptionist", "admin"]);

    const searchParams = getSearchParams(request);
    const rawPatientId = searchParams.get("patientId")?.trim();
    const resolvedEmail = rawPatientId
      ? await resolvePatientEmailFromId(
          patientIdQuerySchema.parse({ patientId: rawPatientId }).patientId
        )
      : searchParams.get("email") || undefined;
    const query = receptionistBillingQuerySchema.parse({
      email: resolvedEmail,
      status: searchParams.get("status") || undefined,
    });
    const pagination = paginationQuerySchema.parse({
      limit: searchParams.get("limit") ?? undefined,
      cursor: searchParams.get("cursor") ?? undefined,
    });

    const data = await getReceptionistBillingData({
      patientEmail: query.email,
      status: query.status,
      limit: pagination.limit,
      cursor: pagination.cursor,
    });

    return NextResponse.json({
      invoices: data.invoices.map(toInvoiceDTO),
      patientNamesByEmail: data.patientNamesByEmail,
      nextCursor: data.nextCursor,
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
