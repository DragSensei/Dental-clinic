import { ServiceDetail, ServiceDetailFallback } from "@/features/public/service-detail";
import { services } from "@/data/mock/catalog";
import { findPublicServiceById } from "@/server/public-catalog";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export function generateStaticParams() {
  return services.map(({ id }) => ({ id }));
}

async function ResolvedServicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { service, doctors } = await findPublicServiceById(id);
  if (!service) notFound();
  return <ServiceDetail id={id} initialService={service} initialDoctors={doctors} />;
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<ServiceDetailFallback />}><ResolvedServicePage params={params} /></Suspense>;
}
