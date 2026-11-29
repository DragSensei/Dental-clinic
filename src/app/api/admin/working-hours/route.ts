import { NextRequest, NextResponse } from "next/server";
import {
  getClinicWorkingHours,
  updateClinicWorkingHours,
} from "@/lib/clinic-db";
import { requireRole } from "@/lib/authz";
import { readJsonBody, toErrorResponse } from "@/lib/http";
import { workingHoursBodySchema } from "@/lib/clinic-schemas";
import { invalidateClinicCatalogCache } from "@/server/public-cache";

export async function GET(request: NextRequest) {
  try {
    await requireRole(request, ["admin"]);
    const workingHours = await getClinicWorkingHours();
    return NextResponse.json({ workingHours });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    // Require admin role before reading request body.
    await requireRole(request, ["admin"]);
    const body = await readJsonBody(request);
    const items = workingHoursBodySchema.parse(body);

    const workingHours = await updateClinicWorkingHours(items);
    invalidateClinicCatalogCache();
    return NextResponse.json({ workingHours });
  } catch (err: unknown) {
    return toErrorResponse(err);
  }
}
