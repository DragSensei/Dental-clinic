import prisma from "@/lib/prisma";
import {
  clinicInstant,
  hoursUntil,
  CANCEL_WINDOW_HOURS,
  DEFAULT_ATTENDANCE_CONFIRM_WINDOW_HOURS,
} from "@/lib/clinic-time";
import { assertDoctorPatientRelation, type Role } from "@/lib/authz";
import {
  ACTIVE_APPOINTMENT_STATUSES,
  resolveAppointmentTransition,
  type AppointmentStatus,
} from "@/lib/appointment-transitions";
import {
  ClinicError,
  ClinicForbiddenError,
  type ClinicErrorCode,
} from "@/lib/clinic-errors";
import { fdiToothLabels } from "@/data/mock/catalog";

export { ClinicError, ClinicForbiddenError, type ClinicErrorCode };

const slotStarts = ["09:00", "09:45", "10:30", "11:15", "13:00", "13:45", "14:30", "15:15", "16:00"];

export const minutes = (time: string) => {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
};

const toUtcDate = (date: Date) => date.toISOString().slice(0, 10);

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

// 2. Working hours & Catalog
export async function getClinicWorkingHours() {
  return await prisma.clinicWorkingHours.findMany({
    take: 7,
    orderBy: { dayOfWeek: "asc" },
  });
}

export async function updateClinicWorkingHours(
  items: Array<{ dayOfWeek: number; isClosed: boolean; startTime: string; endTime: string; slotIntervalMinutes?: number }>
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

// 3. Availability & Scheduling Engine
function computeOpenDates(
  doctorWorkingHours: Array<{ dayOfWeek: number; isOff: boolean }>,
  clinicHours: Array<{ dayOfWeek: number; isClosed: boolean }>,
  maxDaysAhead = 21,
  limit = 10
): string[] {
  const closedDays = new Set(clinicHours.filter((h) => h.isClosed).map((h) => h.dayOfWeek));
  // Default Friday closed if no records
  if (clinicHours.length === 0) closedDays.add(5);

  const dates: string[] = [];
  const cursor = new Date();
  cursor.setUTCHours(0, 0, 0, 0);

  for (let offset = 1; offset <= maxDaysAhead && dates.length < limit; offset += 1) {
    const day = new Date(cursor);
    day.setUTCDate(cursor.getUTCDate() + offset);
    const dayOfWeek = day.getUTCDay();

    // Check clinic and doctor day off
    if (closedDays.has(dayOfWeek)) continue;
    const docDay = doctorWorkingHours.find((h) => h.dayOfWeek === dayOfWeek);
    if (docDay?.isOff) continue;

    dates.push(toUtcDate(day));
  }
  return dates;
}

export async function getAvailableDates(
  serviceId: string,
  doctorId: string,
  options?: { maxDaysAhead?: number; limit?: number }
): Promise<string[]> {
  const [doctor, service, clinicHours] = await Promise.all([
    prisma.doctor.findUnique({
      where: { id: doctorId },
      include: { services: true, workingHours: true },
    }),
    prisma.service.findUnique({ where: { id: serviceId } }),
    prisma.clinicWorkingHours.findMany({ take: 7 }),
  ]);
  if (
    !service ||
    !doctor ||
    doctor.status === "inactive" ||
    !doctor.services.some((s) => s.serviceId === serviceId)
  ) {
    return [];
  }

  return computeOpenDates(
    doctor.workingHours,
    clinicHours,
    options?.maxDaysAhead ?? 21,
    options?.limit ?? 10
  );
}

export async function getAvailableSlots(
  serviceId: string,
  doctorId: string,
  date: string,
  excludeId?: string,
  options?: { maxDaysAhead?: number }
): Promise<string[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];

  const maxDaysAhead = options?.maxDaysAhead ?? 21;
  const cursor = new Date();
  cursor.setUTCHours(0, 0, 0, 0);
  const targetMs = Date.parse(`${date}T00:00:00Z`);
  const diffDays = Math.round((targetMs - cursor.getTime()) / 86_400_000);
  if (diffDays < 1 || diffDays > maxDaysAhead) return [];

  const dayOfWeek = new Date(targetMs).getUTCDay();
  const [doctor, service, clinicHours, active] = await Promise.all([
    prisma.doctor.findUnique({
      where: { id: doctorId },
      include: { services: true, workingHours: true },
    }),
    prisma.service.findUnique({ where: { id: serviceId } }),
    prisma.clinicWorkingHours.findMany({ take: 7 }),
    prisma.appointment.findMany({
      where: {
        doctorId,
        date,
        status: { in: [...ACTIVE_APPOINTMENT_STATUSES] },
        id: excludeId ? { not: excludeId } : undefined,
      },
      take: 100,
    }),
  ]);
  if (
    !service ||
    !doctor ||
    doctor.status === "inactive" ||
    !doctor.services.some((s) => s.serviceId === serviceId)
  ) {
    return [];
  }

  const closedDays = new Set(clinicHours.filter((h) => h.isClosed).map((h) => h.dayOfWeek));
  if (clinicHours.length === 0) closedDays.add(5);
  if (closedDays.has(dayOfWeek)) return [];

  const docDay = doctor.workingHours.find((h) => h.dayOfWeek === dayOfWeek);
  const clinicDay = clinicHours.find((h) => h.dayOfWeek === dayOfWeek);
  if (docDay?.isOff || clinicDay?.isClosed) return [];

  const startBound = minutes(docDay?.startTime || clinicDay?.startTime || "09:00");
  const endBound = minutes(docDay?.endTime || clinicDay?.endTime || "16:45");
  const slotStep = Math.min(service.durationMinutes, 45);
  const now = Date.now();

  return slotStarts.filter((time) => {
    // Reject slots in the past even if today
    if (clinicInstant(date, time) <= now) {
      return false;
    }
    const start = minutes(time);
    if (start < startBound || start + slotStep > endBound) {
      return false;
    }
    const end = start + service.durationMinutes;
    return !active.some((item) => {
      const otherStart = minutes(item.time);
      const otherEnd = otherStart + (item.durationMinutes || 45);
      return start < otherEnd && otherStart < end;
    });
  });
}

// 4. Appointment Booking, Cancellation & Rescheduling
export async function bookAppointment(
  input: {
    serviceId: string;
    doctorId: string;
    date: string;
    time: string;
    patientName: string;
    email: string;
    phone: string;
    note?: string;
    reasonCategory?: string;
  },
  options?: { maxDaysAhead?: number }
) {
  const patientName = input.patientName.trim();
  const email = input.email.trim().toLowerCase();
  const phone = input.phone.trim();
  if (!patientName || !/^\S+@\S+\.\S+$/.test(email) || !phone) {
    throw new ClinicError("invalid_contact");
  }

  // 1. Server-side slot validation
  const available = await getAvailableSlots(
    input.serviceId,
    input.doctorId,
    input.date,
    undefined,
    options
  );
  if (!available.includes(input.time)) {
    throw new ClinicError("slot_unavailable");
  }

  // 2. Concurrency: per-doctor-per-day advisory lock inside transaction
  return await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.doctorId} || ':' || ${input.date}))`;

    const service = await tx.service.findUnique({
      where: { id: input.serviceId },
    });
    if (!service) {
      throw new ClinicError("service_clinician_mismatch");
    }

    // Re-run the overlap query with tx
    const active = await tx.appointment.findMany({
      where: {
        doctorId: input.doctorId,
        date: input.date,
        status: { in: [...ACTIVE_APPOINTMENT_STATUSES] },
      },
      take: 100,
    });

    const start = minutes(input.time);
    const end = start + service.durationMinutes;
    const hasConflict = active.some((item) => {
      const otherStart = minutes(item.time);
      const otherEnd = otherStart + (item.durationMinutes || 45);
      return start < otherEnd && otherStart < end;
    });
    if (hasConflict) {
      throw new ClinicError("slot_unavailable");
    }

    return await tx.appointment.create({
      data: {
        serviceId: input.serviceId,
        doctorId: input.doctorId,
        date: input.date,
        time: input.time,
        durationMinutes: service.durationMinutes,
        patientName,
        email,
        phone,
        note: input.note?.trim(),
        reasonCategory: input.reasonCategory,
        status: "confirmed",
      },
      include: { service: true, doctor: true },
    });
  });
}

export function canCancelAppointment(dateStr: string, timeStr: string): { allowed: boolean; hoursRemaining: number } {
  try {
    const remaining = hoursUntil(dateStr, timeStr);
    return {
      allowed: remaining >= CANCEL_WINDOW_HOURS,
      hoursRemaining: Math.max(0, Math.floor(remaining)),
    };
  } catch {
    return { allowed: false, hoursRemaining: 0 };
  }
}

export async function cancelAppointment(
  id: string,
  actor: boolean | Role = false,
  ownerEmail?: string
) {
  const role: Role = actor === true ? "admin" : actor === false ? "patient" : actor;
  const staff = role !== "patient";

  const appointment = await prisma.appointment.findUnique({ where: { id } });
  if (!appointment) throw new ClinicError("appointment_not_found");
  if (!staff && ownerEmail && appointment.email.toLowerCase() !== ownerEmail.toLowerCase()) {
    throw new ClinicError("appointment_not_found");
  }

  if (staff) {
    const transition = resolveAppointmentTransition({
      role,
      currentStatus: appointment.status,
      nextStatus: "cancelled",
    });
    const updated = await prisma.appointment.updateMany({
      where: { id, status: appointment.status },
      data: { status: transition.status },
    });
    if (updated.count === 0) {
      throw new ClinicError("invalid_transition");
    }
    return (await prisma.appointment.findUnique({
      where: { id },
      include: { service: true, doctor: true },
    }))!;
  }

  if (appointment.status !== "confirmed") {
    throw new ClinicError("invalid_transition");
  }

  const remaining = hoursUntil(appointment.date, appointment.time);
  if (remaining <= 0) {
    throw new ClinicError("invalid_transition");
  }

  if (remaining < CANCEL_WINDOW_HOURS) {
    throw new ClinicError("cancellation_window");
  }

  const updated = await prisma.appointment.updateMany({
    where: { id, status: "confirmed" },
    data: { status: "cancelled" },
  });
  if (updated.count === 0) {
    throw new ClinicError("invalid_transition");
  }
  return (await prisma.appointment.findUnique({
    where: { id },
    include: { service: true, doctor: true },
  }))!;
}

export async function rescheduleAppointment(
  id: string,
  date: string,
  time: string,
  isStaff: boolean = false,
  ownerEmail?: string
) {
  const appointment = await prisma.appointment.findUnique({
    where: { id },
  });
  if (!appointment) throw new ClinicError("appointment_not_found");
  if (!isStaff && ownerEmail && appointment.email.toLowerCase() !== ownerEmail.toLowerCase()) {
    throw new ClinicError("appointment_not_found");
  }

  if (appointment.status !== "confirmed") {
    throw new ClinicError("invalid_transition");
  }

  if (!isStaff) {
    const remainingOld = hoursUntil(appointment.date, appointment.time);
    if (remainingOld <= 0) {
      throw new ClinicError("invalid_transition");
    }
    if (remainingOld < CANCEL_WINDOW_HOURS) {
      throw new ClinicError("cancellation_window");
    }
  }

  // Target slot availability check
  const available = await getAvailableSlots(appointment.serviceId, appointment.doctorId, date, id);
  if (!available.includes(time)) {
    throw new ClinicError("slot_unavailable");
  }

  return await prisma.$transaction(async (tx) => {
    // Acquire locks in sorted order to avoid deadlock
    const lockKeys = Array.from(
      new Set([`${appointment.doctorId}:${appointment.date}`, `${appointment.doctorId}:${date}`])
    ).sort();

    for (const key of lockKeys) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
    }

    const current = await tx.appointment.findUnique({ where: { id } });
    if (!current || current.status !== "confirmed") {
      throw new ClinicError("invalid_transition");
    }

    const service = await tx.service.findUnique({ where: { id: current.serviceId } });
    const duration = current.durationMinutes || service?.durationMinutes || 45;

    const active = await tx.appointment.findMany({
      where: {
        doctorId: current.doctorId,
        date,
        status: { in: [...ACTIVE_APPOINTMENT_STATUSES] },
        id: { not: id },
      },
      take: 100,
    });

    const start = minutes(time);
    const end = start + duration;
    const hasConflict = active.some((item) => {
      const otherStart = minutes(item.time);
      const otherEnd = otherStart + (item.durationMinutes || 45);
      return start < otherEnd && otherStart < end;
    });
    if (hasConflict) {
      throw new ClinicError("slot_unavailable");
    }

    return await tx.appointment.update({
      where: { id },
      data: { date, time },
      include: { service: true, doctor: true },
    });
  });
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

export async function confirmAppointmentAttendance(
  id: string,
  caller?: { email: string; isStaff: boolean }
) {
  const appointment = await prisma.appointment.findUnique({ where: { id } });
  if (!appointment) throw new ClinicError("appointment_not_found");
  if (caller && !caller.isStaff && appointment.email.toLowerCase() !== caller.email.toLowerCase()) {
    throw new ClinicError("appointment_not_found");
  }

  if (appointment.status !== "confirmed") {
    throw new ClinicError("invalid_transition");
  }

  const remaining = hoursUntil(appointment.date, appointment.time);
  if (remaining <= 0) {
    throw new ClinicError("invalid_transition");
  }

  if (appointment.attendanceConfirmed) {
    throw new ClinicError("invalid_transition");
  }

  if (!caller?.isStaff) {
    const { attendanceConfirmWindowHours } = await getClinicSettings();
    if (remaining > attendanceConfirmWindowHours) {
      throw new ClinicError("confirmation_window_closed");
    }
  }

  return await prisma.appointment.update({
    where: { id },
    data: { attendanceConfirmed: true, confirmedAt: new Date() },
    include: { service: true, doctor: true },
  });
}

export async function getAppointments(filter?: {
  email?: string;
  doctorId?: string;
  date?: string;
  fromDate?: string;
  toDate?: string;
  status?: string;
  take?: number;
}) {
  const dateFilter = filter?.date
    ? filter.date
    : filter?.fromDate || filter?.toDate
    ? {
        gte: filter?.fromDate,
        lte: filter?.toDate,
      }
    : undefined;

  const boundedTake = Math.min(Math.max(1, filter?.take ?? 200), 200);

  const rows = await prisma.appointment.findMany({
    where: {
      email: filter?.email ? filter.email.toLowerCase() : undefined,
      doctorId: filter?.doctorId,
      date: dateFilter,
      status: filter?.status,
    },
    include: { service: true, doctor: true },
    take: 200,
    orderBy: [{ date: "asc" }, { time: "asc" }],
  });
  return boundedTake < 200 ? rows.slice(0, boundedTake) : rows;
}

// 5. Patient Portal: Digital Intake & e-Consent
export async function getPatientIntakeForm(email: string) {
  return await prisma.patientIntakeForm.findUnique({
    where: { patientEmail: email.toLowerCase() },
  });
}

export async function upsertPatientIntakeForm(
  email: string,
  input: {
    phone: string;
    emergencyContact: string;
    noChangesVerified?: boolean;
    insuranceEnabled?: boolean;
    insuranceProvider?: string;
    insuranceMemberId?: string;
    conditions: string[];
    allergies: string[];
    medications?: string;
    consentSigned?: boolean;
    signatureDataUrl?: string;
    signedByName?: string;
  }
) {
  const patientEmail = email.toLowerCase();
  return await prisma.patientIntakeForm.upsert({
    where: { patientEmail },
    update: {
      phone: input.phone,
      emergencyContact: input.emergencyContact,
      noChangesVerified: input.noChangesVerified ?? false,
      insuranceEnabled: input.insuranceEnabled ?? false,
      insuranceProvider: input.insuranceProvider,
      insuranceMemberId: input.insuranceMemberId,
      conditions: input.conditions,
      allergies: input.allergies,
      medications: input.medications,
      consentSigned: input.consentSigned ?? false,
      signatureDataUrl: input.signatureDataUrl,
      signedByName: input.signedByName,
      signedAt: input.consentSigned ? new Date() : undefined,
    },
    create: {
      patientEmail,
      phone: input.phone,
      emergencyContact: input.emergencyContact,
      noChangesVerified: input.noChangesVerified ?? false,
      insuranceEnabled: input.insuranceEnabled ?? false,
      insuranceProvider: input.insuranceProvider,
      insuranceMemberId: input.insuranceMemberId,
      conditions: input.conditions,
      allergies: input.allergies,
      medications: input.medications,
      consentSigned: input.consentSigned ?? false,
      signatureDataUrl: input.signatureDataUrl,
      signedByName: input.signedByName,
      signedAt: input.consentSigned ? new Date() : undefined,
    },
  });
}

// 6. Patient Portal: FDI 32-Tooth Treatment Plans
export async function getTreatmentPlan(email: string) {
  return await prisma.treatmentPlan.findUnique({
    where: { patientEmail: email.toLowerCase() },
    include: {
      doctor: true,
      teeth: { orderBy: { toothNumber: "asc" } },
      phases: {
        include: { service: true, scheduledAppointment: true },
        orderBy: { order: "asc" },
      },
    },
  });
}

export async function approveTreatmentPlan(email: string, signatureDataUrl: string, signedByName: string) {
  const patientEmail = email.toLowerCase();
  const existing = await prisma.treatmentPlan.findUnique({ where: { patientEmail } });
  if (!existing) {
    throw new ClinicError("plan_not_found");
  }
  if (existing.status === "approved") {
    throw new ClinicError("already_approved");
  }

  return await prisma.treatmentPlan.update({
    where: { patientEmail },
    data: {
      status: "approved",
      signatureDataUrl,
      signedByName,
      approvedAt: new Date(),
    },
    include: {
      doctor: true,
      teeth: true,
      phases: { include: { service: true } },
    },
  });
}

// 7. Patient Portal: Care Summaries & Invoices
export async function getVisitCareSummaries(email: string) {
  return await prisma.visitCareSummary.findMany({
    where: { patientEmail: email.toLowerCase() },
    include: { doctor: true, service: true, prescriptions: true },
    take: 100,
    orderBy: { visitDate: "desc" },
  });
}

export async function getPatientInvoices(email: string) {
  return await prisma.patientInvoice.findMany({
    where: { patientEmail: email.toLowerCase() },
    include: { doctor: true, items: true },
    take: 100,
    orderBy: { issuedDate: "desc" },
  });
}

export async function payPatientInvoice(invoiceId: string, paymentMethod: string, ownerEmail?: string) {
  const receiptNumber = `REC-${Date.now().toString().slice(-6)}`;
  return await prisma.$transaction(async (tx) => {
    const existing = await tx.patientInvoice.findUnique({ where: { id: invoiceId } });
    if (!existing) {
      throw new ClinicError("invoice_not_found");
    }
    if (ownerEmail && existing.patientEmail.toLowerCase() !== ownerEmail.toLowerCase()) {
      throw new ClinicError("invoice_not_found");
    }
    if (existing.status === "paid") {
      throw new ClinicError("already_paid");
    }
    if (existing.status !== "balance_due") {
      throw new ClinicError("invalid_transition");
    }

    const r = await tx.patientInvoice.updateMany({
      where: {
        id: invoiceId,
        status: "balance_due",
        ...(ownerEmail ? { patientEmail: ownerEmail.toLowerCase() } : {}),
      },
      data: {
        paidAmountEgp: existing.totalFeeEgp,
        balanceEgp: 0,
        status: "paid",
        paymentMethod,
        receiptNumber,
        paidAt: new Date(),
      },
    });

    if (r.count === 0) {
      const latest = await tx.patientInvoice.findUnique({ where: { id: invoiceId } });
      if (latest?.status === "paid") {
        throw new ClinicError("already_paid");
      }
      throw new ClinicError("invalid_transition");
    }

    return await tx.patientInvoice.findUnique({
      where: { id: invoiceId },
      include: { doctor: true, items: true },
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

// ==========================================
// 9. Shared Patient Alert Helper & Lifecycle Transitions
// ==========================================

const BENIGN_ALERT_PATTERN =
  /^(?:none|none reported|none currently|no known allerg(?:y|ies)|.*:\s*no (?:known )?allerg(?:y|ies)|n\/a)$/i;

function filterAlertItems(items: readonly string[]): string[] {
  return items
    .map((item) => item.trim())
    .filter((item) => Boolean(item) && !BENIGN_ALERT_PATTERN.test(item));
}

export type PatientAlertSummary = {
  hasIntake: boolean;
  consentSigned: boolean;
  hasMedicalAlert: boolean;
  conditions: string[];
  allergies: string[];
  medications: string;
};

async function loadPatientAlertsByEmail(
  rawEmails: readonly string[]
): Promise<Record<string, PatientAlertSummary>> {
  const emails = Array.from(
    new Set(rawEmails.map((e) => e.trim().toLowerCase()).filter(Boolean))
  ).slice(0, 200);

  if (emails.length === 0) return {};

  const intakes = await prisma.patientIntakeForm.findMany({
    where: { patientEmail: { in: emails } },
    select: {
      patientEmail: true,
      conditions: true,
      allergies: true,
      medications: true,
      consentSigned: true,
    },
    take: 200,
  });

  const byEmail = new Map(intakes.map((row) => [row.patientEmail.toLowerCase(), row]));
  const result: Record<string, PatientAlertSummary> = {};

  for (const email of emails) {
    const row = byEmail.get(email);
    if (!row) {
      result[email] = {
        hasIntake: false,
        consentSigned: false,
        hasMedicalAlert: false,
        conditions: [],
        allergies: [],
        medications: "",
      };
      continue;
    }
    const conditions = filterAlertItems(row.conditions);
    const allergies = filterAlertItems(row.allergies);
    const meds = row.medications?.trim() ?? "";
    const filteredMed = meds && !BENIGN_ALERT_PATTERN.test(meds) ? meds : "";
    result[email] = {
      hasIntake: true,
      consentSigned: Boolean(row.consentSigned),
      hasMedicalAlert: conditions.length > 0 || allergies.length > 0,
      conditions,
      allergies,
      medications: filteredMed,
    };
  }

  return result;
}

export async function transitionAppointmentStatus({
  appointmentId,
  role,
  doctorId,
  nextStatus,
  now = new Date(),
}: {
  appointmentId: string;
  role: "admin" | "doctor" | "receptionist";
  doctorId?: string;
  nextStatus: AppointmentStatus;
  now?: Date;
}) {
  return await prisma.$transaction(async (tx) => {
    const existing = await tx.appointment.findUnique({
      where: { id: appointmentId },
    });
    if (!existing) {
      throw new ClinicError("appointment_not_found");
    }
    if (role === "doctor" && (!doctorId || existing.doctorId !== doctorId)) {
      throw new ClinicForbiddenError();
    }

    const transition = resolveAppointmentTransition({
      role,
      currentStatus: existing.status,
      nextStatus,
      now,
    });

    const data: {
      status: string;
      checkedInAt?: Date | null;
      startedAt?: Date | null;
      completedAt?: Date | null;
    } = {
      status: transition.status,
    };
    if ("checkedInAt" in transition) data.checkedInAt = transition.checkedInAt;
    if ("startedAt" in transition) data.startedAt = transition.startedAt;
    if ("completedAt" in transition) data.completedAt = transition.completedAt;

    const updated = await tx.appointment.updateMany({
      where: {
        id: appointmentId,
        status: existing.status,
      },
      data,
    });
    if (updated.count === 0) {
      throw new ClinicError("invalid_transition");
    }

    const fresh = await tx.appointment.findUnique({
      where: { id: appointmentId },
      include: { service: true, doctor: true },
    });
    if (!fresh) {
      throw new ClinicError("appointment_not_found");
    }
    return fresh;
  });
}

// ==========================================
// 10. Doctor Clinical & Schedule Workflows
// ==========================================

export async function getDoctorOverviewData(
  doctorId: string,
  filter?: { fromDate?: string; toDate?: string }
) {
  const doctor = await prisma.doctor.findUnique({
    where: { id: doctorId },
    include: {
      services: { select: { serviceId: true } },
      workingHours: { orderBy: { dayOfWeek: "asc" } },
    },
  });
  if (!doctor || doctor.status === "inactive") {
    throw new ClinicError("doctor_not_found");
  }

  const dateFilter =
    filter?.fromDate || filter?.toDate
      ? {
          ...(filter.fromDate ? { gte: filter.fromDate } : {}),
          ...(filter.toDate ? { lte: filter.toDate } : {}),
        }
      : undefined;

  const appointments = await prisma.appointment.findMany({
    where: {
      doctorId,
      ...(dateFilter ? { date: dateFilter } : {}),
    },
    include: { service: true, doctor: true },
    take: 200,
    orderBy: [{ date: "asc" }, { time: "asc" }],
  });

  const alertsByEmail = await loadPatientAlertsByEmail(appointments.map((a) => a.email));

  return {
    doctor,
    workingHours: doctor.workingHours.map((wh) => ({
      dayOfWeek: wh.dayOfWeek,
      isOff: Boolean(wh.isOff),
      ...(wh.startTime ? { startTime: wh.startTime } : {}),
      ...(wh.endTime ? { endTime: wh.endTime } : {}),
    })),
    appointments,
    alertsByEmail,
  };
}

export async function getDoctorPatientChart(doctorId: string, patientEmail: string) {
  const normalizedEmail = patientEmail.trim().toLowerCase();
  await assertDoctorPatientRelation(doctorId, normalizedEmail);

  const [patientUser, intakeForm, treatmentPlan, appointments, careSummaries] = await Promise.all([
    prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, name: true, email: true, phone: true, status: true },
    }),
    prisma.patientIntakeForm.findUnique({
      where: { patientEmail: normalizedEmail },
    }),
    getTreatmentPlan(normalizedEmail),
    prisma.appointment.findMany({
      where: { doctorId, email: normalizedEmail },
      include: { service: true, doctor: true },
      take: 100,
      orderBy: [{ date: "desc" }, { time: "desc" }],
    }),
    prisma.visitCareSummary.findMany({
      where: { patientEmail: normalizedEmail },
      include: { doctor: true, service: true, prescriptions: true },
      take: 100,
      orderBy: { visitDate: "desc" },
    }),
  ]);

  const latestAppointment = appointments[0];
  const patient = {
    id: patientUser?.id,
    email: normalizedEmail,
    name: patientUser?.name ?? latestAppointment?.patientName ?? normalizedEmail,
    phone: patientUser?.phone ?? intakeForm?.phone ?? latestAppointment?.phone ?? "",
    hasAccount: Boolean(patientUser),
  };

  return {
    patient,
    intakeForm,
    treatmentPlan,
    appointments,
    careSummaries,
  };
}

export async function upsertDoctorToothRecords(
  doctorId: string,
  patientEmail: string,
  teeth: Array<{
    toothNumber: number;
    status: string;
    label?: string;
    condition: string;
    proposedTreatment: string;
    phaseOrder?: number | null;
    xrayNote?: string | null;
  }>
) {
  const normalizedEmail = patientEmail.trim().toLowerCase();
  await assertDoctorPatientRelation(doctorId, normalizedEmail);

  const patientUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { email: true },
  });
  if (!patientUser) {
    throw new ClinicError("invalid_reference");
  }

  return await prisma.$transaction(async (tx) => {
    let plan = await tx.treatmentPlan.findUnique({
      where: { patientEmail: normalizedEmail },
      select: { id: true },
    });

    if (!plan) {
      plan = await tx.treatmentPlan.create({
        data: {
          patientEmail: normalizedEmail,
          doctorId,
          status: "proposed",
        },
        select: { id: true },
      });
    }

    await Promise.all(
      teeth.map((t) => {
        const resolvedLabel =
          t.label?.trim() || fdiToothLabels[t.toothNumber] || `Tooth #${t.toothNumber}`;
        const xrayNote = t.xrayNote?.trim() || null;
        return tx.toothRecord.upsert({
          where: {
            treatmentPlanId_toothNumber: {
              treatmentPlanId: plan.id,
              toothNumber: t.toothNumber,
            },
          },
          update: {
            label: resolvedLabel,
            status: t.status,
            condition: t.condition.trim(),
            proposedTreatment: t.proposedTreatment.trim(),
            phaseOrder: t.phaseOrder ?? null,
            xrayNote,
          },
          create: {
            treatmentPlanId: plan.id,
            toothNumber: t.toothNumber,
            label: resolvedLabel,
            status: t.status,
            condition: t.condition.trim(),
            proposedTreatment: t.proposedTreatment.trim(),
            phaseOrder: t.phaseOrder ?? null,
            xrayNote,
          },
        });
      })
    );

    return (await tx.treatmentPlan.findUnique({
      where: { id: plan.id },
      include: {
        doctor: true,
        teeth: { orderBy: { toothNumber: "asc" } },
        phases: {
          include: { service: true, scheduledAppointment: true },
          orderBy: { order: "asc" },
        },
      },
    }))!;
  });
}

export async function upsertDoctorTreatmentPlan(
  doctorId: string,
  patientEmail: string,
  phases: Array<{
    id?: string;
    order: number;
    priority: string;
    title: string;
    description: string;
    toothNumber?: number | null;
    serviceId: string;
    durationMinutes: number;
    totalFeeEgp: number;
    outOfPocketEgp: number;
    insuranceScaffoldNote?: string | null;
  }>
) {
  const normalizedEmail = patientEmail.trim().toLowerCase();
  await assertDoctorPatientRelation(doctorId, normalizedEmail);

  const patientUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { email: true },
  });
  if (!patientUser) {
    throw new ClinicError("invalid_reference");
  }

  const uniqueServiceIds = Array.from(new Set(phases.map((p) => p.serviceId)));
  if (uniqueServiceIds.length > 0) {
    const services = await prisma.service.findMany({
      where: { id: { in: uniqueServiceIds } },
      select: { id: true },
      take: 100,
    });
    if (services.length !== uniqueServiceIds.length) {
      throw new ClinicError("invalid_reference");
    }
  }

  return await prisma.$transaction(async (tx) => {
    const existing = await tx.treatmentPlan.findUnique({
      where: { patientEmail: normalizedEmail },
      include: {
        phases: {
          include: {
            _count: { select: { invoiceLineItems: true } },
          },
        },
      },
    });

    let planId: string;
    let approvalReset = false;

    if (!existing) {
      const created = await tx.treatmentPlan.create({
        data: {
          patientEmail: normalizedEmail,
          doctorId,
          status: "proposed",
        },
        select: { id: true },
      });
      planId = created.id;

      if (phases.length > 0) {
        await tx.treatmentPhase.createMany({
          data: phases.map((ph) => ({
            treatmentPlanId: planId,
            order: ph.order,
            priority: ph.priority,
            title: ph.title.trim(),
            description: ph.description.trim(),
            toothNumber: ph.toothNumber ?? null,
            serviceId: ph.serviceId,
            durationMinutes: ph.durationMinutes,
            totalFeeEgp: ph.totalFeeEgp,
            outOfPocketEgp: ph.outOfPocketEgp,
            insuranceScaffoldNote: ph.insuranceScaffoldNote?.trim() || null,
          })),
        });
      }
    } else {
      planId = existing.id;
      const existingMap = new Map(existing.phases.map((ph) => [ph.id, ph]));

      for (const ph of phases) {
        if (ph.id && !existingMap.has(ph.id)) {
          throw new ClinicError("invalid_reference");
        }
      }

      const keptIds = new Set(phases.map((ph) => ph.id).filter((id): id is string => Boolean(id)));
      const removedPhases = existing.phases.filter((ph) => !keptIds.has(ph.id));

      if (removedPhases.some((ph) => ph._count.invoiceLineItems > 0)) {
        throw new ClinicError("phase_invoiced");
      }

      if (removedPhases.length > 0) {
        await tx.treatmentPhase.deleteMany({
          where: { id: { in: removedPhases.map((ph) => ph.id) } },
        });
      }

      const phasesToUpdate = phases.filter((ph): ph is typeof ph & { id: string } => Boolean(ph.id));
      const phasesToCreate = phases.filter((ph) => !ph.id);

      await Promise.all(
        phasesToUpdate.map((ph) =>
          tx.treatmentPhase.update({
            where: { id: ph.id },
            data: {
              order: ph.order,
              priority: ph.priority,
              title: ph.title.trim(),
              description: ph.description.trim(),
              toothNumber: ph.toothNumber ?? null,
              serviceId: ph.serviceId,
              durationMinutes: ph.durationMinutes,
              totalFeeEgp: ph.totalFeeEgp,
              outOfPocketEgp: ph.outOfPocketEgp,
              insuranceScaffoldNote: ph.insuranceScaffoldNote?.trim() || null,
            },
          })
        )
      );

      if (phasesToCreate.length > 0) {
        await tx.treatmentPhase.createMany({
          data: phasesToCreate.map((ph) => ({
            treatmentPlanId: planId,
            order: ph.order,
            priority: ph.priority,
            title: ph.title.trim(),
            description: ph.description.trim(),
            toothNumber: ph.toothNumber ?? null,
            serviceId: ph.serviceId,
            durationMinutes: ph.durationMinutes,
            totalFeeEgp: ph.totalFeeEgp,
            outOfPocketEgp: ph.outOfPocketEgp,
            insuranceScaffoldNote: ph.insuranceScaffoldNote?.trim() || null,
          })),
        });
      }

      approvalReset = existing.status === "approved";
      if (approvalReset) {
        await tx.treatmentPlan.update({
          where: { id: planId },
          data: {
            status: "proposed",
            signatureDataUrl: null,
            signedByName: null,
            approvedAt: null,
          },
        });
      }
    }

    const plan = (await tx.treatmentPlan.findUnique({
      where: { id: planId },
      include: {
        doctor: true,
        teeth: { orderBy: { toothNumber: "asc" } },
        phases: {
          include: { service: true, scheduledAppointment: true },
          orderBy: { order: "asc" },
        },
      },
    }))!;

    return { plan, approvalReset };
  });
}

export async function createDoctorVisitCare(
  doctorId: string,
  patientEmail: string,
  input: {
    appointmentId: string;
    whatWasDone: string;
    postOpInstructions: string[];
    prescriptions: Array<{
      medication: string;
      dosage: string;
      frequency: string;
      durationDays: number;
      instructions: string;
    }>;
  }
) {
  const normalizedEmail = patientEmail.trim().toLowerCase();
  await assertDoctorPatientRelation(doctorId, normalizedEmail);

  return await prisma.$transaction(async (tx) => {
    const appointment = await tx.appointment.findUnique({
      where: { id: input.appointmentId },
    });
    if (!appointment) {
      throw new ClinicError("appointment_not_found");
    }
    if (appointment.doctorId !== doctorId) {
      throw new ClinicForbiddenError();
    }
    if (appointment.email.toLowerCase() !== normalizedEmail) {
      throw new ClinicError("appointment_not_found");
    }
    if (appointment.status !== "in_progress" && appointment.status !== "completed") {
      throw new ClinicError("invalid_transition");
    }

    const patientUser = await tx.user.findUnique({
      where: { email: normalizedEmail },
      select: { email: true },
    });
    if (!patientUser) {
      throw new ClinicError("invalid_reference");
    }

    return await tx.visitCareSummary.create({
      data: {
        patientEmail: normalizedEmail,
        appointmentId: appointment.id,
        visitDate: appointment.date,
        doctorId,
        serviceId: appointment.serviceId,
        whatWasDone: input.whatWasDone.trim(),
        postOpInstructions: input.postOpInstructions.map((line) => line.trim()).filter(Boolean),
        prescriptions: {
          create: input.prescriptions.map((rx) => ({
            medication: rx.medication.trim(),
            dosage: rx.dosage.trim(),
            frequency: rx.frequency.trim(),
            durationDays: rx.durationDays,
            instructions: rx.instructions.trim(),
          })),
        },
      },
      include: { doctor: true, service: true, prescriptions: true },
    });
  });
}

// ==========================================
// 11. Receptionist Front-Desk & Billing Workflows
// ==========================================

export async function getReceptionistAppointments(filter?: {
  doctorId?: string;
  date?: string;
  fromDate?: string;
  toDate?: string;
  status?: string;
}) {
  const dateFilter = filter?.date
    ? filter.date
    : filter?.fromDate || filter?.toDate
    ? {
        ...(filter?.fromDate ? { gte: filter.fromDate } : {}),
        ...(filter?.toDate ? { lte: filter.toDate } : {}),
      }
    : undefined;

  const appointments = await prisma.appointment.findMany({
    where: {
      ...(filter?.doctorId ? { doctorId: filter.doctorId } : {}),
      ...(dateFilter ? { date: dateFilter } : {}),
      ...(filter?.status ? { status: filter.status } : {}),
    },
    include: { service: true, doctor: true },
    take: 200,
    orderBy: [{ date: "asc" }, { time: "asc" }],
  });

  const alertsByEmail = await loadPatientAlertsByEmail(appointments.map((a) => a.email));

  return { appointments, alertsByEmail };
}

export async function getReceptionistAppointmentById(appointmentId: string) {
  const appointment = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    include: { service: true, doctor: true },
  });
  if (!appointment) {
    throw new ClinicError("appointment_not_found");
  }

  const [alertsByEmail, invoices] = await Promise.all([
    loadPatientAlertsByEmail([appointment.email]),
    prisma.patientInvoice.findMany({
      where: { appointmentId },
      include: { doctor: true, items: true },
      take: 20,
      orderBy: [{ issuedDate: "desc" }, { createdAt: "desc" }],
    }),
  ]);

  return {
    appointment,
    alert: alertsByEmail[appointment.email.trim().toLowerCase()],
    invoices,
  };
}

export async function getReceptionistPatients(query?: string) {
  const q = query?.trim() ?? "";

  const [users, apptsForDirectory] = await Promise.all([
    prisma.user.findMany({
      where: {
        role: "patient",
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { email: { contains: q, mode: "insensitive" } },
                { phone: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      select: { id: true, name: true, email: true, phone: true, status: true, createdAt: true },
      take: 200,
      orderBy: { createdAt: "desc" },
    }),
    prisma.appointment.findMany({
      where: q
        ? {
            OR: [
              { patientName: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
              { phone: { contains: q, mode: "insensitive" } },
            ],
          }
        : undefined,
      select: { email: true, patientName: true, phone: true },
      take: 200,
      orderBy: [{ date: "desc" }, { time: "desc" }],
    }),
  ]);

  const directoryMap = new Map<
    string,
    { id?: string; email: string; name: string; phone: string; hasAccount: boolean }
  >();

  for (const user of users) {
    const email = user.email.trim().toLowerCase();
    directoryMap.set(email, {
      id: user.id,
      email,
      name: user.name,
      phone: user.phone ?? "",
      hasAccount: true,
    });
  }

  for (const appt of apptsForDirectory) {
    const email = appt.email.trim().toLowerCase();
    if (!directoryMap.has(email)) {
      directoryMap.set(email, {
        email,
        name: appt.patientName,
        phone: appt.phone,
        hasAccount: false,
      });
    }
  }

  const emails = Array.from(directoryMap.keys()).slice(0, 200);
  if (emails.length === 0) {
    return { patients: [] };
  }

  const [alertsByEmail, patientAppointments, patientInvoices] = await Promise.all([
    loadPatientAlertsByEmail(emails),
    prisma.appointment.findMany({
      where: { email: { in: emails } },
      select: {
        id: true,
        email: true,
        date: true,
        time: true,
        status: true,
        doctorId: true,
        serviceId: true,
      },
      take: 500,
      orderBy: [{ date: "asc" }, { time: "asc" }],
    }),
    prisma.patientInvoice.findMany({
      where: { patientEmail: { in: emails } },
      select: { id: true, patientEmail: true, status: true, balanceEgp: true },
      take: 500,
    }),
  ]);

  const apptsByEmail = new Map<string, typeof patientAppointments>();
  for (const appt of patientAppointments) {
    const key = appt.email.toLowerCase();
    const list = apptsByEmail.get(key) ?? [];
    list.push(appt);
    apptsByEmail.set(key, list);
  }

  const invoicesByEmail = new Map<string, typeof patientInvoices>();
  for (const inv of patientInvoices) {
    const key = inv.patientEmail.toLowerCase();
    const list = invoicesByEmail.get(key) ?? [];
    list.push(inv);
    invoicesByEmail.set(key, list);
  }

  const nowMs = Date.now();
  const patients = emails.map((email) => {
    const base = directoryMap.get(email)!;
    const appts = apptsByEmail.get(email) ?? [];
    const invoices = invoicesByEmail.get(email) ?? [];

    const nextVisit =
      appts.find(
        (a) =>
          (ACTIVE_APPOINTMENT_STATUSES as readonly string[]).includes(a.status) &&
          clinicInstant(a.date, a.time) >= nowMs
      ) ?? null;

    const pastCandidates = appts.filter(
      (a) =>
        a.status === "completed" ||
        (a.status !== "cancelled" && clinicInstant(a.date, a.time) < nowMs)
    );
    const latestVisit = pastCandidates.length > 0 ? pastCandidates[pastCandidates.length - 1] : null;

    const unpaidInvoices = invoices.filter((inv) => inv.status === "balance_due");
    const unpaidBalanceEgp = unpaidInvoices.reduce((sum, inv) => sum + inv.balanceEgp, 0);

    return {
      ...base,
      intakeStatus: alertsByEmail[email] ?? {
        hasIntake: false,
        consentSigned: false,
        hasMedicalAlert: false,
        conditions: [],
        allergies: [],
        medications: "",
      },
      latestVisit: latestVisit
        ? {
            id: latestVisit.id,
            date: latestVisit.date,
            time: latestVisit.time,
            status: latestVisit.status,
            doctorId: latestVisit.doctorId,
            serviceId: latestVisit.serviceId,
          }
        : null,
      nextVisit: nextVisit
        ? {
            id: nextVisit.id,
            date: nextVisit.date,
            time: nextVisit.time,
            status: nextVisit.status,
            doctorId: nextVisit.doctorId,
            serviceId: nextVisit.serviceId,
          }
        : null,
      unpaidBalanceEgp,
      unpaidInvoiceCount: unpaidInvoices.length,
    };
  });

  return { patients };
}

export async function getReceptionistBillingData(filter?: {
  patientEmail?: string;
  status?: string;
}) {
  const invoices = await prisma.patientInvoice.findMany({
    where: {
      ...(filter?.patientEmail ? { patientEmail: filter.patientEmail.trim().toLowerCase() } : {}),
      ...(filter?.status ? { status: filter.status } : {}),
    },
    include: {
      doctor: true,
      items: true,
      user: { select: { name: true, email: true } },
    },
    take: 200,
    orderBy: [{ issuedDate: "desc" }, { createdAt: "desc" }],
  });

  const patientNamesByEmail: Record<string, string> = {};
  for (const inv of invoices) {
    if (inv.user?.name) {
      patientNamesByEmail[inv.patientEmail.toLowerCase()] = inv.user.name;
    }
  }

  return { invoices, patientNamesByEmail };
}

export async function getReceptionistInvoiceById(invoiceId: string) {
  const invoice = await prisma.patientInvoice.findUnique({
    where: { id: invoiceId },
    include: {
      doctor: true,
      items: true,
      user: { select: { name: true, email: true, phone: true } },
      appointment: { include: { service: true, doctor: true } },
    },
  });
  if (!invoice) {
    throw new ClinicError("invoice_not_found");
  }

  return {
    invoice,
    patientName: invoice.user?.name ?? null,
    patientPhone: invoice.user?.phone ?? null,
    appointment: invoice.appointment ?? null,
  };
}

export async function createReceptionistInvoice(input: {
  patientEmail: string;
  doctorId?: string;
  appointmentId?: string;
  issuedDate?: string;
  nextInstallmentDate?: string;
  items: Array<{
    treatmentPhaseId?: string;
    procedure: string;
    tooth?: string | null;
    feeEgp: number;
  }>;
}) {
  const normalizedEmail = input.patientEmail.trim().toLowerCase();

  return await prisma.$transaction(async (tx) => {
    const patientUser = await tx.user.findUnique({
      where: { email: normalizedEmail },
      select: { email: true },
    });
    if (!patientUser) {
      throw new ClinicError("invalid_reference");
    }

    let apptDoctorId: string | undefined;
    if (input.appointmentId) {
      const appt = await tx.appointment.findUnique({
        where: { id: input.appointmentId },
        select: { id: true, email: true, doctorId: true },
      });
      if (!appt || appt.email.toLowerCase() !== normalizedEmail) {
        throw new ClinicError("invalid_reference");
      }
      apptDoctorId = appt.doctorId;
    }

    let resolvedDoctorId = input.doctorId;
    if (resolvedDoctorId) {
      const doc = await tx.doctor.findUnique({
        where: { id: resolvedDoctorId },
        select: { id: true },
      });
      if (!doc) {
        throw new ClinicError("invalid_reference");
      }
    } else if (apptDoctorId) {
      resolvedDoctorId = apptDoctorId;
    } else {
      const [plan, latestAppt, fallbackDoc] = await Promise.all([
        tx.treatmentPlan.findUnique({
          where: { patientEmail: normalizedEmail },
          select: { doctorId: true },
        }),
        tx.appointment.findFirst({
          where: { email: normalizedEmail },
          orderBy: [{ date: "desc" }, { time: "desc" }],
          select: { doctorId: true },
        }),
        tx.doctor.findFirst({
          where: { status: "active" },
          select: { id: true },
        }),
      ]);
      resolvedDoctorId = plan?.doctorId ?? latestAppt?.doctorId ?? fallbackDoc?.id;
      if (!resolvedDoctorId) {
        throw new ClinicError("invalid_reference");
      }
    }

    const phaseIds = Array.from(
      new Set(
        input.items
          .map((item) => item.treatmentPhaseId)
          .filter((id): id is string => Boolean(id))
      )
    );
    if (phaseIds.length > 0) {
      const validPhases = await tx.treatmentPhase.findMany({
        where: {
          id: { in: phaseIds },
          treatmentPlan: { patientEmail: normalizedEmail },
        },
        select: { id: true },
        take: 50,
      });
      if (validPhases.length !== phaseIds.length) {
        throw new ClinicError("invalid_reference");
      }
    }

    const totalFeeEgp = input.items.reduce((sum, item) => sum + item.feeEgp, 0);
    const issuedDate = input.issuedDate || new Date().toISOString().slice(0, 10);

    return await tx.patientInvoice.create({
      data: {
        patientEmail: normalizedEmail,
        appointmentId: input.appointmentId ?? null,
        issuedDate,
        doctorId: resolvedDoctorId,
        totalFeeEgp,
        paidAmountEgp: 0,
        balanceEgp: totalFeeEgp,
        status: "balance_due",
        nextInstallmentDate: input.nextInstallmentDate ?? null,
        items: {
          create: input.items.map((item) => ({
            treatmentPhaseId: item.treatmentPhaseId ?? null,
            procedure: item.procedure.trim(),
            tooth: item.tooth?.trim() || null,
            feeEgp: item.feeEgp,
          })),
        },
      },
      include: { doctor: true, items: true },
    });
  });
}

export async function updateReceptionistInvoice(
  invoiceId: string,
  action:
    | { action: "record_payment"; paymentMethod: "cash" | "card" | "other" }
    | { action: "void" }
) {
  return await prisma.$transaction(async (tx) => {
    const existing = await tx.patientInvoice.findUnique({ where: { id: invoiceId } });
    if (!existing) {
      throw new ClinicError("invoice_not_found");
    }

    if (existing.status === "paid") {
      throw new ClinicError(
        action.action === "record_payment" ? "already_paid" : "invalid_transition"
      );
    }

    if (existing.status !== "balance_due") {
      throw new ClinicError("invalid_transition");
    }

    if (action.action === "void") {
      const r = await tx.patientInvoice.updateMany({
        where: { id: invoiceId, status: "balance_due" },
        data: {
          status: "void",
          voidedAt: new Date(),
        },
      });
      if (r.count === 0) {
        throw new ClinicError("invalid_transition");
      }
    } else {
      const receiptNumber = `REC-${Date.now().toString().slice(-6)}`;
      const r = await tx.patientInvoice.updateMany({
        where: { id: invoiceId, status: "balance_due" },
        data: {
          paidAmountEgp: existing.totalFeeEgp,
          balanceEgp: 0,
          status: "paid",
          paymentMethod: action.paymentMethod,
          receiptNumber,
          paidAt: new Date(),
        },
      });
      if (r.count === 0) {
        const latest = await tx.patientInvoice.findUnique({ where: { id: invoiceId } });
        if (latest?.status === "paid") {
          throw new ClinicError("already_paid");
        }
        throw new ClinicError("invalid_transition");
      }
    }

    return (await tx.patientInvoice.findUnique({
      where: { id: invoiceId },
      include: { doctor: true, items: true },
    }))!;
  });
}

