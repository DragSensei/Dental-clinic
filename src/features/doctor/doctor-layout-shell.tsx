"use client";

import { Suspense, useState, type ReactNode } from "react";
import { notFound, useRouter } from "next/navigation";
import { useSession } from "@/data/use-session";
import { useI18n } from "@/i18n/locale-provider";
import { PortalMainContent } from "@/components/shared/portal-navigation-context";
import { clearDoctorPatientChartCache } from "./doctor-patient-chart";
import { clearDoctorOverviewCache } from "./doctor-working-hours";
import { DoctorSidebarContext } from "./doctor-sidebar-context";

export function DoctorLayoutShell({
  children,
  sidebar,
}: {
  children: ReactNode;
  sidebar: ReactNode;
}) {
  const router = useRouter();
  const { signedInEmail, name, role, isPending, signOut } = useSession();
  const [collapsed, setCollapsed] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const { t } = useI18n();

  if (isPending || isSigningOut) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <p
          role="status"
          className="animate-pulse rounded-xl bg-muted p-4 text-sm text-muted-foreground"
        >
          {t.doctor.schedule.loading}
        </p>
      </div>
    );
  }

  if (!signedInEmail || role !== "doctor") {
    notFound();
  }

  const handleSignOut = async () => {
    setIsSigningOut(true);
    clearDoctorOverviewCache();
    clearDoctorPatientChartCache();
    try {
      await signOut();
    } catch (e) {
      console.warn("SignOut API failed, redirecting:", e);
    }
    router.replace("/");
  };

  return (
    <DoctorSidebarContext.Provider
      value={{
        collapsed,
        onToggle: () => setCollapsed((v) => !v),
        signedInEmail,
        doctorName: name ?? signedInEmail,
        onSignOut: handleSignOut,
      }}
    >
      <div
        className={`w-full flex-1 md:grid ${
          collapsed
            ? "md:grid-cols-[88px_minmax(0,1fr)]"
            : "md:grid-cols-[272px_minmax(0,1fr)]"
        } min-h-[calc(100vh-3.5rem)] transition-[grid-template-columns] duration-300 motion-reduce:transition-none`}
      >
        <Suspense
          fallback={
            <aside
              aria-hidden="true"
              className={`hidden self-start p-3 transition-[width] duration-300 motion-reduce:transition-none md:sticky md:top-14 md:block md:h-[calc(100vh-3.5rem)] ${
                collapsed ? "md:w-[88px]" : "md:w-[272px]"
              }`}
            >
              <div className="h-full rounded-[2rem] border border-border bg-card" />
            </aside>
          }
        >
          {sidebar}
        </Suspense>

        <main className="min-h-[70vh] min-w-0 px-4 pt-8 pb-24 sm:px-6 sm:pt-10 md:py-10 lg:px-8">
          <PortalMainContent loadingLabel={t.doctor.schedule.loading}>
            {children}
          </PortalMainContent>
        </main>
      </div>
    </DoctorSidebarContext.Provider>
  );
}

export default DoctorLayoutShell;
