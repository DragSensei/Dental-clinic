"use client";

import { useEffect, type ReactNode } from "react";
import { notFound, usePathname } from "next/navigation";
import { useSession } from "@/data/use-session";
import { hydrateAppointments, hydratePatientData } from "@/data/clinic-repository";
import { useI18n } from "@/i18n/locale-provider";
import { PortalShell, PortalShellLoading, usePortalShell } from "@/components/shared/portal-shell";
import { PatientSidebarContext } from "./patient-sidebar-context";

export function PatientLayoutShell({ children, sidebar }: { children: ReactNode; sidebar: ReactNode }) {
  const pathname = usePathname();
  const { signedInEmail, name, role, isPending, signOut } = useSession();
  const { isSigningOut, ...sidebarState } = usePortalShell(signOut);
  const { t } = useI18n();

  useEffect(() => {
    if (signedInEmail && role === "patient") {
      void hydrateAppointments();
      void hydratePatientData(signedInEmail);
    }
  }, [signedInEmail, role]);

  if (pathname === "/patient") {
    notFound();
  }

  if (isPending || isSigningOut) {
    return <PortalShellLoading label={`${t.system.loading}...`} />;
  }

  if (!signedInEmail || role !== "patient") {
    notFound();
  }

  return (
    <PatientSidebarContext.Provider value={{ ...sidebarState, signedInEmail, userDisplayName: name ?? signedInEmail }}>
      <PortalShell sidebar={sidebar} collapsed={sidebarState.collapsed} loadingLabel={t.system.loading}>
        {children}
      </PortalShell>
    </PatientSidebarContext.Provider>
  );
}

export default PatientLayoutShell;
