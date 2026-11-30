import { NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/http";
import { loadPublicClinicCatalog } from "@/server/public-catalog";

export const PUBLIC_ROUTE = "public clinic catalog (services, doctors, working hours) for landing and booking pages";

export async function GET() {
  try {
    return NextResponse.json(await loadPublicClinicCatalog());
  } catch (error) {
    return toErrorResponse(error);
  }
}
