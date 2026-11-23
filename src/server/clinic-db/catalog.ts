import prisma from "@/lib/prisma";
import { DEFAULT_ATTENDANCE_CONFIRM_WINDOW_HOURS } from "@/lib/clinic-time";
import { ACTIVE_APPOINTMENT_STATUSES } from "@/lib/appointment-transitions";
import { ClinicError } from "@/lib/clinic-errors";
import { minutes } from "@/server/clinic-db/shared";

// 1. Health check
export async function checkDatabaseHealth() {
  try {
    const serviceCount = await prisma.service.count();
    return { status: "healthy", database: "connected", serviceCount };
  } catch (err) {
    console.error("Database health check error:", err);
    return { status: "unhealthy", database: "disconnected" };
  }
}

// 2. Working hours, Settings, Catalog & Accounts
export async function getClinicWorkingHours() {
  return await prisma.clinicWorkingHours.findMany({
    take: 7,
    orderBy: { dayOfWeek: "asc" },
  });
}

export async function updateClinicWorkingHours(
  items: Array<{
    dayOfWeek: number;
    isClosed: boolean;
    startTime: string;
    endTime: string;
    slotIntervalMinutes?: number;
  }>
) {
  return await prisma.$transaction(
    items.map((item) =>
      prisma.clinicWorkingHours.upsert({
        where: { dayOfWeek: item.dayOfWeek },
        update: {
          isClosed: item.isClosed,
          startTime: item.startTime,
          endTime: item.endTime,
          slotIntervalMinutes: item.slotIntervalMinutes ?? 45,
        },
        create: {
          dayOfWeek: item.dayOfWeek,
          isClosed: item.isClosed,
          startTime: item.startTime,
          endTime: item.endTime,
          slotIntervalMinutes: item.slotIntervalMinutes ?? 45,
        },
      })
    )
  );
}

export async function getClinicSettings(): Promise<{ attendanceConfirmWindowHours: number }> {
  const row = await prisma.clinicSettings.findUnique({ where: { id: "default" } });
  return {
    attendanceConfirmWindowHours:
      row?.attendanceConfirmWindowHours ?? DEFAULT_ATTENDANCE_CONFIRM_WINDOW_HOURS,
  };
}

export async function updateClinicSettings(input: {
  attendanceConfirmWindowHours: number;
}): Promise<{ attendanceConfirmWindowHours: number }> {
  const row = await prisma.clinicSettings.upsert({
    where: { id: "default" },
    update: { attendanceConfirmWindowHours: input.attendanceConfirmWindowHours },
    create: {
      id: "default",
      attendanceConfirmWindowHours: input.attendanceConfirmWindowHours,
    },
  });
  return { attendanceConfirmWindowHours: row.attendanceConfirmWindowHours };
}

export async function getServices() {
  return await prisma.service.findMany({
    take: 100,
    orderBy: { createdAt: "asc" },
  });
}

export async function createService(input: {
  id?: string;
  title?: string;
  titleAr?: string | null;
  description?: string;
  descriptionAr?: string | null;
  defaultLocale?: "bilingual" | "en" | "ar";
  durationMinutes: number;
  category: string;
  image: string;
  overview?: string | null;
  overviewAr?: string | null;
  procedure?: string | null;
  procedureAr?: string | null;
  benefits?: string | null;
  benefitsAr?: string | null;
  aftercare?: string | null;
  aftercareAr?: string | null;
}) {
  const defaultLocale = input.defaultLocale ?? "bilingual";
  const rawTitle = (input.title ?? "").trim();
  const rawTitleAr = (input.titleAr ?? "").trim();
  const rawDescription = (input.description ?? "").trim();
  const rawDescriptionAr = (input.descriptionAr ?? "").trim();

  const title = defaultLocale === "ar" ? rawTitleAr || rawTitle : rawTitle;
  const description = defaultLocale === "ar" ? rawDescriptionAr || rawDescription : rawDescription;
  const titleAr = defaultLocale === "en" ? null : rawTitleAr || (defaultLocale === "ar" ? title : null);
  const descriptionAr =
    defaultLocale === "en" ? null : rawDescriptionAr || (defaultLocale === "ar" ? description : null);

  const durationMinutes = Number(input.durationMinutes);
  if (!title || !description || !Number.isInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 180) {
    throw new ClinicError("invalid_service");
  }
  return await prisma.service.create({
    data: {
      id: input.id?.trim() || undefined,
      title,
      titleAr,
      description,
      descriptionAr,
      defaultLocale,
      durationMinutes,
      category: input.category.trim() || "Preventive Care",
      image: input.image.trim(),
      overview: defaultLocale === "ar" ? input.overviewAr ?? input.overview ?? null : input.overview ?? null,
      overviewAr: defaultLocale === "en" ? null : input.overviewAr ?? null,
      procedure: defaultLocale === "ar" ? input.procedureAr ?? input.procedure ?? null : input.procedure ?? null,
      procedureAr: defaultLocale === "en" ? null : input.procedureAr ?? null,
      benefits: defaultLocale === "ar" ? input.benefitsAr ?? input.benefits ?? null : input.benefits ?? null,
      benefitsAr: defaultLocale === "en" ? null : input.benefitsAr ?? null,
      aftercare: defaultLocale === "ar" ? input.aftercareAr ?? input.aftercare ?? null : input.aftercare ?? null,
      aftercareAr: defaultLocale === "en" ? null : input.aftercareAr ?? null,
    },
  });
}

export async function updateService(
  id: string,
  input: {
    title?: string;
    titleAr?: string | null;
    description?: string;
    descriptionAr?: string | null;
    defaultLocale?: "bilingual" | "en" | "ar";
    durationMinutes?: number;
    category?: string;
    image?: string;
    overview?: string | null;
    overviewAr?: string | null;
    procedure?: string | null;
    procedureAr?: string | null;
    benefits?: string | null;
    benefitsAr?: string | null;
    aftercare?: string | null;
    aftercareAr?: string | null;
  }
) {
  const existing = await prisma.service.findUnique({ where: { id } });
  if (!existing) throw new ClinicError("service_not_found");

  const nextLocale =
    input.defaultLocale ??
    (existing.defaultLocale === "en" || existing.defaultLocale === "ar" ? existing.defaultLocale : "bilingual");

  const resolvedTitleAr =
    nextLocale === "en"
      ? null
      : input.titleAr !== undefined
      ? input.titleAr?.trim() || null
      : existing.titleAr;
  const resolvedDescriptionAr =
    nextLocale === "en"
      ? null
      : input.descriptionAr !== undefined
      ? input.descriptionAr?.trim() || null
      : existing.descriptionAr;

  const nextTitle =
    nextLocale === "ar"
      ? (resolvedTitleAr || input.title || existing.title).trim()
      : (input.title ?? existing.title).trim();
  const nextDescription =
    nextLocale === "ar"
      ? (resolvedDescriptionAr || input.description || existing.description).trim()
      : (input.description ?? existing.description).trim();

  const nextDuration = input.durationMinutes ?? existing.durationMinutes;
  if (
    !nextTitle ||
    !nextDescription ||
    (nextLocale === "ar" && (!resolvedTitleAr || !resolvedDescriptionAr)) ||
    !Number.isInteger(nextDuration) ||
    nextDuration < 15 ||
    nextDuration > 180
  ) {
    throw new ClinicError("invalid_service");
  }

  // Duration overlap check with existing active appointments
  if (existing.durationMinutes !== nextDuration) {
    const affected = await prisma.appointment.findMany({
      where: { serviceId: id, status: { in: [...ACTIVE_APPOINTMENT_STATUSES] } },
      include: { service: true },
      take: 100,
    });
    if (affected.length > 0) {
      const doctorIds = [...new Set(affected.map((a) => a.doctorId))];
      const dates = [...new Set(affected.map((a) => a.date))];
      const allDoctorAppointments = await prisma.appointment.findMany({
        where: {
          doctorId: { in: doctorIds },
          date: { in: dates },
          status: { in: [...ACTIVE_APPOINTMENT_STATUSES] },
        },
        include: { service: true },
        take: 500,
      });

      for (const app of affected) {
        const start = minutes(app.time);
        const end = start + nextDuration;
        const otherApps = allDoctorAppointments.filter(
          (o) => o.id !== app.id && o.doctorId === app.doctorId && o.date === app.date
        );
        const conflict = otherApps.some((other) => {
          const otherStart = minutes(other.time);
          const otherDuration =
            other.serviceId === id ? nextDuration : other.durationMinutes || other.service.durationMinutes;
          const otherEnd = otherStart + otherDuration;
          return start < otherEnd && otherStart < end;
        });
        if (conflict) throw new ClinicError("duration_overlap");
      }
    }
  }

  const nextOverviewAr =
    nextLocale === "en" ? null : input.overviewAr !== undefined ? input.overviewAr : existing.overviewAr;
  const nextProcedureAr =
    nextLocale === "en" ? null : input.procedureAr !== undefined ? input.procedureAr : existing.procedureAr;
  const nextBenefitsAr =
    nextLocale === "en" ? null : input.benefitsAr !== undefined ? input.benefitsAr : existing.benefitsAr;
  const nextAftercareAr =
    nextLocale === "en" ? null : input.aftercareAr !== undefined ? input.aftercareAr : existing.aftercareAr;

  const nextOverview =
    nextLocale === "ar"
      ? nextOverviewAr ?? null
      : input.overview !== undefined
      ? input.overview
      : existing.overview;
  const nextProcedure =
    nextLocale === "ar"
      ? nextProcedureAr ?? null
      : input.procedure !== undefined
      ? input.procedure
      : existing.procedure;
  const nextBenefits =
    nextLocale === "ar"
      ? nextBenefitsAr ?? null
      : input.benefits !== undefined
      ? input.benefits
      : existing.benefits;
  const nextAftercare =
    nextLocale === "ar"
      ? nextAftercareAr ?? null
      : input.aftercare !== undefined
      ? input.aftercare
      : existing.aftercare;

  return await prisma.service.update({
    where: { id },
    data: {
      title: nextTitle,
      titleAr: resolvedTitleAr,
      description: nextDescription,
      descriptionAr: resolvedDescriptionAr,
      defaultLocale: nextLocale,
      durationMinutes: nextDuration,
      category: input.category?.trim() || existing.category,
      image: input.image?.trim() || existing.image,
      overview: nextOverview,
      overviewAr: nextOverviewAr,
      procedure: nextProcedure,
      procedureAr: nextProcedureAr,
      benefits: nextBenefits,
      benefitsAr: nextBenefitsAr,
      aftercare: nextAftercare,
      aftercareAr: nextAftercareAr,
    },
  });
}

export async function getDoctors() {
  const doctors = await prisma.doctor.findMany({
    include: {
      services: { select: { serviceId: true } },
      workingHours: true,
    },
    take: 100,
    orderBy: { createdAt: "asc" },
  });
  return doctors.map((d) => ({
    id: d.id,
    name: d.name,
    specialty: d.specialty,
    bio: d.bio,
    image: d.image,
    credentials: d.credentials,
    experienceBadge: d.experienceBadge,
    experienceSummary: d.experienceSummary,
    languages: d.languages,
    comfortFocus: d.comfortFocus,
    status: d.status,
    userId: d.userId,
    serviceIds: d.services.map((s) => s.serviceId),
    workingHours: d.workingHours,
  }));
}

export async function updateDoctor(
  id: string,
  input: {
    name?: string;
    specialty?: string;
    bio?: string;
    image?: string | null;
    credentials?: string | null;
    experienceBadge?: string | null;
    experienceSummary?: string | null;
    languages?: string | null;
    comfortFocus?: string | null;
    serviceIds?: string[];
    status?: string;
  }
) {
  const existing = await prisma.doctor.findUnique({
    where: { id },
    include: { services: true },
  });
  if (!existing) throw new ClinicError("doctor_not_found");

  const nextServiceIds = input.serviceIds ?? existing.services.map((s) => s.serviceId);
  if (nextServiceIds.length > 0) {
    const services = await prisma.service.findMany({
      where: { id: { in: nextServiceIds } },
      take: 100,
    });
    if (services.length !== nextServiceIds.length) {
      throw new ClinicError("invalid_reference");
    }
  }

  // Active appointment guard: doctor cannot remove a service for which they have active appointments
  const activeBlocked = await prisma.appointment.findFirst({
    where: {
      doctorId: id,
      status: { in: [...ACTIVE_APPOINTMENT_STATUSES] },
      serviceId: { notIn: nextServiceIds },
    },
  });
  if (activeBlocked) {
    throw new ClinicError("doctor_service_blocked");
  }

  const pickNullableField = (incoming: string | null | undefined, current: string | null) =>
    incoming !== undefined ? incoming?.trim() || null : current;

  return await prisma.$transaction(async (tx) => {
    await tx.doctorService.deleteMany({ where: { doctorId: id } });
    if (nextServiceIds.length > 0) {
      await tx.doctorService.createMany({
        data: nextServiceIds.map((serviceId) => ({ doctorId: id, serviceId })),
      });
    }
    return await tx.doctor.update({
      where: { id },
      data: {
        name: (input.name ?? existing.name).trim(),
        specialty: (input.specialty ?? existing.specialty).trim(),
        bio: (input.bio ?? existing.bio).trim(),
        image: pickNullableField(input.image, existing.image),
        credentials: pickNullableField(input.credentials, existing.credentials),
        experienceBadge: pickNullableField(input.experienceBadge, existing.experienceBadge),
        experienceSummary: pickNullableField(input.experienceSummary, existing.experienceSummary),
        languages: pickNullableField(input.languages, existing.languages),
        comfortFocus: pickNullableField(input.comfortFocus, existing.comfortFocus),
        status: input.status || existing.status,
      },
      include: { services: true, workingHours: true },
    });
  });
}

// 8. Accounts & Users
export async function getAccounts() {
  const users = await prisma.user.findMany({
    include: { doctorProfile: { include: { services: true } } },
    take: 200,
    orderBy: { createdAt: "desc" },
  });
  return users.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone || "",
    role: u.role,
    status: u.status,
    specialty: u.doctorProfile?.specialty,
    bio: u.doctorProfile?.bio,
    serviceIds: u.doctorProfile?.services.map((s) => s.serviceId) || [],
    createdAt: u.createdAt.toISOString().slice(0, 10),
  }));
}
