import { NextRequest, NextResponse } from "next/server";
import { getClinicSettings, updateClinicSettings } from "@/lib/clinic-db";
import { requireRole } from "@/lib/authz";
import { readJsonBody, toErrorResponse } from "@/lib/http";
import { clinicSettingsSchema } from "@/lib/clinic-schemas";
import { invalidateClinicCatalogCache } from "@/server/public-cache";

export async function GET(request: NextRequest) {
  try {
    await requireRole(request, ["admin"]);
    const settings = await getClinicSettings();
    return NextResponse.json({ settings });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    // Require admin role before reading request body.
    await requireRole(request, ["admin"]);
    const body = await readJsonBody(request);
    const parsed = clinicSettingsSchema.parse(body);
    const settings = await updateClinicSettings(parsed);
    invalidateClinicCatalogCache();
    return NextResponse.json({ settings });
  } catch (error) {
    return toErrorResponse(error);
  }
}
