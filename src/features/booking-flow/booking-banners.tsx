"use client";

import Link from "next/link";
import { CalendarCheck2, CalendarPlus, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/locale-provider";
import { authClient } from "@/lib/auth-client";

export function BookingAccountBanner({
  isLoggedIn,
  sessionName,
  signedInEmail,
}: {
  isLoggedIn: boolean;
  sessionName?: string | null;
  signedInEmail?: string | null;
}) {
  const { locale, t } = useI18n();

  if (isLoggedIn) {
    return (
      <aside
        aria-label="Signed-in Patient Shortcut"
        className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3.5 text-sm"
      >
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-xl bg-primary/10 text-primary">
            <UserCheck className="size-4" />
          </span>
          <p className="text-sm text-foreground">
            <strong className="font-semibold">
              {locale === "ar" ? "حساب مريض نشط:" : "Active Patient Portal:"}
            </strong>{" "}
            <span className="text-muted-foreground">
              {locale === "ar"
                ? `مرحبًا، ${sessionName || signedInEmail}. يمكنك إدارة مواعيدك مباشرة.`
                : `Signed in as ${sessionName || signedInEmail}. You can manage appointments directly.`}
            </span>
          </p>
        </div>
        <Link
          href="/patient/appointments"
          className="inline-flex min-h-11 items-center rounded-xl bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-ring"
        >
          {locale === "ar" ? "الانتقال لمواعيدي ←" : "Go to Patient Appointments →"}
        </Link>
      </aside>
    );
  }

  return (
    <aside
      aria-label={t.booking.guestGoogleBanner.title}
      className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3.5 text-sm shadow-xs"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-brand-subtle text-brand-primary">
          <CalendarCheck2 aria-hidden="true" className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">
            {t.booking.guestGoogleBanner.title}
          </p>
          <p className="text-xs text-muted-foreground">
            {t.booking.guestGoogleBanner.description}
          </p>
        </div>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          void authClient.signIn.social({
            provider: "google",
            callbackURL: "/patient/overview",
          });
        }}
        className="min-h-11 shrink-0 rounded-xl px-3.5 text-xs font-semibold"
      >
        <CalendarPlus aria-hidden="true" className="me-1.5 size-4 text-primary" />
        {t.booking.guestGoogleBanner.signInCta}
      </Button>
    </aside>
  );
}
