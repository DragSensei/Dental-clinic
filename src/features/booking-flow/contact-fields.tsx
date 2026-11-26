"use client";

import type { FormEvent } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/i18n/locale-provider";
import {
  isValidEmail,
  isValidName,
  isValidPhone,
  type BookingContact,
} from "./booking-helpers";

export function ContactFields({
  contact,
  highlightErrors = false,
  onChange,
  onSubmit,
}: {
  contact: BookingContact;
  highlightErrors?: boolean;
  onChange: (contact: BookingContact) => void;
  onSubmit: () => void;
}) {
  const { t } = useI18n();
  const update = (key: keyof BookingContact, value: string) =>
    onChange({ ...contact, [key]: value });
  const nameInvalid = Boolean(highlightErrors && !isValidName(contact.patientName));
  const emailInvalid = Boolean(highlightErrors && !isValidEmail(contact.email));
  const phoneInvalid = Boolean(highlightErrors && !isValidPhone(contact.phone));
  const inputClass = (invalid: boolean) =>
    `min-h-12 px-4 text-base ${
      invalid
        ? "border-destructive bg-destructive/5 ring-2 ring-destructive/20 focus-visible:ring-destructive/40"
        : ""
    }`;
  const errorDot = (invalid: boolean) =>
    invalid ? (
      <span className="ms-1.5 inline-block size-2 rounded-full bg-destructive align-middle" aria-hidden="true" />
    ) : null;

  return (
    <form
      id="contact-details"
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        onSubmit();
      }}
      className="mx-auto grid w-full gap-5"
    >
      <div className="grid gap-2">
        <Label htmlFor="booking-contact-name" className={nameInvalid ? "text-destructive" : undefined}>
          {t.booking.contact.name}
          {errorDot(nameInvalid)}
        </Label>
        <Input
          id="booking-contact-name"
          autoComplete="name"
          required
          maxLength={100}
          aria-invalid={nameInvalid || undefined}
          value={contact.patientName}
          onChange={(event) => update("patientName", event.target.value)}
          className={inputClass(nameInvalid)}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="booking-contact-email" className={emailInvalid ? "text-destructive" : undefined}>
          {t.booking.contact.email}
          {errorDot(emailInvalid)}
        </Label>
        <Input
          id="booking-contact-email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          aria-invalid={emailInvalid || undefined}
          value={contact.email}
          onChange={(event) => update("email", event.target.value)}
          className={inputClass(emailInvalid)}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="booking-contact-phone" className={phoneInvalid ? "text-destructive" : undefined}>
          {t.booking.contact.phone}
          {errorDot(phoneInvalid)}
        </Label>
        <Input
          id="booking-contact-phone"
          type="tel"
          autoComplete="tel"
          required
          maxLength={32}
          aria-invalid={phoneInvalid || undefined}
          value={contact.phone}
          onChange={(event) => update("phone", event.target.value)}
          className={inputClass(phoneInvalid)}
        />
      </div>
      <p className="text-sm leading-6 text-muted-foreground">{t.booking.contact.note}</p>
    </form>
  );
}
