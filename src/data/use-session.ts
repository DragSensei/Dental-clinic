"use client";

import { useLayoutEffect } from "react";
import { ROLES, type AccountRole } from "@/data/clinic-contracts";
import { setClinicReadScope } from "@/data/clinic-repository";
import { authClient } from "@/lib/auth-client";

export type SessionState = {
  email: string | null;
  role: AccountRole | null;
  name?: string | null;
  isPending?: boolean;
};

/**
 * Resolves the appropriate dashboard route depending on the user's role.
 */
export function getDashboardRoute(role?: AccountRole | string | null): string {
  switch (role) {
    case "admin":
      return "/admin/overview";
    case "doctor":
      return "/doctor/overview";
    case "receptionist":
      return "/receptionist/overview";
    case "patient":
      return "/patient/overview";
    default:
      return "/login";
  }
}

/**
 * @deprecated Legacy session update retained for backwards compatibility with legacy callers.
 * Does not mutate storage; session state is managed via Better Auth.
 */
export function updateSession(
  email: string | null,
  role?: AccountRole,
  name?: string | null
) {
  // No-op: Better Auth cookies and server-side state are the single source of truth.
  void email;
  void role;
  void name;
}

export function useSession() {
  const { data, isPending } = authClient.useSession();
  const user = data?.user as (Record<string, unknown> | undefined);
  const isActive = Boolean(user && user.banned !== true && user.status !== "inactive");

  const email = isActive ? (user?.email as string) || null : null;
  const rawRole = typeof user?.role === "string" ? user.role : null;
  const role: AccountRole | null = isActive
    ? ROLES.includes(rawRole as AccountRole)
      ? (rawRole as AccountRole)
      : email
        ? "patient"
        : null
    : null;
  const name = isActive ? (user?.name as string) || null : null;
  const image = isActive && typeof user?.image === "string" && user.image.trim() ? user.image : null;
  const dashboardRoute = getDashboardRoute(role);

  useLayoutEffect(() => {
    if (!isPending) setClinicReadScope(email, role);
  }, [email, role, isPending]);

  return {
    signedInEmail: email,
    email,
    role,
    name,
    image,
    isPending,
    isLoggedIn: Boolean(email),
    dashboardRoute,
    signIn: async (
      emailOrOpts: string | { email: string; password?: string },
      passwordOrRole?: string | AccountRole
    ) => {
      if (typeof emailOrOpts === "object") {
        return await authClient.signIn.email({
          email: emailOrOpts.email,
          password: emailOrOpts.password || "",
        });
      }
      return await authClient.signIn.email({
        email: emailOrOpts,
        password: typeof passwordOrRole === "string" ? passwordOrRole : "",
      });
    },
    signOut: async () => {
      try {
        const result = await authClient.signOut();
        if (!result.error) setClinicReadScope(null, null);
      } catch (err) {
        console.error("Failed to sign out:", err);
      }
    },
  };
}
