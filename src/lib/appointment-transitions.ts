import { ClinicError } from "@/lib/clinic-errors";

export const APPOINTMENT_STATUSES = [
  "confirmed",
  "checked_in",
  "in_progress",
  "completed",
  "no_show",
  "cancelled",
] as const;

export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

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

export function getAllowedTransitions(
  role: string,
  currentStatus: string
): readonly AppointmentStatus[] {
  if (role !== "admin" && role !== "receptionist" && role !== "doctor") {
    return [];
  }
  if (!APPOINTMENT_STATUSES.includes(currentStatus as AppointmentStatus)) {
    return [];
  }
  return APPOINTMENT_TRANSITIONS[role][currentStatus as AppointmentStatus];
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
}: {
  role: string;
  currentStatus: string;
  nextStatus: AppointmentStatus;
  now?: Date;
}): AppointmentTransitionUpdate {
  const allowed = getAllowedTransitions(role, currentStatus);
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
