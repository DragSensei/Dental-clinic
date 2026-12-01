import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { ROLES, type Role } from "@/data/clinic-contracts";

export { ROLES, type Role };
export type AuthedUser = { id: string; email: string; role: Role; name: string };

declare const AUTHORIZED_PATIENT_SCOPE_BRAND: unique symbol;
/** Branded patient email scope constructed only by verified ownership resolvers in this module. */
export type AuthorizedPatientScope = string & {
  readonly [AUTHORIZED_PATIENT_SCOPE_BRAND]: true;
};

function brandAuthorizedPatientScope(email: string): AuthorizedPatientScope {
  return email.trim().toLowerCase() as AuthorizedPatientScope;
}

export class HttpError extends Error {
  constructor(public status: number, public code: string) {
    super(code);
  }
}

/** Returns true when a Better Auth session user record is present, unbanned, and active. */
export function isActiveSessionUser(
  u: Record<string, unknown> | undefined | null
): u is Record<string, unknown> {
  return Boolean(u && u.banned !== true && u.status !== "inactive");
}

/** Normalizes a session user record, returning null when absent or throwing 401 when banned/inactive. */
export function parseSessionUser(
  u: Record<string, unknown> | undefined | null
): AuthedUser | null {
  if (!u) return null;
  if (!isActiveSessionUser(u)) throw new HttpError(401, "unauthenticated");
  const role = ROLES.includes(u.role as Role) ? (u.role as Role) : "patient";
  return {
    id: String(u.id),
    email: String(u.email).trim().toLowerCase(),
    role,
    name: String(u.name ?? ""),
  };
}

/**
 * Returns the active session user, or null when unauthenticated.
 * Throws HttpError(401, "unauthenticated") if a session exists for a banned or inactive user.
 */
export async function getOptionalSession(request: Request): Promise<AuthedUser | null> {
  const session = await auth.api.getSession({ headers: request.headers }).catch(() => null);
  return parseSessionUser(session?.user as Record<string, unknown> | undefined);
}

/** Throws HttpError(401) when there is no valid, active, unbanned session. */
export async function requireSession(request: Request): Promise<AuthedUser> {
  const user = await getOptionalSession(request);
  if (!user) throw new HttpError(401, "unauthenticated");
  return user;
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

/** Verifies the doctor has at least one non-cancelled appointment with the patient and returns an authorized scope. */
export async function assertDoctorPatientRelation(
  doctorId: string,
  patientEmail: string
): Promise<AuthorizedPatientScope> {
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
  return brandAuthorizedPatientScope(normalizedEmail);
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

/**
 * Role-aware patient email resolution.
 * - Patients: always own email (404 on mismatch).
 * - Doctors: denied (403) when `allowDoctor` is false; otherwise requires active Doctor profile
 *   and an active non-cancelled appointment relation when `requireDoctorRelation` is true (default).
 * - Front desk (admin / receptionist): requires explicit email (400 email_required).
 */
export async function resolveAuthorizedPatientEmail(
  user: AuthedUser,
  requested: string | null | undefined,
  options?: { allowDoctor?: boolean; requireDoctorRelation?: boolean }
): Promise<AuthorizedPatientScope> {
  const allowDoctor = options?.allowDoctor ?? true;
  const requireDoctorRelation = options?.requireDoctorRelation ?? true;

  if (isDoctor(user)) {
    if (!allowDoctor) {
      throw new HttpError(403, "forbidden");
    }
    const doctor = requireDoctorRelation ? await requireDoctorRecord(user) : null;
    const target = resolvePatientEmail(user, requested);
    if (doctor) {
      return await assertDoctorPatientRelation(doctor.id, target);
    }
    return brandAuthorizedPatientScope(target);
  }

  return brandAuthorizedPatientScope(resolvePatientEmail(user, requested));
}

/** Returns an authorized scope bound strictly to the signed-in patient's own email (denies staff with 403). */
export function resolveOwnPatientScope(user: AuthedUser): AuthorizedPatientScope {
  if (isStaff(user)) {
    throw new HttpError(403, "forbidden");
  }
  return brandAuthorizedPatientScope(user.email);
}
