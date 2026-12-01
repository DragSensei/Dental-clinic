import type { Appointment, Doctor, Service } from "@/data/clinic-contracts";
import { clinicInstant } from "@/lib/clinic-time";

export type BookingContact = {
  patientName: string;
  email: string;
  phone: string;
};

export type AnyDoctorSlot = {
  time: string;
  doctorId: string;
  doctorName: string;
};

export type BookingQuerySnapshot = {
  service: string;
  doctor: string;
  date: string;
  time: string;
};

export const isValidName = (value: string): boolean => value.trim().length > 0;
export const isValidEmail = (value: string): boolean => /^\S+@\S+\.\S+$/.test(value.trim());
export const isValidPhone = (value: string): boolean => /^[+0-9 ()-]{6,24}$/.test(value.trim());

export function isValidContact(contact: BookingContact): boolean {
  return (
    isValidName(contact.patientName) &&
    isValidEmail(contact.email) &&
    isValidPhone(contact.phone)
  );
}

export function parseBookingStep(rawStep: string | null | undefined, stepCount: number): number {
  const parsedStep = Number(rawStep ?? "0");
  return Number.isInteger(parsedStep) && parsedStep >= 0 && parsedStep < stepCount
    ? parsedStep
    : 0;
}

export function resolveInitialServiceId(
  services: readonly Pick<Service, "id">[],
  requestedService: string
): string {
  return services.some((item) => item.id === requestedService)
    ? requestedService
    : (services[0]?.id ?? "");
}

export function resolveInitialDoctorId(
  services: readonly Pick<Service, "id">[],
  doctors: readonly Pick<Doctor, "id" | "serviceIds">[],
  requestedService: string,
  requestedDoctor: string
): string {
  const resolvedServiceId = resolveInitialServiceId(services, requestedService);
  const doctor = doctors.find((item) => item.id === requestedDoctor);
  return doctor && (!resolvedServiceId || doctor.serviceIds.includes(resolvedServiceId))
    ? requestedDoctor
    : "";
}

export function resolveAssignedDoctorId({
  serviceId,
  doctorId,
  doctors,
  selectedDate,
  time,
  anyDoctorSlots,
  getDoctorSlots,
}: {
  serviceId: string;
  doctorId: string;
  doctors: readonly Pick<Doctor, "id" | "serviceIds">[];
  selectedDate: string;
  time: string;
  anyDoctorSlots: readonly AnyDoctorSlot[];
  getDoctorSlots: (serviceId: string, doctorId: string, date: string) => readonly string[];
}): string {
  if (!serviceId) return "";
  const currentDoctor = doctors.find((item) => item.id === doctorId);
  const matchesSelectedService = Boolean(
    currentDoctor && currentDoctor.serviceIds.includes(serviceId)
  );
  if (
    matchesSelectedService &&
    (!selectedDate || !time || getDoctorSlots(serviceId, doctorId, selectedDate).includes(time))
  ) {
    return doctorId;
  }
  const slotMatch = anyDoctorSlots.find((slot) => slot.time === time);
  if (slotMatch) return slotMatch.doctorId;
  return doctors.find((item) => item.serviceIds.includes(serviceId))?.id ?? "";
}

export function reconcileBookingQuerySelection({
  requested,
  previous,
  current,
  services,
  doctors,
}: {
  requested: BookingQuerySnapshot;
  previous: BookingQuerySnapshot;
  current: { serviceId: string; doctorId: string; date: string; time: string };
  services: readonly Pick<Service, "id">[];
  doctors: readonly Pick<Doctor, "id" | "serviceIds">[];
}): {
  changed: boolean;
  serviceId: string;
  doctorId: string;
  date: string;
  time: string;
} {
  const serviceChanged = requested.service !== previous.service;
  const doctorChanged = requested.doctor !== previous.doctor;
  const dateChanged = requested.date !== previous.date;
  const timeChanged = requested.time !== previous.time;

  if (!serviceChanged && !doctorChanged && !dateChanged && !timeChanged) {
    return { changed: false, ...current };
  }

  let nextServiceId = current.serviceId;
  let nextDoctorId = current.doctorId;
  let nextDate = current.date;
  let nextTime = current.time;

  if (requested.service && (serviceChanged || !nextServiceId)) {
    if (services.some((item) => item.id === requested.service)) {
      nextServiceId = requested.service;
    }
  }

  if (doctorChanged && requested.doctor) {
    nextDoctorId = doctors.some((item) => item.id === requested.doctor) ? requested.doctor : "";
  }

  const nextDoctor = doctors.find((item) => item.id === nextDoctorId);
  if (nextDoctor && nextServiceId && !nextDoctor.serviceIds.includes(nextServiceId)) {
    nextDoctorId = "";
  }

  if (dateChanged && requested.date) nextDate = requested.date;
  if (timeChanged && requested.time) nextTime = requested.time;

  const changed =
    nextServiceId !== current.serviceId ||
    nextDoctorId !== current.doctorId ||
    nextDate !== current.date ||
    nextTime !== current.time;

  return {
    changed,
    serviceId: nextServiceId,
    doctorId: nextDoctorId,
    date: nextDate,
    time: nextTime,
  };
}

export function resolveBookingStepGuard({
  step,
  hasAppointment,
  hasService,
  date,
  time,
  contact,
}: {
  step: number;
  hasAppointment: boolean;
  hasService: boolean;
  date: string;
  time: string;
  contact: BookingContact;
}): number | null {
  if (step === 4 && !hasAppointment) {
    return contact.patientName && contact.email && contact.phone ? 3 : 2;
  }
  if (step > 0 && !hasService) {
    return 0;
  }
  if (step > 1 && (!date || !time)) {
    return 1;
  }
  if (step > 2 && (!contact.patientName || !contact.email || !contact.phone)) {
    return 2;
  }
  return null;
}

export function canContinueBookingStep({
  step,
  hasService,
  resolvedDoctorId,
  selectedDate,
  time,
  availableSlots,
}: {
  step: number;
  hasService: boolean;
  resolvedDoctorId: string;
  selectedDate: string;
  time: string;
  availableSlots: readonly string[];
}): boolean {
  if (step === 0) return hasService;
  if (step === 1) {
    return Boolean(hasService && resolvedDoctorId && selectedDate && availableSlots.includes(time));
  }
  return true;
}

export function buildBookingStepSearchParams({
  step,
  serviceId,
  doctorId,
  date,
  time,
}: {
  step: number;
  serviceId: string;
  doctorId: string;
  date: string;
  time: string;
}): URLSearchParams {
  const params = new URLSearchParams({ step: String(step) });
  if (serviceId) params.set("serviceId", serviceId);
  if (doctorId) params.set("doctorId", doctorId);
  if (date) params.set("date", date);
  if (time) params.set("time", time);
  return params;
}

export function buildGoogleCalendarTemplateUrl(
  appointment: Pick<Appointment, "id" | "date" | "time">,
  service: string,
  doctor: string,
  durationMinutes: number
): string {
  const toGCal = (ms: number) =>
    new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const startMs = clinicInstant(appointment.date, appointment.time);
  const endMs = startMs + Math.max(15, durationMinutes) * 60_000;
  const dates = `${toGCal(startMs)}/${toGCal(endMs)}`;
  const details = `Appointment with ${doctor} at BlueHaven Dental Clinic (Ref #${appointment.id}).`;
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
    `Dental Appointment - ${service}`
  )}&dates=${dates}&details=${encodeURIComponent(details)}&location=${encodeURIComponent(
    "BlueHaven Dental Clinic, Makram Ebeid, Nasr City, Cairo"
  )}`;
}
