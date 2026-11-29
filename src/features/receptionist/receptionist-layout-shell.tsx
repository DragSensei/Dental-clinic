"use client";

import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { useSession } from "@/data/use-session";
import { useI18n } from "@/i18n/locale-provider";
import { PortalShell, PortalShellLoading, usePortalShell } from "@/components/shared/portal-shell";
import { invalidateReceptionistCache } from "./receptionist-shared";
import { ReceptionistSidebarContext } from "./receptionist-sidebar-context";

export function ReceptionistLayoutShell({ children, sidebar }: { children: ReactNode; sidebar: ReactNode }) {
  const { signedInEmail, name, role, isPending, signOut } = useSession();
  const { isSigningOut, ...sidebarState } = usePortalShell(signOut, invalidateReceptionistCache);
  const { t } = useI18n();

  if (isPending || isSigningOut) {
    return <PortalShellLoading label={t.receptionist.loading} />;
  }

  if (!signedInEmail || (role !== "receptionist" && role !== "admin")) {
    notFound();
  }

  return (
    <ReceptionistSidebarContext.Provider value={{ ...sidebarState, signedInEmail, userDisplayName: name ?? signedInEmail, role }}>
      <PortalShell sidebar={sidebar} collapsed={sidebarState.collapsed} loadingLabel={t.receptionist.loading}>
        {children}
      </PortalShell>
    </ReceptionistSidebarContext.Provider>
  );
}

export default ReceptionistLayoutShell;
