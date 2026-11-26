import { NextRequest, NextResponse } from "next/server";
import { getVisitCareSummaries } from "@/lib/clinic-db";
import { requireSession, resolvePatientEmail } from "@/lib/authz";
import { getSearchParams, toErrorResponse } from "@/lib/http";
import { toCareSummaryDTO } from "@/lib/clinic-mappers";

export async function GET(request: Request | NextRequest) {
  try {
    // Require active session and patient ownership before returning care summaries.
    const user = await requireSession(request);
    const searchParams = getSearchParams(request);
    const email = resolvePatientEmail(user, searchParams.get("email"));

    const careSummaries = await getVisitCareSummaries(email);
    return NextResponse.json({ careSummaries: careSummaries.map(toCareSummaryDTO) });
  } catch (error) {
    return toErrorResponse(error);
  }
}
