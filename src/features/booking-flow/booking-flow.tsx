"use client";

import { ArrowLeft, ArrowRight, Stethoscope } from "lucide-react";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { Button } from "@/components/ui/button";
import { localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { BookingAccountBanner } from "./booking-banners";
import { BookingConfirmation } from "./booking-confirmation";
import { canContinueBookingStep } from "./booking-helpers";
import { BookingProgress } from "./booking-progress";
import { BookingReview } from "./booking-review";
import { ContactFields } from "./contact-fields";
import { DateChoices } from "./date-choices";
import { ServiceChoices } from "./service-choices";
import { useBookingFlowState } from "./use-booking-flow-state";

export function BookingFallback() {
  const { t } = useI18n();
  return (
    <main className="min-h-screen bg-background p-6">
      <p role="status" className="mx-auto max-w-5xl text-muted-foreground">
        {t.booking.loading}
      </p>
    </main>
  );
}

export function BookingFlow() {
  const {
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
  } = useBookingFlowState();

  const submit = async () => {
    const booked = await submitBooking();
    if (!booked) return;
    if (isLoggedIn && role === "patient") {
      const params = new URLSearchParams({
        booked: "1",
        bookedId: booked.id,
        bookedDate: booked.date,
        bookedTime: booked.time,
      });
      router.push(`/patient/overview?${params.toString()}`);
      return;
    }
    completeGuestBooking(booked);
  };

  if (step === 4 && appointment && service && doctor) {
    return (
      <BookingConfirmation
        appointment={appointment}
        service={localizedService(service, locale).title}
        doctor={localizedDoctor(doctor, locale).name}
        durationMinutes={service.durationMinutes}
        onRestart={restart}
      />
    );
  }

  if (step === 4) {
    return (
      <main className="min-h-screen bg-background p-6">
        <p role="status" className="mx-auto max-w-5xl text-muted-foreground">
          {t.booking.returning}
        </p>
      </main>
    );
  }

  const canContinue = canContinueBookingStep({
    step,
    hasService: Boolean(service),
    resolvedDoctorId,
    selectedDate,
    time,
    availableSlots,
  });

  return (
    <main className="min-h-screen bg-background px-4 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8">
          <p className="text-sm font-semibold text-brand-primary">{t.booking.brandLine}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            {t.booking.title}
          </h1>
          <p className="mt-3 max-w-2xl leading-7 text-muted-foreground">{t.booking.lead}</p>
        </header>

        <BookingAccountBanner
          isLoggedIn={isLoggedIn}
          sessionName={sessionName}
          signedInEmail={signedInEmail}
        />

        <BookingProgress step={step} onSelect={setStep} disabled={pending} />
        <section
          aria-labelledby="step-title"
          className={`mx-auto w-full rounded-3xl border border-border bg-card p-5 text-card-foreground ${
            step === 2 ? "max-w-xl sm:p-8" : "sm:p-9"
          }`}
        >
          <div className="mb-7">
            <p className="text-sm font-medium text-muted-foreground">
              {interpolate(t.booking.stepCounter, { step: step + 1 })}
            </p>
            <h2
              id="step-title"
              ref={headingRef}
              tabIndex={-1}
              className="mt-2 scroll-mt-24 text-2xl font-semibold tracking-tight outline-none sm:text-3xl"
            >
              {steps[step]}
            </h2>
          </div>
          <div key={step} className="booking-step-enter">
            {error && (
              <div className="mb-6">
                <AlertErrorWithEverything
                  title={locale === "ar" ? "تعذر إكمال الحجز" : "Booking Notice"}
                  description={t.errors[error]}
                  onRetry={retry}
                  retryLabel={t.booking.tryAgain}
                  onDismiss={() => setError("")}
                  dismissLabel={locale === "ar" ? "تجاهل" : "Dismiss"}
                />
              </div>
            )}
            {step === 0 && (
              <ServiceChoices
                services={services}
                selectedId={serviceId}
                onSelect={selectService}
              />
            )}
            {step === 1 && (
              <DateChoices
                dates={availableDates}
                slots={availableSlots}
                date={selectedDate}
                time={time}
                assignedDoctorName={doctor ? localizedDoctor(doctor, locale).name : ""}
                onDate={selectDate}
                onTime={selectTime}
              />
            )}
            {step === 2 && (
              <ContactFields
                contact={contact}
                highlightErrors={highlightContactErrors}
                onChange={setContact}
                onSubmit={() => {
                  setHighlightContactErrors(false);
                  setStep(3);
                }}
              />
            )}
            {step === 3 && service && doctor && (
              <BookingReview
                service={localizedService(service, locale).title}
                doctor={localizedDoctor(doctor, locale).name}
                date={selectedDate}
                time={time}
                contact={contact}
              />
            )}
          </div>
          <footer className="mt-8 flex flex-col-reverse gap-3 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={step === 0 || pending}
              onClick={() => setStep(step - 1)}
            >
              <ArrowLeft aria-hidden="true" className="rtl:-scale-x-100" />
              {t.booking.back}
            </Button>
            {step < 2 && (
              <Button
                type="button"
                className="min-h-11"
                disabled={!canContinue}
                onClick={() => setStep(step + 1)}
              >
                {t.booking.continue}
                <ArrowRight aria-hidden="true" className="rtl:-scale-x-100" />
              </Button>
            )}
            {step === 2 && (
              <Button type="submit" form="contact-details" className="min-h-11">
                {t.booking.continue}
                <ArrowRight aria-hidden="true" className="rtl:-scale-x-100" />
              </Button>
            )}
            {step === 3 && (
              <Button
                type="button"
                className="min-h-11"
                disabled={pending || !resolvedDoctorId}
                onClick={() => void submit()}
              >
                {pending ? t.booking.submitting : t.booking.confirm}
                <Stethoscope aria-hidden="true" />
              </Button>
            )}
          </footer>
        </section>
        <p role="note" className="mt-5 text-center text-sm text-muted-foreground">
          {t.booking.simulationNote}
        </p>
      </div>
    </main>
  );
}
