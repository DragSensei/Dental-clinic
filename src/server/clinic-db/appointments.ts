import prisma from "@/lib/prisma";
import { hoursUntil, CANCEL_WINDOW_HOURS } from "@/lib/clinic-time";
import { type Role } from "@/lib/authz";
import {
  ACTIVE_APPOINTMENT_STATUSES,
  resolveAppointmentTransition,
  type AppointmentStatus,
} from "@/lib/appointment-transitions";
import { ClinicError, ClinicForbiddenError } from "@/lib/clinic-errors";
import { minutes } from "@/server/clinic-db/shared";
import { getAvailableSlots } from "@/server/clinic-db/availability";
import { getClinicSettings } from "@/server/clinic-db/catalog";

// 4. Appointment Booking, Cancellation, Rescheduling & Lifecycle Transitions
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
