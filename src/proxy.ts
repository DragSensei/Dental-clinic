import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { isActiveSessionUser, ROLES, type Role } from "@/lib/authz";

// There is no ?next= parameter and no other redirect,
// so no redirect loop and no open-redirect surface.
export type Gate = { kind: "next" } | { kind: "notFound" } | { kind: "redirect"; to: string };

export function getRoleHome(role: Role): string {
  switch (role) {
    case "admin":
      return "/admin/overview";
    case "doctor":
      return "/doctor/overview";
    case "receptionist":
      return "/receptionist/overview";
    case "patient":
      return "/patient/overview";
  }
}

export function decideGate(pathname: string, role: Role | null): Gate {
  if (pathname === "/admin/login") {
    return role
      ? { kind: "redirect", to: getRoleHome(role) }
      : { kind: "redirect", to: "/login" };
  }
  if (pathname === "/login") {
    return role ? { kind: "redirect", to: getRoleHome(role) } : { kind: "next" };
  }
  if (pathname === "/admin") return { kind: "notFound" }; // bare /admin is always 404 (existing contract)
  if (pathname.startsWith("/admin/")) return role === "admin" ? { kind: "next" } : { kind: "notFound" };
  if (pathname === "/doctor" || pathname.startsWith("/doctor/")) {
    return role === "doctor" ? { kind: "next" } : { kind: "notFound" };
  }
  if (pathname === "/receptionist" || pathname.startsWith("/receptionist/")) {
    return role === "receptionist" || role === "admin" ? { kind: "next" } : { kind: "notFound" };
  }
  if (pathname === "/patient" || pathname.startsWith("/patient/")) {
    return role === "patient" ? { kind: "next" } : { kind: "notFound" };
  }
  return { kind: "next" };
}

export async function proxy(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers }).catch(() => null);
  const u = session?.user as (Record<string, unknown> | undefined);
  const rawRole = typeof u?.role === "string" ? u.role : null;
  const role: Role | null = isActiveSessionUser(u)
    ? ROLES.includes(rawRole as Role)
      ? (rawRole as Role)
      : "patient"
    : null;

  const pathname = request.nextUrl.pathname;
  const decision = decideGate(pathname, role);

  if (decision.kind === "redirect") {
    return NextResponse.redirect(new URL(decision.to, request.url));
  }
  if (decision.kind === "notFound") {
    return NextResponse.rewrite(new URL("/__not-found", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin",
    "/admin/:path*",
    "/doctor",
    "/doctor/:path*",
    "/receptionist",
    "/receptionist/:path*",
    "/patient",
    "/patient/:path*",
    "/login",
  ],
};
