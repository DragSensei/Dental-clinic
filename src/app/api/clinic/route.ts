import { NextResponse } from "next/server";
import { getServices, getDoctors, getClinicWorkingHours, getClinicSettings } from "@/lib/clinic-db";
import { toErrorResponse } from "@/lib/http";
import { toServiceDTO, toDoctorDTO } from "@/lib/clinic-mappers";
import { getCachedClinicCatalog } from "@/server/public-cache";

export const PUBLIC_ROUTE = "public clinic catalog (services, doctors, working hours) for landing and booking pages";

export async function GET() {
  try {
    const payload = await getCachedClinicCatalog(async () => {
      const [services, doctors, workingHours, settings] = await Promise.all([
        getServices(),
        getDoctors(),
        getClinicWorkingHours(),
        getClinicSettings(),
      ]);

      return {
        services: services.map(toServiceDTO),
        doctors: doctors.map(toDoctorDTO),
        workingHours,
        settings,
      };
    });

    return NextResponse.json(payload);
  } catch (error) {
    return toErrorResponse(error);
  }
}
