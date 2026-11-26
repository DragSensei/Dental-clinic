import { DoctorProfile, DoctorProfileFallback } from "@/features/public/doctor-profile";
import { doctors } from "@/data/mock/catalog";
import { findPublicDoctorById } from "@/server/public-catalog";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export function generateStaticParams() {
  return doctors.map(({ id }) => ({ id }));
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
