import {
  doctors as mockDoctors,
  services as mockServices,
  type Doctor,
  type Service,
} from "@/data/mock/catalog";
import { getDoctors, getServices } from "@/lib/clinic-db";
import { toDoctorDTO, toServiceDTO } from "@/lib/clinic-mappers";

export async function loadPublicCatalog(): Promise<{
  doctors: readonly Doctor[];
  services: readonly Service[];
}> {
  try {
    const [dbDoctors, dbServices] = await Promise.all([getDoctors(), getServices()]);
    return {
      doctors: dbDoctors.length ? dbDoctors.map(toDoctorDTO) : mockDoctors,
      services: dbServices.length ? dbServices.map(toServiceDTO) : mockServices,
    };
  } catch (err) {
    console.warn("[public-catalog] falling back to static catalog:", err);
    return { doctors: mockDoctors, services: mockServices };
  }
}

export async function findPublicDoctorById(id: string): Promise<{
  doctor: Doctor | null;
  services: readonly Service[];
}> {
  const catalog = await loadPublicCatalog();
  const doctor = catalog.doctors.find((item) => item.id === id) ?? null;
  return { doctor, services: catalog.services };
}

export async function findPublicServiceById(id: string): Promise<{
  service: Service | null;
  doctors: readonly Doctor[];
}> {
  const catalog = await loadPublicCatalog();
  const service = catalog.services.find((item) => item.id === id) ?? null;
  return { service, doctors: catalog.doctors };
}
