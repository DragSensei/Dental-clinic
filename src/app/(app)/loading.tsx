import { PortalRouteSkeleton } from "@/components/shared/portal-route-skeleton";

export default function AppLoading() {
  return (
    <main className="page-shell flex-1 py-10">
      <PortalRouteSkeleton variant="overview" />
    </main>
  );
}
