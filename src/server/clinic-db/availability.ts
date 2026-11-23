import prisma from "@/lib/prisma";
import { clinicInstant } from "@/lib/clinic-time";
import { ACTIVE_APPOINTMENT_STATUSES } from "@/lib/appointment-transitions";
import { minutes } from "@/server/clinic-db/shared";

const slotStarts = ["09:00", "09:45", "10:30", "11:15", "13:00", "13:45", "14:30", "15:15", "16:00"];

const toUtcDate = (date: Date) => date.toISOString().slice(0, 10);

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
