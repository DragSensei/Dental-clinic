import prisma from "@/lib/prisma";
import { hoursUntil, isAppointmentExpired, CANCEL_WINDOW_HOURS } from "@/lib/clinic-time";
import { type Role } from "@/lib/authz";
import {
  resolveAppointmentTransition,
  type AppointmentStatus,
} from "@/lib/appointment-transitions";
import { ClinicError, ClinicForbiddenError } from "@/lib/clinic-errors";
import { APPOINTMENT_WITH_RELATIONS_INCLUDE, buildDateFilter } from "@/server/clinic-db/shared";
import { getAvailableSlots, readSlotEligibility } from "@/server/clinic-db/availability";
import { getClinicSettings } from "@/server/clinic-db/catalog";
import { lockDoctorDays, lockServiceSchedule } from "@/server/clinic-db/scheduling";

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

  // 1. Server-side slot pre-check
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

  // 2. Recheck eligibility after locking the service and doctor/day.
  return await prisma.$transaction(async (tx) => {
    await lockServiceSchedule(tx, input.serviceId, "shared");
    await lockDoctorDays(tx, input.doctorId, [input.date]);
    const { service, slots } = await readSlotEligibility(tx, {
      serviceId: input.serviceId,
      doctorId: input.doctorId,
      date: input.date,
      maxDaysAhead: options?.maxDaysAhead,
    });

    if (!service) {
      throw new ClinicError("service_clinician_mismatch");
    }

    if (!slots.includes(input.time)) {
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
      include: APPOINTMENT_WITH_RELATIONS_INCLUDE,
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
  actor: Role | boolean = false,
  ownerEmail?: string,
  doctorId?: string
) {
  const role: Role = actor === true ? "admin" : actor === false ? "patient" : actor;
  const staff = role !== "patient";

  return await prisma.$transaction(async (tx) => {
    const appointment = await tx.appointment.findUnique({ where: { id } });
    if (!appointment) throw new ClinicError("appointment_not_found");

    if (role === "doctor") {
      if (!doctorId || appointment.doctorId !== doctorId) {
        throw new ClinicForbiddenError("forbidden");
      }
    }

    if (!staff && ownerEmail && appointment.email.toLowerCase() !== ownerEmail.toLowerCase()) {
      throw new ClinicError("appointment_not_found");
    }

    if (staff) {
      const transition = resolveAppointmentTransition({
        role,
        currentStatus: appointment.status,
        nextStatus: "cancelled",
      });
      const updated = await tx.appointment.updateMany({
        where: { id, status: appointment.status },
        data: { status: transition.status },
      });
      if (updated.count === 0) {
        throw new ClinicError("invalid_transition");
      }
      return (await tx.appointment.findUnique({
        where: { id },
        include: APPOINTMENT_WITH_RELATIONS_INCLUDE,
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

    const updated = await tx.appointment.updateMany({
      where: { id, status: "confirmed" },
      data: { status: "cancelled" },
    });
    if (updated.count === 0) {
      throw new ClinicError("invalid_transition");
    }
    return (await tx.appointment.findUnique({
      where: { id },
      include: APPOINTMENT_WITH_RELATIONS_INCLUDE,
    }))!;
  });
}

export async function rescheduleAppointment(
  id: string,
  date: string,
  time: string,
  actorOrIsStaff: Role | boolean = false,
  ownerEmail?: string
) {
  const role: Role =
    actorOrIsStaff === true
      ? "admin"
      : actorOrIsStaff === false
      ? "patient"
      : actorOrIsStaff;

  if (role === "doctor") {
    throw new ClinicForbiddenError("forbidden");
  }
  const staff = role !== "patient";

  return await prisma.$transaction(async (tx) => {
    const initial = await tx.appointment.findUnique({ where: { id } });
    if (!initial) throw new ClinicError("appointment_not_found");

    if (!staff && ownerEmail && initial.email.toLowerCase() !== ownerEmail.toLowerCase()) {
      throw new ClinicError("appointment_not_found");
    }

    if (initial.status !== "confirmed") {
      throw new ClinicError("invalid_transition");
    }

    const remainingOld = hoursUntil(initial.date, initial.time);
    if (!staff && remainingOld > 0 && remainingOld < CANCEL_WINDOW_HOURS) {
      throw new ClinicError("cancellation_window");
    }

    await lockServiceSchedule(tx, initial.serviceId, "shared");
    await lockDoctorDays(tx, initial.doctorId, [initial.date, date]);

    const current = await tx.appointment.findUnique({ where: { id } });
    if (!current) {
      throw new ClinicError("appointment_not_found");
    }
    if (!staff && ownerEmail && current.email.toLowerCase() !== ownerEmail.toLowerCase()) {
      throw new ClinicError("appointment_not_found");
    }
    if (current.status !== "confirmed" || current.date !== initial.date) {
      throw new ClinicError("invalid_transition");
    }

    const { slots } = await readSlotEligibility(tx, {
      serviceId: current.serviceId,
      doctorId: current.doctorId,
      date,
      excludeId: id,
      durationMinutes: current.durationMinutes,
    });
    if (!slots.includes(time)) {
      throw new ClinicError("slot_unavailable");
    }

    const wasExpired = remainingOld <= 0;
    const updated = await tx.appointment.updateMany({
      where: { id, status: "confirmed", date: initial.date },
      data: {
        date,
        time,
        ...(wasExpired ? { attendanceConfirmed: false, confirmedAt: null } : {}),
      },
    });
    if (updated.count === 0) {
      throw new ClinicError("invalid_transition");
    }

    return (await tx.appointment.findUnique({
      where: { id },
      include: APPOINTMENT_WITH_RELATIONS_INCLUDE,
    }))!;
  });
}

export async function confirmAppointmentAttendance(
  id: string,
  caller?: { email: string; isStaff: boolean; role?: Role }
) {
  if (caller?.role === "doctor") {
    throw new ClinicForbiddenError("forbidden");
  }

  return await prisma.$transaction(async (tx) => {
    const appointment = await tx.appointment.findUnique({ where: { id } });
    if (!appointment) throw new ClinicError("appointment_not_found");
    if (caller && !caller.isStaff && appointment.email.toLowerCase() !== caller.email.toLowerCase()) {
      throw new ClinicError("appointment_not_found");
    }

    if (appointment.status !== "confirmed" || appointment.attendanceConfirmed) {
      throw new ClinicError("invalid_transition");
    }

    const remaining = hoursUntil(appointment.date, appointment.time);
    if (remaining <= 0) {
      throw new ClinicError("invalid_transition");
    }

    if (!caller?.isStaff) {
      const { attendanceConfirmWindowHours } = await getClinicSettings();
      if (remaining > attendanceConfirmWindowHours) {
        throw new ClinicError("confirmation_window_closed");
      }
    }

    const updated = await tx.appointment.updateMany({
      where: { id, status: "confirmed", attendanceConfirmed: false },
      data: { attendanceConfirmed: true, confirmedAt: new Date() },
    });
    if (updated.count === 0) {
      throw new ClinicError("invalid_transition");
    }

    return (await tx.appointment.findUnique({
      where: { id },
      include: APPOINTMENT_WITH_RELATIONS_INCLUDE,
    }))!;
  });
}

/**
 * Retroactively records a past-due ("expired") confirmed visit as completed/attended
 * when front-desk staff verify the patient attended despite missed logging or downtime.
 */
export async function recordExpiredAttendance(
  id: string,
  caller?: { email: string; isStaff: boolean; role?: Role },
  now = new Date()
) {
  if (!caller?.isStaff || caller.role === "doctor") {
    throw new ClinicForbiddenError("forbidden");
  }

  return await prisma.$transaction(async (tx) => {
    const appointment = await tx.appointment.findUnique({ where: { id } });
    if (!appointment) throw new ClinicError("appointment_not_found");

    const isExpired = isAppointmentExpired(
      appointment,
      now.getTime(),
      appointment.durationMinutes
    );
    const transition = resolveAppointmentTransition({
      role: caller.role ?? "admin",
      currentStatus: appointment.status,
      nextStatus: "completed",
      now,
      isExpired,
    });

    const updated = await tx.appointment.updateMany({
      where: { id, status: "confirmed" },
      data: {
        status: transition.status,
        completedAt: transition.completedAt ?? now,
        attendanceConfirmed: true,
        confirmedAt: appointment.confirmedAt ?? now,
      },
    });
    if (updated.count === 0) {
      throw new ClinicError("invalid_transition");
    }

    return (await tx.appointment.findUnique({
      where: { id },
      include: APPOINTMENT_WITH_RELATIONS_INCLUDE,
    }))!;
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
  cursor?: string;
}) {
  const dateFilter = buildDateFilter(filter);
  const boundedTake = Math.min(Math.max(1, filter?.take ?? 200), 200);
  const orderDirection = dateFilter ? "asc" : "desc";

  return await prisma.appointment.findMany({
    where: {
      email: filter?.email ? filter.email.toLowerCase() : undefined,
      doctorId: filter?.doctorId,
      date: dateFilter,
      status: filter?.status,
    },
    include: APPOINTMENT_WITH_RELATIONS_INCLUDE,
    take: boundedTake,
    ...(filter?.cursor ? { cursor: { id: filter.cursor }, skip: 1 } : {}),
    orderBy: [
      { date: orderDirection },
      { time: orderDirection },
      { id: orderDirection },
    ],
  });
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

    const isExpired = isAppointmentExpired(
      existing,
      now.getTime(),
      existing.durationMinutes
    );
    const transition = resolveAppointmentTransition({
      role,
      currentStatus: existing.status,
      nextStatus,
      now,
      isExpired,
    });

    const data: {
      status: string;
      checkedInAt?: Date | null;
      startedAt?: Date | null;
      completedAt?: Date | null;
      attendanceConfirmed?: boolean;
      confirmedAt?: Date | null;
    } = {
      status: transition.status,
    };
    if ("checkedInAt" in transition) data.checkedInAt = transition.checkedInAt;
    if ("startedAt" in transition) data.startedAt = transition.startedAt;
    if ("completedAt" in transition) data.completedAt = transition.completedAt;
    if (existing.status === "confirmed" && transition.status === "completed") {
      data.attendanceConfirmed = true;
      data.confirmedAt = existing.confirmedAt ?? now;
    }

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
      include: APPOINTMENT_WITH_RELATIONS_INCLUDE,
    });
    if (!fresh) {
      throw new ClinicError("appointment_not_found");
    }
    return fresh;
  });
}

export async function getAppointmentOwnershipInfo(id: string) {
  return await prisma.appointment.findUnique({
    where: { id },
    select: { id: true, email: true, doctorId: true },
  });
}

export async function markAppointmentCalendarSynced(id: string, googleEventId: string) {
  return await prisma.appointment.update({
    where: { id },
    data: { calendarSynced: true, googleEventId },
  });
}

export async function hasGoogleCalendarAccount(userId: string): Promise<boolean> {
  const googleAccount = await prisma.account.findFirst({
    where: { userId, providerId: "google" },
    select: { id: true },
  });
  return Boolean(googleAccount);
}
