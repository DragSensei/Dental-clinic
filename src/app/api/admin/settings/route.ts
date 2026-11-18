import { NextRequest, NextResponse } from "next/server";
import { getClinicSettings, updateClinicSettings } from "@/lib/clinic-db";
import { requireRole } from "@/lib/authz";
import { toErrorResponse } from "@/lib/http";
import { clinicSettingsSchema } from "@/lib/clinic-schemas";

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
    await requireRole(request, ["admin"]);
    const body = await request.json();
    const parsed = clinicSettingsSchema.parse(body);
    const settings = await updateClinicSettings(parsed);
    return NextResponse.json({ settings });
  } catch (error) {
    return toErrorResponse(error);
  }
}
