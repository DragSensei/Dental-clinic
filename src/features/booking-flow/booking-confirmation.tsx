"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CalendarCheck2, CalendarPlus, Check, ExternalLink } from "lucide-react";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import {
  fetchGoogleCalendarStatus,
  type CalendarGoogleStatus,
} from "@/components/shared/clinic-big-calendar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import type { Appointment } from "@/data/clinic-contracts";
import { useSession } from "@/data/use-session";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { authClient } from "@/lib/auth-client";
import { buildGoogleCalendarTemplateUrl } from "./booking-helpers";
import { BookingInfoItem } from "./booking-review";
import { focusBelowStickyHeader } from "./use-booking-flow-state";

export function BookingConfirmation({
  appointment,
  service,
  doctor,
  durationMinutes,
  onRestart,
}: {
  appointment: Appointment;
  service: string;
  doctor: string;
  durationMinutes: number;
  onRestart: () => void;
}) {
  const { formatDate, formatTime, t } = useI18n();
  const { isLoggedIn } = useSession();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [googleStatus, setGoogleStatus] = useState<CalendarGoogleStatus>("disconnected");
  const [connectingGoogle, setConnectingGoogle] = useState(false);
  const [googleError, setGoogleError] = useState("");

  useEffect(() => {
    focusBelowStickyHeader(headingRef.current);
  }, []);

  useEffect(() => {
    if (!isLoggedIn) return;
    let active = true;
    fetchGoogleCalendarStatus()
      .then((connected) => {
        if (active) setGoogleStatus(connected ? "connected" : "disconnected");
      })
      .catch(() => {
        if (active) setGoogleStatus("error");
      });
    return () => {
      active = false;
    };
  }, [isLoggedIn]);

  const googleCalendarUrl = useMemo(
    () => buildGoogleCalendarTemplateUrl(appointment, service, doctor, durationMinutes),
    [appointment, service, doctor, durationMinutes]
  );

  const handleGoogleReminderAuth = async () => {
    setGoogleError("");
    setConnectingGoogle(true);
    try {
      const res = isLoggedIn
        ? await authClient.linkSocial({
            provider: "google",
            callbackURL: "/patient/overview",
          })
        : await authClient.signIn.social({
            provider: "google",
            callbackURL: "/patient/overview",
          });
      if (res?.error) {
        setGoogleError(t.booking.confirmation.googleConnectError);
      }
    } catch {
      setGoogleError(t.booking.confirmation.googleConnectError);
    } finally {
      setConnectingGoogle(false);
    }
  };

  return (
    <main className="min-h-screen bg-background px-4 py-10 sm:px-8 sm:py-16">
      <section
        className="mx-auto max-w-2xl rounded-3xl border border-border bg-card p-6 text-card-foreground sm:p-10"
        aria-labelledby="booking-title"
      >
        <span className="mb-6 flex size-14 items-center justify-center rounded-full bg-brand-subtle text-brand-primary">
          <Check aria-hidden="true" />
        </span>
        <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
          {t.booking.confirmation.eyebrow}
        </p>
        <h1
          id="booking-title"
          ref={headingRef}
          tabIndex={-1}
          className="mt-3 scroll-mt-24 text-3xl font-semibold tracking-tight outline-none sm:text-4xl"
        >
          {t.booking.confirmation.title}
        </h1>
        <p className="mt-4 leading-7 text-muted-foreground">{t.booking.confirmation.body}</p>
        <dl className="mt-8 grid min-w-0 gap-4 rounded-2xl bg-muted p-5 sm:grid-cols-2">
          <BookingInfoItem label={t.labels.reference} value={appointment.id} />
          <BookingInfoItem label={t.labels.service} value={service} />
          <BookingInfoItem label={t.labels.clinician} value={doctor} />
          <BookingInfoItem
            label={t.labels.date}
            value={formatDate(appointment.date, { weekday: "long", month: "long", day: "numeric" })}
          />
          <BookingInfoItem
            label={t.labels.time}
            value={interpolate(t.labels.cairoTime, { time: formatTime(appointment.time) })}
          />
          <BookingInfoItem label={t.labels.name} value={appointment.patientName} />
          <BookingInfoItem label={t.labels.email} value={appointment.email} />
          <BookingInfoItem label={t.labels.phone} value={appointment.phone} />
        </dl>

        {/* Non-blocking Google Calendar Reminder Prompt + Direct Add */}
        <div className="mt-6 space-y-3 rounded-2xl border border-primary/25 bg-brand-subtle/40 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-subtle text-brand-primary">
              <CalendarCheck2 aria-hidden="true" className="size-5" />
            </span>
            <div className="min-w-0 space-y-1">
              <h2 className="text-sm font-semibold text-foreground sm:text-base">
                {t.booking.confirmation.googleReminderTitle}
              </h2>
              <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                {t.booking.confirmation.googleReminderDesc}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <a
              href={googleCalendarUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({
                variant: "accent",
                size: "sm",
                className: "min-h-11 rounded-xl px-4 text-xs font-semibold",
              })}
            >
              <ExternalLink aria-hidden="true" className="me-1.5 size-4" />
              {t.booking.confirmation.addToGoogleCalendar}
            </a>

            {isLoggedIn && googleStatus === "connected" ? (
              <Badge variant="success" className="min-h-9 px-3 text-xs">
                <Check aria-hidden="true" className="size-3.5" />
                {t.booking.confirmation.googleConnectedBadge}
              </Badge>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={connectingGoogle}
                onClick={handleGoogleReminderAuth}
                className="min-h-11 rounded-xl px-4 text-xs font-semibold"
              >
                <CalendarPlus aria-hidden="true" className="me-1.5 size-4 text-primary" />
                {isLoggedIn
                  ? t.booking.confirmation.connectGoogleReminderCta
                  : t.booking.confirmation.signInGoogleReminderCta}
              </Button>
            )}
          </div>

          {googleError && (
            <AlertErrorWithEverything
              description={googleError}
              onDismiss={() => setGoogleError("")}
              dismissLabel={t.patient.booking.dismiss}
            />
          )}
        </div>

        <div className="mt-8 flex flex-wrap gap-3">
          <Button type="button" variant="outline" className="min-h-11" onClick={onRestart}>
            {t.booking.confirmation.startAnother}
          </Button>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-medium text-brand-link underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            {t.booking.confirmation.home}
          </Link>
          <Link
            href="/admin/overview"
            className="inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-medium text-brand-link underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            {t.booking.confirmation.staff}
          </Link>
        </div>
      </section>
    </main>
  );
}
