import { Suspense, type ReactNode } from "react";
import { DoctorNavigation } from "@/features/doctor/doctor-navigation";
import { DoctorLayoutShell } from "@/features/doctor/doctor-layout-shell";

export default function DoctorLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[70vh] items-center justify-center">
          <div className="h-10 w-44 animate-pulse rounded-xl bg-muted" />
        </div>
      }
    >
      <DoctorLayoutShell sidebar={<DoctorNavigation />}>
        {children}
      </DoctorLayoutShell>
    </Suspense>
  );
}
