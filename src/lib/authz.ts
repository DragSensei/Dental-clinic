import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";

export type Role = "admin" | "doctor" | "receptionist" | "patient";
export type AuthedUser = { id: string; email: string; role: Role; name: string };

export class HttpError extends Error {
  constructor(public status: number, public code: string) {
    super(code);
  }
}

export const ROLES: readonly Role[] = ["admin", "doctor", "receptionist", "patient"];

/** Returns true when a Better Auth session user record is present, unbanned, and active. */
export function isActiveSessionUser(
  u: Record<string, unknown> | undefined | null
): u is Record<string, unknown> {
  return Boolean(u && u.banned !== true && u.status !== "inactive");
}

/** Throws HttpError(401) when there is no valid, active, unbanned session. */
export async function requireSession(request: Request): Promise<AuthedUser> {
  const session = await auth.api.getSession({ headers: request.headers }).catch(() => null);
  const u = session?.user as (Record<string, unknown> | undefined);
  if (!u || !isActiveSessionUser(u)) throw new HttpError(401, "unauthenticated");
  const role = ROLES.includes(u.role as Role) ? (u.role as Role) : "patient";
  return {
    id: String(u.id),
    email: String(u.email).trim().toLowerCase(),
    role,
    name: String(u.name ?? ""),
  };
}

/** Throws 401 if not signed in, 403 if signed in with the wrong role. */
export async function requireRole(request: Request, allowed: readonly Role[]): Promise<AuthedUser> {
  const user = await requireSession(request);
  if (!allowed.includes(user.role)) throw new HttpError(403, "forbidden");
  return user;
}

export const isAdmin = (u: AuthedUser) => u.role === "admin";
export const isDoctor = (u: AuthedUser) => u.role === "doctor";
export const isReceptionist = (u: AuthedUser) => u.role === "receptionist";
export const isFrontDesk = (u: AuthedUser) => u.role === "admin" || u.role === "receptionist";
export const isStaff = (u: AuthedUser) =>
  u.role === "admin" || u.role === "doctor" || u.role === "receptionist";

/** Loads the active Doctor profile linked to a doctor user, or throws 403. */
export async function requireDoctorRecord(user: AuthedUser) {
  if (user.role !== "doctor") {
    throw new HttpError(403, "forbidden");
  }
  const doctor = await prisma.doctor.findUnique({
    where: { userId: user.id },
  });
  if (!doctor || doctor.status === "inactive") {
    throw new HttpError(403, "forbidden");
  }
  return doctor;
}

/** Verifies the doctor has at least one non-cancelled appointment with the patient. */
export async function assertDoctorPatientRelation(
  doctorId: string,
  patientEmail: string
): Promise<void> {
  const normalizedEmail = patientEmail.trim().toLowerCase();
  if (!normalizedEmail) {
    throw new HttpError(403, "forbidden");
  }
  const relation = await prisma.appointment.findFirst({
    where: {
      doctorId,
      email: normalizedEmail,
      status: { not: "cancelled" },
    },
    select: { id: true },
  });
  if (!relation) {
    throw new HttpError(403, "forbidden");
  }
}

/**
 * Resolves which patient email a request may act on.
 * Patients: always their own email. If they pass someone else's, throw 404, not 403, so the endpoint can't confirm another patient exists.
 * Staff: must pass an explicit email.
 */
export function resolvePatientEmail(user: AuthedUser, requested: string | null | undefined): string {
  const wanted = requested?.trim().toLowerCase() || null;
  if (isStaff(user)) {
    if (!wanted) throw new HttpError(400, "email_required");
    return wanted;
  }
  if (wanted && wanted !== user.email) throw new HttpError(404, "not_found");
  return user.email;
}
