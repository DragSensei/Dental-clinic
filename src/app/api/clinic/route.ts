import { NextResponse } from "next/server";
import { getServices, getDoctors, getClinicWorkingHours, getClinicSettings } from "@/lib/clinic-db";
import { toErrorResponse } from "@/lib/http";
import { toServiceDTO, toDoctorDTO } from "@/lib/clinic-mappers";

export const PUBLIC_ROUTE = "public clinic catalog (services, doctors, working hours) for landing and booking pages";

export async function GET() {
  try {
    const [services, doctors, workingHours, settings] = await Promise.all([
      getServices(),
      getDoctors(),
      getClinicWorkingHours(),
      getClinicSettings(),
    ]);

    return NextResponse.json({
      services: services.map(toServiceDTO),
      doctors: doctors.map(toDoctorDTO),
      workingHours,
      settings,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
