import { NextRequest, NextResponse } from "next/server";
import { updateDoctor } from "@/lib/clinic-db";
import { requireRole } from "@/lib/authz";
import { readJsonBody, toErrorResponse } from "@/lib/http";
import { idParamSchema, updateDoctorSchema } from "@/lib/clinic-schemas";
import { toDoctorDTO } from "@/lib/clinic-mappers";
import { invalidateClinicCatalogCache } from "@/server/public-cache";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // Require admin role before reading request body.
    await requireRole(request, ["admin"]);
    const { id: rawId } = await params;
    const id = idParamSchema.parse(rawId);
    const body = await readJsonBody(request);
    const parsed = updateDoctorSchema.parse(body);

    const doctor = await updateDoctor(id, parsed);
    invalidateClinicCatalogCache();
    return NextResponse.json({ doctor: toDoctorDTO(doctor) });
  } catch (err: unknown) {
    return toErrorResponse(err);
  }
}
