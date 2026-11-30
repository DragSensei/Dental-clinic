import { cache } from "react";
import {
  doctors as mockDoctors,
  services as mockServices,
  type Doctor,
  type Service,
} from "@/data/mock/catalog";
import { getClinicSettings, getClinicWorkingHours, getDoctors, getServices } from "@/lib/clinic-db";
import { toDoctorDTO, toServiceDTO } from "@/lib/clinic-mappers";
import prisma from "@/lib/prisma";
import { getCachedClinicCatalog } from "@/server/public-cache";

type Selection = { doctorId?: string; serviceId?: string };

async function readServices(id?: string): Promise<Service[]> {
  if (id === undefined) return (await getServices()).map(toServiceDTO);
  const row = await prisma.service.findUnique({ where: { id } });
  return row ? [toServiceDTO(row)] : [];
}

async function readDoctors(id?: string): Promise<Doctor[]> {
  if (id === undefined) return (await getDoctors()).map(toDoctorDTO);
  const row = await prisma.doctor.findUnique({
    where: { id },
    include: { services: { select: { serviceId: true } }, workingHours: true },
  });
  return row ? [toDoctorDTO(row)] : [];
}

async function readCatalog({ doctorId, serviceId }: Selection = {}) {
  const [doctors, services] = await Promise.all([readDoctors(doctorId), readServices(serviceId)]);
  return { doctors, services };
}

export async function loadPublicClinicCatalog() {
  return getCachedClinicCatalog(async () => {
    const [catalog, workingHours, settings] = await Promise.all([
      readCatalog(),
      getClinicWorkingHours(),
      getClinicSettings(),
    ]);
    return { ...catalog, workingHours, settings };
  });
}

export async function loadPublicCatalog({ doctorId, serviceId }: Selection = {}): Promise<{
  doctors: readonly Doctor[];
  services: readonly Service[];
}> {
  const fallbackDoctors = doctorId === undefined ? mockDoctors : mockDoctors.filter((row) => row.id === doctorId);
  const fallbackServices = serviceId === undefined ? mockServices : mockServices.filter((row) => row.id === serviceId);
  try {
    const { doctors, services } = await readCatalog({ doctorId, serviceId });
    // A missing ID in a live catalog is different from an empty catalog.
    const [hasLiveDoctors, hasLiveServices] = await Promise.all([
      doctorId !== undefined && doctors.length === 0 && fallbackDoctors.length > 0
        ? prisma.doctor.findFirst({ select: { id: true } })
        : null,
      serviceId !== undefined && services.length === 0 && fallbackServices.length > 0
        ? prisma.service.findFirst({ select: { id: true } })
        : null,
    ]);
    return {
      doctors: doctors.length || hasLiveDoctors ? doctors : fallbackDoctors,
      services: services.length || hasLiveServices ? services : fallbackServices,
    };
  } catch (err) {
    console.warn("[public-catalog] falling back to static catalog:", err);
    return { doctors: fallbackDoctors, services: fallbackServices };
  }
}

export const findPublicDoctorById = cache(async (id: string): Promise<{
  doctor: Doctor | null;
  services: readonly Service[];
}> => {
  const { doctors, services } = await loadPublicCatalog({ doctorId: id });
  return { doctor: doctors[0] ?? null, services };
});

export const findPublicServiceById = cache(async (id: string): Promise<{
  service: Service | null;
  doctors: readonly Doctor[];
}> => {
  const { doctors, services } = await loadPublicCatalog({ serviceId: id });
  return { service: services[0] ?? null, doctors };
});
