import { hashPassword } from "better-auth/crypto";
import prisma from "@/lib/prisma";
import { DEFAULT_ATTENDANCE_CONFIRM_WINDOW_HOURS } from "@/lib/clinic-time";
import { normalizeVisitInfo, type VisitInfo } from "@/lib/visit-info";
import { ACTIVE_APPOINTMENT_STATUSES } from "@/lib/appointment-transitions";
import { ClinicError } from "@/lib/clinic-errors";
import { updateAccountSchema } from "@/lib/clinic-schemas";
import { countR2ImageReferences, findAccountByUserId, provisionDoctorProfileTx } from "@/server/clinic-db/shared";
import { lockServiceSchedule, verifyServiceDuration } from "@/server/clinic-db/scheduling";
import { deleteImageFromR2, extractConfiguredR2Key } from "@/server/r2";

async function cleanupUnreferencedR2Image(imageUrl: string | null | undefined) {
  if (!imageUrl) return;
  const key = extractConfiguredR2Key(imageUrl);
  if (!key) return;
  if ((await countR2ImageReferences(imageUrl)) === 0) {
    await deleteImageFromR2(key);
  }
}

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

export async function getClinicSettings(): Promise<{
  attendanceConfirmWindowHours: number;
  insuranceSectionEnabled: boolean;
  visitInfo: VisitInfo;
}> {
  const row = await prisma.clinicSettings.findUnique({ where: { id: "default" } });
  return {
    attendanceConfirmWindowHours:
      row?.attendanceConfirmWindowHours ?? DEFAULT_ATTENDANCE_CONFIRM_WINDOW_HOURS,
    insuranceSectionEnabled: row?.insuranceSectionEnabled ?? true,
    visitInfo: normalizeVisitInfo(row?.visitInfo),
  };
}

export async function updateClinicSettings(input: {
  attendanceConfirmWindowHours?: number;
  insuranceSectionEnabled?: boolean;
  visitInfo?: VisitInfo;
}): Promise<{
  attendanceConfirmWindowHours: number;
  insuranceSectionEnabled: boolean;
  visitInfo: VisitInfo;
}> {
  const row = await prisma.clinicSettings.upsert({
    where: { id: "default" },
    update: {
      ...(input.attendanceConfirmWindowHours !== undefined
        ? { attendanceConfirmWindowHours: input.attendanceConfirmWindowHours }
        : {}),
      ...(input.insuranceSectionEnabled !== undefined
        ? { insuranceSectionEnabled: input.insuranceSectionEnabled }
        : {}),
      ...(input.visitInfo !== undefined
        ? { visitInfo: normalizeVisitInfo(input.visitInfo) }
        : {}),
    },
    create: {
      id: "default",
      attendanceConfirmWindowHours:
        input.attendanceConfirmWindowHours ?? DEFAULT_ATTENDANCE_CONFIRM_WINDOW_HOURS,
      insuranceSectionEnabled: input.insuranceSectionEnabled ?? true,
      ...(input.visitInfo !== undefined
        ? { visitInfo: normalizeVisitInfo(input.visitInfo) }
        : {}),
    },
  });
  return {
    attendanceConfirmWindowHours: row.attendanceConfirmWindowHours,
    insuranceSectionEnabled: row.insuranceSectionEnabled,
    visitInfo: normalizeVisitInfo(row.visitInfo),
  };
}

const CATALOG_PAGE_SIZE = 100;
type CatalogPosition = { createdAt: Date; id: string };

function catalogAfter(after: CatalogPosition | undefined) {
  return after ? {
    OR: [
      { createdAt: { gt: after.createdAt } },
      { createdAt: after.createdAt, id: { gt: after.id } },
    ],
  } : undefined;
}

async function readCompleteCatalog<T extends CatalogPosition>(read: (after?: CatalogPosition) => Promise<T[]>) {
  const rows: T[] = [];
  let after: CatalogPosition | undefined;
  for (;;) {
    const page = await read(after);
    rows.push(...page);
    if (page.length < CATALOG_PAGE_SIZE) return rows;
    after = page[page.length - 1];
  }
}

export async function getServices() {
  return readCompleteCatalog((after) => prisma.service.findMany({
    where: catalogAfter(after),
    take: CATALOG_PAGE_SIZE,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  }));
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
  const { updated, previousImage, nextImage } = await prisma.$transaction(async (tx) => {
    await lockServiceSchedule(tx, id, "exclusive");

    const existing = await tx.service.findUnique({ where: { id } });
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

    if (existing.durationMinutes !== nextDuration) {
      await verifyServiceDuration(tx, id, nextDuration);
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

    const resolvedImage = input.image?.trim() || existing.image;

    const saved = await tx.service.update({
      where: { id },
      data: {
        title: nextTitle,
        titleAr: resolvedTitleAr,
        description: nextDescription,
        descriptionAr: resolvedDescriptionAr,
        defaultLocale: nextLocale,
        durationMinutes: nextDuration,
        category: input.category?.trim() || existing.category,
        image: resolvedImage,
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

    return { updated: saved, previousImage: existing.image, nextImage: resolvedImage };
  });

  if (previousImage && previousImage !== nextImage) {
    await cleanupUnreferencedR2Image(previousImage).catch((err) => {
      console.error("[R2] cleanup after service update failed:", err);
    });
  }

  return updated;
}

export async function getDoctors() {
  const doctors = await readCompleteCatalog((after) => prisma.doctor.findMany({
    where: catalogAfter(after),
    include: {
      services: { select: { serviceId: true } },
      workingHours: true,
    },
    take: CATALOG_PAGE_SIZE,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  }));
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
  const pickNullableField = (incoming: string | null | undefined, current: string | null) =>
    incoming !== undefined ? incoming?.trim() || null : current;

  const { updated, previousImage, nextImage } = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`doctor:${id}`}))`;

    const existing = await tx.doctor.findUnique({
      where: { id },
      include: { services: true },
    });
    if (!existing) throw new ClinicError("doctor_not_found");

    const nextServiceIds = Array.from(
      new Set(input.serviceIds ?? existing.services.map((s) => s.serviceId))
    );
    if (nextServiceIds.length > 0) {
      const services = await tx.service.findMany({
        where: { id: { in: nextServiceIds } },
        take: 100,
      });
      if (services.length !== nextServiceIds.length) {
        throw new ClinicError("invalid_reference");
      }
    }

    // Active appointment guard: doctor cannot remove a service for which they have active appointments
    const activeBlocked = await tx.appointment.findFirst({
      where: {
        doctorId: id,
        status: { in: [...ACTIVE_APPOINTMENT_STATUSES] },
        serviceId: { notIn: nextServiceIds },
      },
    });
    if (activeBlocked) {
      throw new ClinicError("doctor_service_blocked");
    }

    const resolvedImage = pickNullableField(input.image, existing.image);

    await tx.doctorService.deleteMany({ where: { doctorId: id } });
    if (nextServiceIds.length > 0) {
      await tx.doctorService.createMany({
        data: nextServiceIds.map((serviceId) => ({ doctorId: id, serviceId })),
      });
    }
    const nextName = (input.name ?? existing.name).trim();
    const nextStatus = input.status || existing.status;
    if (
      existing.userId &&
      (input.name !== undefined || input.status !== undefined || input.image !== undefined)
    ) {
      await tx.user.update({
        where: { id: existing.userId },
        data: {
          ...(input.name !== undefined ? { name: nextName } : {}),
          ...(input.status !== undefined ? { status: nextStatus } : {}),
          ...(input.image !== undefined ? { image: resolvedImage } : {}),
        },
      });
      if (nextStatus !== "active") {
        await tx.session.deleteMany({ where: { userId: existing.userId } });
      }
    }
    const saved = await tx.doctor.update({
      where: { id },
      data: {
        name: nextName,
        specialty: (input.specialty ?? existing.specialty).trim(),
        bio: (input.bio ?? existing.bio).trim(),
        image: resolvedImage,
        credentials: pickNullableField(input.credentials, existing.credentials),
        experienceBadge: pickNullableField(input.experienceBadge, existing.experienceBadge),
        experienceSummary: pickNullableField(input.experienceSummary, existing.experienceSummary),
        languages: pickNullableField(input.languages, existing.languages),
        comfortFocus: pickNullableField(input.comfortFocus, existing.comfortFocus),
        status: nextStatus,
      },
      include: { services: true, workingHours: true },
    });

    return { updated: saved, previousImage: existing.image, nextImage: resolvedImage };
  });

  if (previousImage && previousImage !== nextImage) {
    await cleanupUnreferencedR2Image(previousImage).catch((err) => {
      console.error("[R2] cleanup after doctor update failed:", err);
    });
  }

  return updated;
}

// 8. Accounts & Users
export async function getAccounts(options?: { limit?: number; cursor?: string }) {
  const rawLimit = Number.isFinite(options?.limit) ? Math.trunc(options!.limit as number) : 200;
  const limit = Math.min(Math.max(1, rawLimit), 200);
  const rows = await prisma.user.findMany({
    include: { doctorProfile: { include: { services: true } } },
    take: limit + 1,
    ...(options?.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  const hasMore = rows.length > limit;
  const accounts = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? accounts[accounts.length - 1]?.id ?? null : null;
  return { accounts, nextCursor, hasMore };
}

/** Provisions a doctor profile in a transaction, rolling back only an unprovisioned user on failure. */
export async function provisionDoctorAccount(
  userId: string,
  input: Parameters<typeof provisionDoctorProfileTx>[2]
) {
  try {
    await prisma.$transaction((tx) => provisionDoctorProfileTx(tx, userId, input));
  } catch (err) {
    const code = (err as { code?: string } | null)?.code;
    if (code !== "P2002") {
      await prisma.user.delete({ where: { id: userId } }).catch(() => null);
    }
    throw err;
  }
  return await findAccountByUserId(userId);
}

export async function updateAccount(
  id: string,
  input: {
    name?: string;
    phone?: string | null;
    status?: string;
    password?: string;
    allowMedicalHistoryEdit?: boolean;
  }
) {
  const parsed = updateAccountSchema.parse(input);
  if (parsed.password && parsed.password.length > 128) {
    throw new ClinicError("invalid_input");
  }
  const hashedPassword = parsed.password ? await hashPassword(parsed.password) : null;

  return await prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({
      where: { id },
      include: { doctorProfile: true },
    });
    if (!existing) throw new ClinicError("not_found");

    const nextName = parsed.name !== undefined ? parsed.name.trim() : existing.name;
    const nextPhone = parsed.phone !== undefined ? parsed.phone?.trim() || null : existing.phone;
    const nextStatus = parsed.status ?? existing.status;

    if (existing.doctorProfile && (parsed.name !== undefined || parsed.status !== undefined)) {
      await tx.doctor.update({
        where: { id: existing.doctorProfile.id },
        data: {
          ...(parsed.name !== undefined ? { name: nextName } : {}),
          ...(parsed.status !== undefined ? { status: nextStatus } : {}),
        },
      });
    }

    if (hashedPassword) {
      const credAccount = await tx.account.findFirst({
        where: { userId: id, providerId: "credential" },
      });
      if (credAccount) {
        await tx.account.update({
          where: { id: credAccount.id },
          data: { password: hashedPassword },
        });
      } else {
        await tx.account.create({
          data: {
            userId: id,
            accountId: id,
            providerId: "credential",
            password: hashedPassword,
          },
        });
      }
    }

    if (hashedPassword || nextStatus !== "active") {
      await tx.session.deleteMany({ where: { userId: id } });
    }

    return await tx.user.update({
      where: { id },
      data: {
        name: nextName,
        phone: nextPhone,
        status: nextStatus,
        ...(parsed.allowMedicalHistoryEdit !== undefined
          ? { allowMedicalHistoryEdit: parsed.allowMedicalHistoryEdit }
          : {}),
      },
      include: { doctorProfile: { include: { services: true } } },
    });
  });
}
