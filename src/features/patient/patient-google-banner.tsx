"use client";

import { useEffect, useState } from "react";
import { CalendarCheck2, CalendarPlus, CheckCircle2 } from "lucide-react";
import {
  fetchGoogleCalendarStatus,
  type CalendarGoogleStatus,
} from "@/components/shared/clinic-big-calendar";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/locale-provider";
import { authClient } from "@/lib/auth-client";

export function PatientGoogleCalendarBanner({
  callbackURL,
}: {
  callbackURL: string;
}) {
  const { t } = useI18n();
  const copy = t.patient.overview;

  const [status, setStatus] = useState<CalendarGoogleStatus>("loading");
  const [connecting, setConnecting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    let active = true;
    fetchGoogleCalendarStatus()
      .then((connected) => {
        if (active) setStatus(connected ? "connected" : "disconnected");
      })
      .catch(() => {
        if (active) setStatus("error");
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLinkGoogle = async () => {
    setErrorMsg("");
    setConnecting(true);
    try {
      const res = await authClient.linkSocial({
        provider: "google",
        callbackURL,
      });
      if (res?.error) {
        setErrorMsg(copy.googleConnectError);
      }
    } catch {
      setErrorMsg(copy.googleConnectError);
    } finally {
      setConnecting(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-subtle text-brand-primary">
            <CalendarCheck2 aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0">
            {status === "connected" ? (
              <Badge variant="success" className="text-xs">
                <CheckCircle2 aria-hidden="true" className="size-3.5" />
                {copy.googleConnectedBadge}
              </Badge>
            ) : (
              <>
                <p className="text-sm font-semibold text-foreground">
                  {copy.googleReminderTitle}
                </p>
                <p className="text-xs text-muted-foreground">
                  {copy.googleReminderDesc}
                </p>
              </>
            )}
          </div>
        </div>

        {status !== "connected" && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={connecting || status === "loading"}
            onClick={handleLinkGoogle}
            className="min-h-11 shrink-0 rounded-xl px-4 text-xs font-semibold"
          >
            <CalendarPlus aria-hidden="true" className="me-1.5 size-4 text-primary" />
            {connecting ? copy.connectingGoogleBtn : copy.connectGoogleBtn}
          </Button>
        )}
      </div>

      {errorMsg && (
        <AlertErrorWithEverything
          description={errorMsg}
          onDismiss={() => setErrorMsg("")}
          dismissLabel={t.patient.booking.dismiss}
        />
      )}
    </div>
  );
}
