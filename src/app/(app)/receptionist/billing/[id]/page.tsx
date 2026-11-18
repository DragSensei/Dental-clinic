import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { ReceptionistInvoiceDetail } from "@/features/receptionist/receptionist-invoice-detail";

export const instant = false;

type RouteProps = { params: Promise<{ id: string }> };

async function ResolvedInvoice({ params }: RouteProps) {
  const { id } = await params;
  return <ReceptionistInvoiceDetail id={id} />;
}

export default function ReceptionistInvoiceDetailPage({ params }: RouteProps) {
  return (
    <Suspense fallback={<Skeleton label="Loading invoice…" className="h-80 max-w-7xl rounded-2xl border border-border" />}>
      <ResolvedInvoice params={params} />
    </Suspense>
  );
}
