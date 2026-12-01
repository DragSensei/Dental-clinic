"use client";

import { CalendarCheck2, CalendarDays, CalendarPlus, CheckCircle2, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Appointment } from "@/data/clinic-contracts";
import type { CalendarCopy } from "./calendar-copy";
import type { CalendarGoogleStatus } from "./calendar-types";

export function CalendarGoogleSyncBar({
  copy,
  googleStatus,
  selectedAppointment,
  syncingId,
  connectingGoogle,
  onSyncSelected,
  onConnectGoogle,
}: {
  copy: CalendarCopy;
  googleStatus: CalendarGoogleStatus;
  selectedAppointment: Appointment | null;
  syncingId: string | null;
  connectingGoogle: boolean;
  onSyncSelected: () => void;
  onConnectGoogle: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3.5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-subtle text-brand-primary">
          <CalendarDays aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0">
          {googleStatus === "connected" ? (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="success" className="text-xs">
                <CheckCircle2 aria-hidden="true" className="size-3.5" />
                {copy.googleConnected}
              </Badge>
              <span className="text-xs text-muted-foreground">
                <Clock aria-hidden="true" className="me-1 inline size-3" />
                Africa/Cairo
              </span>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
              {copy.googleConnectPrompt}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {selectedAppointment && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={syncingId === selectedAppointment.id}
            onClick={onSyncSelected}
            className="min-h-11 rounded-xl px-3.5 text-xs font-semibold sm:text-sm"
          >
            <CalendarPlus aria-hidden="true" className="me-1.5 size-4" />
            {syncingId === selectedAppointment.id
              ? copy.syncingGoogle
              : selectedAppointment.calendarSynced
              ? copy.syncedShort
              : copy.syncSelectedGoogle}
          </Button>
        )}
        {googleStatus !== "connected" && (
          <Button
            type="button"
            variant="accent"
            size="sm"
            disabled={connectingGoogle || googleStatus === "loading"}
            onClick={onConnectGoogle}
            className="min-h-11 rounded-xl px-3.5 text-xs font-semibold sm:text-sm"
          >
            <CalendarCheck2 aria-hidden="true" className="me-1.5 size-4" />
            {connectingGoogle ? copy.connectingGoogle : copy.connectGoogle}
          </Button>
        )}
      </div>
    </div>
  );
}
