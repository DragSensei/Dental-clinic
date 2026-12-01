import type { Metadata } from "next";
import { DoctorProfile, DoctorProfileFallback } from "@/features/public/doctor-profile";
import { dictionaries } from "@/i18n/dictionaries";
import { interpolate } from "@/i18n/format";
import { defaultLocale } from "@/i18n/locales";
import { findPublicDoctorById, loadPublicCatalog } from "@/server/public-catalog";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export async function generateStaticParams() {
  const { doctors } = await loadPublicCatalog();
  return doctors.map(({ id }) => ({ id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const { doctor } = await findPublicDoctorById(id);
  const pages = dictionaries[defaultLocale].meta.pages;
  if (!doctor) return pages.doctors;
  return {
    title: interpolate(pages.doctorDetail.title, { name: doctor.name }),
    description: doctor.bio || interpolate(pages.doctorDetail.description, { name: doctor.name, specialty: doctor.specialty }),
  };
}

async function ResolvedDoctorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { doctor, services } = await findPublicDoctorById(id);
  if (!doctor) notFound();
  return <DoctorProfile id={id} initialDoctor={doctor} initialServices={services} />;
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<DoctorProfileFallback />}><ResolvedDoctorPage params={params} /></Suspense>;
}
