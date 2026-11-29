"use client";

import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { useSession } from "@/data/use-session";
import { useI18n } from "@/i18n/locale-provider";
import { PortalShell, PortalShellLoading, usePortalShell } from "@/components/shared/portal-shell";
import { clearDoctorPatientChartCache } from "./doctor-patient-chart";
import { clearDoctorOverviewCache } from "./doctor-working-hours";
import { DoctorSidebarContext } from "./doctor-sidebar-context";

function clearDoctorCaches() {
  clearDoctorOverviewCache();
  clearDoctorPatientChartCache();
}

export function DoctorLayoutShell({ children, sidebar }: { children: ReactNode; sidebar: ReactNode }) {
  const { signedInEmail, name, role, isPending, signOut } = useSession();
  const { isSigningOut, ...sidebarState } = usePortalShell(signOut, clearDoctorCaches);
  const { t } = useI18n();

  if (isPending || isSigningOut) {
    return <PortalShellLoading label={t.doctor.schedule.loading} />;
  }

  if (!signedInEmail || role !== "doctor") {
    notFound();
  }

  return (
    <DoctorSidebarContext.Provider value={{ ...sidebarState, signedInEmail, doctorName: name ?? signedInEmail }}>
      <PortalShell sidebar={sidebar} collapsed={sidebarState.collapsed} loadingLabel={t.doctor.schedule.loading}>
        {children}
      </PortalShell>
    </DoctorSidebarContext.Provider>
  );
}

export default DoctorLayoutShell;
