import { NextRequest, NextResponse } from "next/server";
import { HttpError, requireRole } from "@/lib/authz";
import { updateAccount } from "@/lib/clinic-db";
import { toAccountDTO } from "@/lib/clinic-mappers";
import { idParamSchema, updateAccountSchema } from "@/lib/clinic-schemas";
import { readJsonBody, toErrorResponse } from "@/lib/http";
import { invalidateClinicCatalogCache } from "@/server/public-cache";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(request, ["admin"]);
    const { id: rawId } = await params;
    const id = idParamSchema.parse(rawId);
    const body = await readJsonBody(request);
    const parsed = updateAccountSchema.parse(body);

    if (id === session.id && parsed.status === "inactive") {
      throw new HttpError(409, "cannot_deactivate_self");
    }

    const updated = await updateAccount(id, parsed);
    invalidateClinicCatalogCache();
    return NextResponse.json({ account: toAccountDTO(updated) });
  } catch (err: unknown) {
    return toErrorResponse(err);
  }
}
