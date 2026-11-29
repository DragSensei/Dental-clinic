import prisma from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import {
  SLOT_STARTS,
  addIsoDays,
  clinicInstant,
  getCairoTodayIso,
  getIsoDayOfWeek,
} from "@/lib/clinic-time";
import { minutes } from "@/server/clinic-db/shared";
import { rangesOverlap, readActiveAppointmentBatches } from "@/server/clinic-db/scheduling";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoCalendarDate(date: string): boolean {
  if (!ISO_DATE_RE.test(date)) return false;
  const ms = Date.parse(`${date}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === date;
}

export function computeOpenDates(
  doctorWorkingHours: Array<{ dayOfWeek: number; isOff: boolean }>,
  clinicHours: Array<{ dayOfWeek: number; isClosed: boolean }>,
  maxDaysAhead = 21,
  limit = 10,
  nowMs: number = Date.now()
): string[] {
  const closedDays = new Set(clinicHours.filter((h) => h.isClosed).map((h) => h.dayOfWeek));
  // Default Friday closed if no records
  if (clinicHours.length === 0) closedDays.add(5);

  const todayIso = getCairoTodayIso(nowMs);
  const dates: string[] = [];

  for (let offset = 1; offset <= maxDaysAhead && dates.length < limit; offset += 1) {
    const isoDate = addIsoDays(todayIso, offset);
    const dayOfWeek = getIsoDayOfWeek(isoDate);

    // Check clinic and doctor day off
    if (closedDays.has(dayOfWeek)) continue;
    const docDay = doctorWorkingHours.find((h) => h.dayOfWeek === dayOfWeek);
    if (docDay?.isOff) continue;

    dates.push(isoDate);
  }
  return dates;
}

export type SlotEvaluationContext = {
  service: { id: string; durationMinutes: number } | null;
  doctor: {
    id: string;
    status: string;
    services: ReadonlyArray<{ serviceId: string }>;
    workingHours: ReadonlyArray<{
      dayOfWeek: number;
      isOff: boolean;
      startTime?: string | null;
      endTime?: string | null;
    }>;
  } | null;
  clinicHours: ReadonlyArray<{
    dayOfWeek: number;
    isClosed: boolean;
    startTime?: string | null;
    endTime?: string | null;
  }>;
  activeAppointments: ReadonlyArray<{
    time: string;
    durationMinutes?: number | null;
  }>;
  date: string;
  options?: {
    maxDaysAhead?: number;
    durationMinutesOverride?: number;
    nowMs?: number;
  };
};

/**
 * Pure slot eligibility evaluator shared by availability queries and advisory-locked booking/reschedule transactions.
 */
export function computeAvailableSlotsForDate({
  service,
  doctor,
  clinicHours,
  activeAppointments,
  date,
  options,
}: SlotEvaluationContext): string[] {
  if (!isValidIsoCalendarDate(date)) return [];

  const nowMs = options?.nowMs ?? Date.now();
  const maxDaysAhead = options?.maxDaysAhead ?? 21;
  const todayIso = getCairoTodayIso(nowMs);
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
  const targetMs = Date.parse(`${date}T00:00:00Z`);
  const diffDays = Math.round((targetMs - todayMs) / 86_400_000);
  if (diffDays < 1 || diffDays > maxDaysAhead) return [];

  if (
    !service ||
    !doctor ||
    doctor.status === "inactive" ||
    !doctor.services.some((s) => s.serviceId === service.id)
  ) {
    return [];
  }

  const dayOfWeek = getIsoDayOfWeek(date);
  const closedDays = new Set(clinicHours.filter((h) => h.isClosed).map((h) => h.dayOfWeek));
  if (clinicHours.length === 0) closedDays.add(5);
  if (closedDays.has(dayOfWeek)) return [];

  const docDay = doctor.workingHours.find((h) => h.dayOfWeek === dayOfWeek);
  const clinicDay = clinicHours.find((h) => h.dayOfWeek === dayOfWeek);
  if (docDay?.isOff || clinicDay?.isClosed) return [];

  const durationMinutes = options?.durationMinutesOverride ?? service.durationMinutes;
  const startBound = minutes(docDay?.startTime || clinicDay?.startTime || "09:00");
  const endBound = minutes(docDay?.endTime || clinicDay?.endTime || "16:45");
  const slotStep = Math.min(durationMinutes, 45);

  return SLOT_STARTS.filter((time) => {
    // Reject slots in the past even if today
    if (clinicInstant(date, time) <= nowMs) {
      return false;
    }
    const start = minutes(time);
    if (start < startBound || start + slotStep > endBound) {
      return false;
    }
    const end = start + durationMinutes;
    return !activeAppointments.some((item) => {
      const otherStart = minutes(item.time);
      const otherEnd = otherStart + (item.durationMinutes || 45);
      return rangesOverlap({ start, end }, { start: otherStart, end: otherEnd });
    });
  });
}

/**
 * Returns bookable open dates for a clinician/service pair within maxDaysAhead.
 */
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

/**
 * Computes conflict-free wall-clock slots for a clinician, service, and date.
 */
export async function getAvailableSlots(
  serviceId: string,
  doctorId: string,
  date: string,
  excludeId?: string,
  options?: { maxDaysAhead?: number }
): Promise<string[]> {
  if (!isValidIsoCalendarDate(date)) return [];

  const nowMs = Date.now();
  const maxDaysAhead = options?.maxDaysAhead ?? 21;
  const todayIso = getCairoTodayIso(nowMs);
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
  const targetMs = Date.parse(`${date}T00:00:00Z`);
  const diffDays = Math.round((targetMs - todayMs) / 86_400_000);
  if (diffDays < 1 || diffDays > maxDaysAhead) return [];

  const { slots } = await readSlotEligibility(prisma, {
    serviceId, doctorId, date, excludeId, maxDaysAhead, nowMs,
  });
  return slots;
}

export async function readSlotEligibility(
  db: Prisma.TransactionClient,
  { serviceId, doctorId, date, excludeId, durationMinutes, maxDaysAhead, nowMs }: {
    serviceId: string;
    doctorId: string;
    date: string;
    excludeId?: string;
    durationMinutes?: number;
    maxDaysAhead?: number;
    nowMs?: number;
  }
) {
  const [doctor, service, clinicHours] = await Promise.all([
    db.doctor.findUnique({
      where: { id: doctorId },
      include: { services: true, workingHours: true },
    }),
    db.service.findUnique({ where: { id: serviceId }, select: { id: true, durationMinutes: true } }),
    db.clinicWorkingHours.findMany({ take: 7 }),
  ]);

  const activeAppointments: Array<{ time: string; durationMinutes: number }> = [];
  for await (const batch of readActiveAppointmentBatches(db, [{ doctorId, date }], excludeId)) {
    activeAppointments.push(...batch);
  }
  const slots = computeAvailableSlotsForDate({
    service,
    doctor,
    clinicHours,
    activeAppointments,
    date,
    options: { maxDaysAhead, nowMs, durationMinutesOverride: durationMinutes || undefined },
  });
  return { service, slots };
}
