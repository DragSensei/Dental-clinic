import type { Metadata } from "next";
import { ServiceDetail, ServiceDetailFallback } from "@/features/public/service-detail";
import { dictionaries } from "@/i18n/dictionaries";
import { interpolate } from "@/i18n/format";
import { defaultLocale } from "@/i18n/locales";
import { findPublicServiceById, loadPublicCatalog } from "@/server/public-catalog";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export async function generateStaticParams() {
  const { services } = await loadPublicCatalog();
  return services.map(({ id }) => ({ id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const { service } = await findPublicServiceById(id);
  const pages = dictionaries[defaultLocale].meta.pages;
  if (!service) return pages.services;
  return {
    title: interpolate(pages.serviceDetail.title, { title: service.title }),
    description: service.description || interpolate(pages.serviceDetail.description, { title: service.title }),
  };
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
