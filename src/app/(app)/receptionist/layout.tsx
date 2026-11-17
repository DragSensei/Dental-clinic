import { Suspense, type ReactNode } from "react";
import { ReceptionistNavigation } from "@/features/receptionist/receptionist-navigation";
import { ReceptionistLayoutShell } from "@/features/receptionist/receptionist-layout-shell";

export default function ReceptionistLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[70vh] items-center justify-center">
          <div className="h-10 w-44 animate-pulse rounded-xl bg-muted" />
        </div>
      }
    >
      <ReceptionistLayoutShell sidebar={<ReceptionistNavigation />}>
        {children}
      </ReceptionistLayoutShell>
    </Suspense>
  );
}
