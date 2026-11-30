"use client";

import { useEffect, type ReactNode } from "react";
import { notFound, redirect, usePathname } from "next/navigation";
import { useSession } from "@/data/use-session";
import { hydrateAccounts, hydrateAppointments } from "@/data/clinic-repository";
import { useI18n } from "@/i18n/locale-provider";
import { PortalShell, PortalShellLoading, usePortalShell } from "@/components/shared/portal-shell";
import { AdminSidebarContext } from "./admin-sidebar-context";

export function AdminLayoutShell({ children, sidebar }: { children: ReactNode; sidebar: ReactNode }) {
  const pathname = usePathname();
  const { signedInEmail, signOut, role, isPending } = useSession();
  const { isSigningOut, ...sidebarState } = usePortalShell(signOut);
  const { t } = useI18n();

  useEffect(() => {
    if (signedInEmail && (role === "admin" || role === "doctor")) {
      void hydrateAppointments();
      if (role === "admin") {
        void hydrateAccounts();
      }
    }
  }, [signedInEmail, role]);

  if (pathname === "/admin") {
    notFound();
  }

  if (isPending || isSigningOut) {
    return <PortalShellLoading label={t.admin.layout.loading} />;
  }

  if (!signedInEmail) {
    if (pathname === "/admin/login") {
      redirect("/login");
    }
    notFound();
  }

  // Defence in depth: only admin or doctor can access admin areas
  if (role !== "admin" && role !== "doctor") {
    notFound();
  }

  if (pathname === "/admin/login") {
    redirect("/login");
  }

  return (
    <AdminSidebarContext.Provider value={{ ...sidebarState, signedInEmail }}>
      <PortalShell sidebar={sidebar} collapsed={sidebarState.collapsed} loadingLabel={t.admin.layout.loading}>
        {children}
      </PortalShell>
    </AdminSidebarContext.Provider>
  );
}
