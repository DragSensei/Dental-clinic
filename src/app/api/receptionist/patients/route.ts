import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/authz";
import { getReceptionistPatients } from "@/lib/clinic-db";
import { receptionistPatientsQuerySchema } from "@/lib/clinic-schemas";
import { toErrorResponse } from "@/lib/http";

export async function GET(request: NextRequest) {
  try {
    await requireRole(request, ["receptionist", "admin"]);

    const searchParams =
      request.nextUrl?.searchParams ?? new URL(request.url).searchParams;
    const query = receptionistPatientsQuerySchema.parse({
      q: searchParams.get("q") || undefined,
    });

    const data = await getReceptionistPatients(query.q);
    return NextResponse.json({ patients: data.patients });
  } catch (err) {
    return toErrorResponse(err);
  }
}
