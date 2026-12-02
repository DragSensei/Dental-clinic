import { ClinicError } from "@/lib/clinic-errors";
import { isAppointmentExpired } from "@/lib/clinic-time";

export const APPOINTMENT_STATUSES = [
  "confirmed",
  "checked_in",
  "in_progress",
  "completed",
  "no_show",
  "cancelled",
] as const;

export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];
export type EffectiveAppointmentStatus = AppointmentStatus | "expired";

export const ACTIVE_APPOINTMENT_STATUSES = [
  "confirmed",
  "checked_in",
  "in_progress",
] as const satisfies readonly AppointmentStatus[];

export const TERMINAL_APPOINTMENT_STATUSES = [
  "completed",
  "no_show",
  "cancelled",
] as const satisfies readonly AppointmentStatus[];

export const PATIENT_LOCKED_STATUSES = [
  "checked_in",
  "in_progress",
  "completed",
  "no_show",
  "cancelled",
] as const satisfies readonly AppointmentStatus[];

export type TransitionRole = "admin" | "doctor" | "receptionist";

const FRONT_DESK_TRANSITIONS: Readonly<Record<AppointmentStatus, readonly AppointmentStatus[]>> = {
  confirmed: ["checked_in", "no_show", "cancelled"],
  checked_in: ["confirmed"],
  in_progress: [],
  completed: [],
  no_show: [],
  cancelled: [],
};

const DOCTOR_TRANSITIONS: Readonly<Record<AppointmentStatus, readonly AppointmentStatus[]>> = {
  confirmed: ["in_progress", "no_show"],
  checked_in: ["in_progress"],
  in_progress: ["completed"],
  completed: [],
  no_show: [],
  cancelled: [],
};

export const APPOINTMENT_TRANSITIONS: Readonly<
  Record<TransitionRole, Readonly<Record<AppointmentStatus, readonly AppointmentStatus[]>>>
> = {
  admin: FRONT_DESK_TRANSITIONS,
  receptionist: FRONT_DESK_TRANSITIONS,
  doctor: DOCTOR_TRANSITIONS,
};

export function getEffectiveAppointmentStatus(
  appointment: {
    status: AppointmentStatus;
    date: string;
    time: string;
    durationMinutes?: number;
  },
  now = Date.now(),
  durationMinutes?: number
): EffectiveAppointmentStatus {
  return isAppointmentExpired(appointment, now, durationMinutes)
    ? "expired"
    : appointment.status;
}

export function getAllowedTransitions(
  role: string,
  currentStatus: string,
  options?: { isExpired?: boolean }
): readonly AppointmentStatus[] {
  if (role !== "admin" && role !== "receptionist" && role !== "doctor") {
    return [];
  }
  if (!APPOINTMENT_STATUSES.includes(currentStatus as AppointmentStatus)) {
    return [];
  }
  const base = APPOINTMENT_TRANSITIONS[role][currentStatus as AppointmentStatus];
  if (
    options?.isExpired &&
    currentStatus === "confirmed" &&
    (role === "admin" || role === "receptionist")
  ) {
    return ["completed", ...base];
  }
  return base;
}

export type AppointmentTransitionUpdate = {
  status: AppointmentStatus;
  checkedInAt?: Date | null;
  startedAt?: Date | null;
  completedAt?: Date | null;
};

/**
 * Validates an appointment status change against the canonical role transition matrix
 * and produces the corresponding lifecycle timestamp mutations.
 */
export function resolveAppointmentTransition({
  role,
  currentStatus,
  nextStatus,
  now = new Date(),
  isExpired = false,
}: {
  role: string;
  currentStatus: string;
  nextStatus: AppointmentStatus;
  now?: Date;
  isExpired?: boolean;
}): AppointmentTransitionUpdate {
  const allowed = getAllowedTransitions(role, currentStatus, { isExpired });
  if (!allowed.includes(nextStatus)) {
    throw new ClinicError("invalid_transition");
  }

  if (nextStatus === "checked_in") {
    return { status: "checked_in", checkedInAt: now };
  }
  if (nextStatus === "confirmed" && currentStatus === "checked_in") {
    return { status: "confirmed", checkedInAt: null };
  }
  if (nextStatus === "in_progress") {
    return { status: "in_progress", startedAt: now };
  }
  if (nextStatus === "completed") {
    return { status: "completed", completedAt: now };
  }
  return { status: nextStatus };
}
