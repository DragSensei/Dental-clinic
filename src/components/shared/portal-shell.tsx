"use client";

import { Suspense, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { PortalMainContent } from "./portal-navigation-context";

export function usePortalShell(signOut: () => Promise<void>, beforeSignOut?: () => void) {
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const onSignOut = async () => {
    setIsSigningOut(true);
    beforeSignOut?.();
    try {
      await signOut();
    } catch (error) {
      console.warn("SignOut API failed, redirecting:", error);
    }
    router.replace("/");
  };

  return { collapsed, isSigningOut, onToggle: () => setCollapsed((value) => !value), onSignOut };
}

export function PortalShellLoading({ label }: { label: string }) {
  return (
    <div className="flex min-h-[calc(70vh)] items-center justify-center">
      <p role="status" className="animate-pulse rounded-xl bg-muted p-4 text-sm text-muted-foreground">
        {label}
      </p>
    </div>
  );
}

export function PortalShell({
  children,
  sidebar,
  collapsed,
  loadingLabel,
}: {
  children: ReactNode;
  sidebar: ReactNode;
  collapsed: boolean;
  loadingLabel: string;
}) {
  return (
    <div
      className={`w-full flex-1 md:grid ${
        collapsed ? "md:grid-cols-[88px_minmax(0,1fr)]" : "md:grid-cols-[272px_minmax(0,1fr)]"
      } min-h-[calc(100vh-3.5rem)] transition-[grid-template-columns] duration-300 motion-reduce:transition-none`}
    >
      <Suspense
        fallback={
          <aside
            aria-hidden="true"
            className={`hidden self-start p-3 transition-[width] duration-300 motion-reduce:transition-none md:sticky md:top-14 md:block md:h-[calc(100vh-3.5rem)] ${
              collapsed ? "md:w-22" : "md:w-68"
            }`}
          >
            <div className="h-full rounded-4xl border border-border bg-card" />
          </aside>
        }
      >
        {sidebar}
      </Suspense>
      <main className="min-h-[calc(70vh)] min-w-0 px-4 pt-8 pb-24 sm:px-6 sm:pt-10 md:py-10 lg:px-8">
        <PortalMainContent loadingLabel={loadingLabel}>{children}</PortalMainContent>
      </main>
    </div>
  );
}
