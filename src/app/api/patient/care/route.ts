import { NextRequest, NextResponse } from "next/server";
import { getVisitCareSummariesPage } from "@/server/clinic-db/patient-portal";
import { requireSession, resolveAuthorizedPatientEmail } from "@/lib/authz";
import { getSearchParams, toErrorResponse } from "@/lib/http";
import { toCareSummaryDTO } from "@/lib/clinic-mappers";
import { emailQuerySchema, paginationQuerySchema } from "@/lib/clinic-schemas";

export async function GET(request: Request | NextRequest) {
  try {
    // Require active session and patient ownership before returning care summaries.
    const user = await requireSession(request);
    const searchParams = getSearchParams(request);
    const { email: requestedEmail } = emailQuerySchema.parse({
      email: searchParams.get("email")?.trim() || undefined,
    });
    const email = await resolveAuthorizedPatientEmail(user, requestedEmail);

    const pagination = paginationQuerySchema.parse({
      limit: searchParams.get("limit") ?? undefined,
      cursor: searchParams.get("cursor") ?? undefined,
    });
    const page = await getVisitCareSummariesPage(email, pagination);
    return NextResponse.json({ careSummaries: page.items.map(toCareSummaryDTO), nextCursor: page.nextCursor });
  } catch (error) {
    return toErrorResponse(error);
  }
}
