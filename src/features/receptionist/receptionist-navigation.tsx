import { Suspense } from "react";
import { ReceptionistNavigationClient } from "./receptionist-navigation-client";

export function ReceptionistNavigation(props?: {
  collapsed?: boolean;
  onToggle?: () => void;
  signedInEmail?: string | null;
  userDisplayName?: string | null;
  role?: string | null;
  onSignOut?: () => void;
}) {
  return (
    <Suspense
      fallback={
        <aside
          aria-label="Receptionist Navigation"
          className="hidden self-start p-3 transition-[width] duration-300 motion-reduce:transition-none md:sticky md:top-14 md:block md:h-[calc(100vh-3.5rem)] md:w-[272px]"
        >
          <div className="h-full animate-pulse rounded-[2rem] border border-border bg-card" />
        </aside>
      }
    >
      <ReceptionistNavigationClient {...props} />
    </Suspense>
  );
}

export default ReceptionistNavigation;
