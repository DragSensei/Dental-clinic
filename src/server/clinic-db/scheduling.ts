import type { Prisma } from "@/generated/prisma/client";
import { ACTIVE_APPOINTMENT_STATUSES } from "@/lib/appointment-transitions";
import { ClinicError } from "@/lib/clinic-errors";
import { minutes } from "@/server/clinic-db/shared";

const BATCH_SIZE = 100;
type DoctorDay = { doctorId: string; date: string };
type TimeRange = { start: number; end: number };

export function rangesOverlap(first: TimeRange, second: TimeRange): boolean {
  return first.start < second.end && second.start < first.end;
}

// Take the service lock before any doctor/day lock. Use a separate PostgreSQL
// lock namespace so a doctor/day key can never collide with a service key.
export async function lockServiceSchedule(
  tx: Prisma.TransactionClient,
  serviceId: string,
  mode: "shared" | "exclusive"
) {
  if (mode === "shared") {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(hashtext('service'), hashtext(${serviceId}))`;
  } else {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('service'), hashtext(${serviceId}))`;
  }
}

export async function lockDoctorDays(tx: Prisma.TransactionClient, doctorId: string, dates: string[]) {
  await lockSortedDoctorDays(tx, [...new Set(dates)].sort().map((date) => ({ doctorId, date })));
}

async function lockSortedDoctorDays(tx: Prisma.TransactionClient, days: DoctorDay[]) {
  if (days.length === 0) return;
  const keys = days.map(({ doctorId, date }) => `${doctorId}:${date}`);
  await tx.$executeRaw`
    SELECT pg_advisory_xact_lock(hashtext(day_key))
    FROM unnest(${keys}::text[]) WITH ORDINALITY AS locks(day_key, position)
    ORDER BY position
  `;
}

export async function* readActiveAppointmentBatches(
  db: Pick<Prisma.TransactionClient, "appointment">,
  days: DoctorDay[],
  excludeId?: string
) {
  let after: DoctorDay & { time: string; id: string } | undefined;
  for (;;) {
    // ast-grep-ignore: 02-no-n-plus-one-loops -- bounded keyset pages over all requested doctor-days
    const rows = await db.appointment.findMany({
      where: {
        status: { in: [...ACTIVE_APPOINTMENT_STATUSES] },
        id: excludeId ? { not: excludeId } : undefined,
        OR: days,
        AND: after ? [{
          OR: [
            { doctorId: { gt: after.doctorId } },
            { doctorId: after.doctorId, date: { gt: after.date } },
            { doctorId: after.doctorId, date: after.date, time: { gt: after.time } },
            { doctorId: after.doctorId, date: after.date, time: after.time, id: { gt: after.id } },
          ],
        }] : undefined,
      },
      orderBy: [{ doctorId: "asc" }, { date: "asc" }, { time: "asc" }, { id: "asc" }],
      select: {
        doctorId: true,
        date: true,
        id: true,
        serviceId: true,
        time: true,
        durationMinutes: true,
        service: { select: { durationMinutes: true } },
      },
      take: BATCH_SIZE,
    });
    if (rows.length === 0) return;
    yield rows;
    if (rows.length < BATCH_SIZE) return;
    after = rows[rows.length - 1];
  }
}

async function verifyDoctorDays(
  tx: Prisma.TransactionClient,
  days: DoctorDay[],
  serviceId: string,
  nextDuration: number
) {
  let currentDay: DoctorDay | undefined;
  let furthestAppointment: TimeRange | undefined;
  let furthestEditedAppointment: TimeRange | undefined;
  for await (const appointments of readActiveAppointmentBatches(tx, days)) {
    for (const appointment of appointments) {
      if (currentDay?.doctorId !== appointment.doctorId || currentDay.date !== appointment.date) {
        currentDay = appointment;
        furthestAppointment = undefined;
        furthestEditedAppointment = undefined;
      }
      const edited = appointment.serviceId === serviceId;
      const start = minutes(appointment.time);
      const duration = edited ? nextDuration : appointment.durationMinutes || appointment.service.durationMinutes;
      const range = { start, end: start + duration };
      const previous = edited ? furthestAppointment : furthestEditedAppointment;
      if (previous && rangesOverlap(range, previous)) throw new ClinicError("duration_overlap");

      // With appointments in start order, only the preceding interval that
      // ends latest can overlap the current interval.
      if (!Number.isFinite(start)) continue;
      if (!furthestAppointment || range.end > furthestAppointment.end) furthestAppointment = range;
      if (edited && (!furthestEditedAppointment || range.end > furthestEditedAppointment.end)) {
        furthestEditedAppointment = range;
      }
    }
  }
}

export async function verifyServiceDuration(
  tx: Prisma.TransactionClient,
  serviceId: string,
  nextDuration: number
) {
  // The caller holds the exclusive service lock, so bookings and moves
  // cannot add an affected day while we discover and lock the groups.
  let after: DoctorDay | undefined;
  for (;;) {
    // ast-grep-ignore: 02-no-n-plus-one-loops -- bounded keyset pages of distinct affected doctor-days
    const days = await tx.appointment.groupBy({
      by: ["doctorId", "date"],
      where: {
        serviceId,
        status: { in: [...ACTIVE_APPOINTMENT_STATUSES] },
        OR: after ? [
          { doctorId: { gt: after.doctorId } },
          { doctorId: after.doctorId, date: { gt: after.date } },
        ] : undefined,
      },
      orderBy: [{ doctorId: "asc" }, { date: "asc" }],
      take: BATCH_SIZE,
    });
    if (days.length === 0) return;
    await lockSortedDoctorDays(tx, days);
    await verifyDoctorDays(tx, days, serviceId, nextDuration);
    if (days.length < BATCH_SIZE) return;
    after = days[days.length - 1];
  }
}
