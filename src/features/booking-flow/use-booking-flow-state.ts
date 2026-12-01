"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  getAvailableDatesForAnyDoctor,
  getAvailableSlots,
  getAvailableSlotsForAnyDoctor,
} from "@/data/clinic-repository";
import type { Appointment, BookingDetails } from "@/data/clinic-contracts";
import { useClinic } from "@/data/use-clinic";
import { useSession } from "@/data/use-session";
import type { ErrorKey } from "@/i18n/dictionaries";
import { errorKeyFrom } from "@/i18n/errors";
import { useI18n } from "@/i18n/locale-provider";
import {
  buildBookingStepSearchParams,
  isValidContact,
  parseBookingStep,
  reconcileBookingQuerySelection,
  resolveAssignedDoctorId,
  resolveBookingStepGuard,
  resolveInitialDoctorId,
  resolveInitialServiceId,
  type AnyDoctorSlot,
  type BookingContact,
} from "./booking-helpers";

export function focusBelowStickyHeader(element: HTMLElement | null) {
  if (!element) return;
  element.focus({ preventScroll: true });
  element.scrollIntoView({ block: "start", behavior: "auto" });
}

export function focusBookingStep(element: HTMLElement | null) {
  if (!element) return;
  element.focus({ preventScroll: true });
  element.scrollIntoView({
    block: "center",
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
  });
}

export function useBookingFlowState() {
  const router = useRouter();
  const query = useSearchParams();
  const { appointments, services, doctors, accounts, bookAppointment } = useClinic();
  const { signedInEmail, name: sessionName, role, isLoggedIn } = useSession();
  const { locale, t } = useI18n();
  const steps = t.booking.steps;
  const requestedService = query.get("serviceId") || query.get("service") || "";
  const requestedDoctor = query.get("doctorId") || query.get("doctor") || "";
  const requestedDate = query.get("date") || "";
  const requestedTime = query.get("time") || "";
  const requestStep = query.get("step") ?? "0";
  const entryParamsRef = useRef({
    service: requestedService,
    doctor: requestedDoctor,
    date: requestedDate,
    time: requestedTime,
  });

  const [serviceId, setServiceId] = useState(() =>
    resolveInitialServiceId(services, requestedService)
  );
  const [doctorId, setDoctorId] = useState(() =>
    resolveInitialDoctorId(services, doctors, requestedService, requestedDoctor)
  );
  const [date, setDate] = useState(requestedDate);
  const [time, setTime] = useState(requestedTime);
  const [contact, setContact] = useState<BookingContact>({
    patientName: "",
    email: "",
    phone: "",
  });
  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const [error, setError] = useState<ErrorKey | "">("");
  const [highlightContactErrors, setHighlightContactErrors] = useState(false);
  const [pending, setPending] = useState(false);
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [slotResult, setSlotResult] = useState<{ key: string; slots: AnyDoctorSlot[] } | null>(
    null
  );
  const headingRef = useRef<HTMLHeadingElement>(null);
  const hasMountedStepRef = useRef(false);

  const service = services.find((item) => item.id === serviceId);
  const step = parseBookingStep(requestStep, steps.length);
  const selectedDate = useMemo(
    () => (availableDates.includes(date) ? date : ""),
    [availableDates, date]
  );
  const slotKey = `${serviceId}|${selectedDate}`;
  const anyDoctorSlots = useMemo(
    () => (slotResult?.key === slotKey ? slotResult.slots : []),
    [slotResult, slotKey]
  );
  const availableSlots = useMemo(
    () => anyDoctorSlots.map((slot) => slot.time),
    [anyDoctorSlots]
  );

  const resolvedDoctorId = useMemo(
    () =>
      resolveAssignedDoctorId({
        serviceId,
        doctorId,
        doctors,
        selectedDate,
        time,
        anyDoctorSlots,
        getDoctorSlots: getAvailableSlots,
      }),
    [serviceId, doctorId, doctors, selectedDate, time, anyDoctorSlots]
  );

  const doctor = doctors.find((item) => item.id === resolvedDoctorId);

  // When logged in via useSession(), auto-populate contact from the signed-in account
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (signedInEmail && !contact.email) {
        const matched = accounts.find(
          (a) => a.email.toLowerCase() === signedInEmail.toLowerCase()
        );
        setContact((prev) => ({
          patientName: prev.patientName || sessionName || matched?.name || "",
          email: prev.email || signedInEmail,
          phone: prev.phone || matched?.phone || "",
        }));
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [signedInEmail, sessionName, accounts, contact.email]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const previous = entryParamsRef.current;
      const requested = {
        service: requestedService,
        doctor: requestedDoctor,
        date: requestedDate,
        time: requestedTime,
      };
      const reconciled = reconcileBookingQuerySelection({
        requested,
        previous,
        current: { serviceId, doctorId, date, time },
        services,
        doctors,
      });
      entryParamsRef.current = requested;

      if (reconciled.changed) {
        setServiceId(reconciled.serviceId);
        setDoctorId(reconciled.doctorId);
        setDate(reconciled.date);
        setTime(reconciled.time);
        setError("");
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [
    requestedService,
    requestedDoctor,
    requestedDate,
    requestedTime,
    serviceId,
    doctorId,
    date,
    time,
    services,
    doctors,
  ]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (!serviceId && services.length > 0) {
        setServiceId(services[0].id);
      } else if (serviceId && !services.some((item) => item.id === serviceId)) {
        setServiceId(services[0]?.id ?? "");
        setDoctorId("");
        setDate("");
        setTime("");
        setError("service_removed");
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [serviceId, services]);

  const setStep = (next: number) => {
    const params = buildBookingStepSearchParams({
      step: next,
      serviceId,
      doctorId: resolvedDoctorId,
      date: selectedDate || date,
      time,
    });
    router.push(`/book?${params.toString()}`, { scroll: false });
    setError("");
  };

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const redirectStep = resolveBookingStepGuard({
        step,
        hasAppointment: Boolean(appointment),
        hasService: Boolean(service),
        date,
        time,
        contact,
      });
      if (redirectStep !== null) {
        setStep(redirectStep);
      }
    });
    return () => cancelAnimationFrame(frame);
    // The current URL is authoritative; selections stay in component memory on query navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  useEffect(() => {
    if (!hasMountedStepRef.current) {
      hasMountedStepRef.current = true;
      return;
    }
    if (step === 4) return;
    const frame = requestAnimationFrame(() => focusBookingStep(headingRef.current));
    return () => cancelAnimationFrame(frame);
  }, [step]);

  useEffect(() => {
    if (!serviceId) return;
    const frame = requestAnimationFrame(() => {
      const dates = getAvailableDatesForAnyDoctor(serviceId);
      setAvailableDates(dates);
      if (dates.length > 0 && (!date || !dates.includes(date))) {
        setDate(dates[0]);
        setTime("");
        setDoctorId("");
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [serviceId, services, doctors, date]);

  useEffect(() => {
    if (!selectedDate || !serviceId) return;
    const key = slotKey;
    const frame = requestAnimationFrame(() => {
      setSlotResult({ key, slots: getAvailableSlotsForAnyDoctor(serviceId, selectedDate) });
    });
    return () => cancelAnimationFrame(frame);
  }, [appointments, services, doctors, selectedDate, serviceId, slotKey]);

  const selectService = (id: string) => {
    setServiceId(id);
    setDoctorId("");
    setDate("");
    setTime("");
    setError("");
  };

  const selectDate = (value: string) => {
    setDate(value);
    setTime("");
    setDoctorId("");
  };

  const selectTime = (value: string) => {
    const matched = anyDoctorSlots.find((s) => s.time === value);
    setTime(value);
    setDoctorId(matched?.doctorId ?? "");
  };

  const retry = () => {
    if (error === "invalid_contact" || !isValidContact(contact)) {
      setHighlightContactErrors(true);
      setStep(2);
      return;
    }
    setError("");
    if (selectedDate && serviceId) {
      setSlotResult({ key: slotKey, slots: getAvailableSlotsForAnyDoctor(serviceId, selectedDate) });
    }
    focusBelowStickyHeader(headingRef.current);
  };

  const submitBooking = async (): Promise<Appointment | null> => {
    if (!service || !resolvedDoctorId || !selectedDate || !time) return null;
    setPending(true);
    setError("");
    const input: BookingDetails = {
      serviceId,
      doctorId: resolvedDoctorId,
      date: selectedDate,
      time,
      ...contact,
    };
    try {
      return await bookAppointment(input);
    } catch (cause) {
      setError(errorKeyFrom(cause, "submit_failed"));
      return null;
    } finally {
      setPending(false);
    }
  };

  const completeGuestBooking = (booked: Appointment) => {
    setAppointment(booked);
    setStep(4);
  };

  const restart = () => {
    setAppointment(null);
    setServiceId(services[0]?.id ?? "");
    setDoctorId("");
    setDate("");
    setTime("");
    setContact({ patientName: "", email: "", phone: "" });
    setHighlightContactErrors(false);
    setStep(0);
  };

  return {
    router,
    services,
    signedInEmail,
    sessionName,
    role,
    isLoggedIn,
    locale,
    t,
    steps,
    step,
    serviceId,
    service,
    doctor,
    resolvedDoctorId,
    availableDates,
    selectedDate,
    availableSlots,
    time,
    contact,
    appointment,
    error,
    highlightContactErrors,
    pending,
    headingRef,
    setStep,
    setContact,
    setError,
    setHighlightContactErrors,
    selectService,
    selectDate,
    selectTime,
    retry,
    submitBooking,
    completeGuestBooking,
    restart,
  };
}
