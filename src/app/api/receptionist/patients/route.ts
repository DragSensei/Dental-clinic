import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/authz";
import { getReceptionistPatients } from "@/lib/clinic-db";
import { paginationQuerySchema, receptionistPatientsQuerySchema } from "@/lib/clinic-schemas";
import { getSearchParams, toErrorResponse } from "@/lib/http";

export async function GET(request: NextRequest) {
  try {
    // Require receptionist or admin role before querying patient directory.
    await requireRole(request, ["receptionist", "admin"]);

    const searchParams = getSearchParams(request);
    const query = receptionistPatientsQuerySchema.parse({
      q: searchParams.get("q") || undefined,
    });
    const pagination = paginationQuerySchema.parse({
      limit: searchParams.get("limit") ?? undefined,
      cursor: searchParams.get("cursor") ?? undefined,
    });

    const data = await getReceptionistPatients(query.q, pagination);
    return NextResponse.json({
      patients: data.patients,
      nextCursor: data.nextCursor,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
