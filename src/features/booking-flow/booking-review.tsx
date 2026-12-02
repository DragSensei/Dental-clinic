"use client";

import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import type { BookingContact } from "./booking-helpers";

export function BookingInfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-1 min-w-0 [overflow-wrap:anywhere] font-medium">{value}</dd>
    </div>
  );
}

export function BookingReview({
  service,
  doctor,
  date,
  time,
  contact,
}: {
  service: string;
  doctor: string;
  date: string;
  time: string;
  contact: BookingContact;
}) {
  const { formatDate, formatTime, t } = useI18n();
  return (
    <>
      <p className="mb-5 text-muted-foreground">{t.booking.review.intro}</p>
      <dl className="grid min-w-0 gap-4 rounded-2xl bg-muted p-5 sm:grid-cols-2">
        <BookingInfoItem label={t.labels.service} value={service} />
        <BookingInfoItem label={t.labels.clinician} value={doctor} />
        <BookingInfoItem
          label={t.labels.date}
          value={formatDate(date, { weekday: "long", month: "long", day: "numeric" })}
        />
        <BookingInfoItem label={t.labels.time} value={interpolate(t.labels.cairoTime, { time: formatTime(time) })} />
        <BookingInfoItem label={t.labels.name} value={contact.patientName} />
        <BookingInfoItem label={t.labels.email} value={contact.email} />
        <BookingInfoItem label={t.labels.phone} value={contact.phone} />
      </dl>
      <p className="mt-5 text-sm font-medium text-brand-primary">{t.booking.review.notice}</p>
    </>
  );
}
