"use client";

import { useCallback, useRef, type ReactNode } from "react";
import { MotionConfig, motion } from "motion/react";
import { X } from "lucide-react";
import {
  ClinicBigCalendar,
  type ClinicBigCalendarProps,
} from "@/components/shared/clinic-big-calendar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Appointment } from "@/data/clinic-contracts";
import { cn } from "@/lib/utils";

export type DashboardCalendarSectionProps = {
  calendarProps: Omit<
    ClinicBigCalendarProps,
    "selectedAppointmentId" | "onSelectAppointment"
  >;
  selectedAppointment: Appointment | null;
  onSelectAppointment: (appointment: Appointment) => void;
  onClearSelection: () => void;
  selectedTitle: string;
  selectedPrompt: string;
  closeSelectionLabel: string;
  renderSelectedContent: (appointment: Appointment) => ReactNode;
  className?: string;
};

/**
 * Canonical dashboard calendar layout matching the Admin calendar:
 * calendar panel stacked above the Selected Appointment card with smooth
 * scroll-to-details when an appointment is clicked.
 */
export function DashboardCalendarSection({
  calendarProps,
  selectedAppointment,
  onSelectAppointment,
  onClearSelection,
  selectedTitle,
  selectedPrompt,
  closeSelectionLabel,
  renderSelectedContent,
  className,
}: DashboardCalendarSectionProps) {
  const selectedCardRef = useRef<HTMLDivElement>(null);

  const handleSelectAppointment = useCallback(
    (appointment: Appointment) => {
      onSelectAppointment(appointment);
      if (typeof window === "undefined") return;
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const target = selectedCardRef.current;
          if (!target) return;
          const prefersReducedMotion = window.matchMedia(
            "(prefers-reduced-motion: reduce)"
          ).matches;
          target.scrollIntoView({
            behavior: prefersReducedMotion ? "auto" : "smooth",
            block: "start",
          });
        });
      });
    },
    [onSelectAppointment]
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className={cn("space-y-6", className)}>
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          className="rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm sm:p-6"
        >
          <ClinicBigCalendar
            {...calendarProps}
            selectedAppointmentId={selectedAppointment?.id ?? null}
            onSelectAppointment={handleSelectAppointment}
          />
        </motion.section>

        <div
          ref={selectedCardRef}
          id="selected-appointment"
          data-slot="selected-appointment-section"
          className="scroll-mt-20"
        >
          <Card className="gap-0 rounded-2xl border border-border bg-card shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border px-5 py-4 sm:px-6">
              <CardTitle className="text-lg font-semibold">
                {selectedTitle}
              </CardTitle>
              {selectedAppointment && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={closeSelectionLabel}
                  onClick={onClearSelection}
                  className="min-h-11 min-w-11 rounded-xl"
                >
                  <X aria-hidden="true" className="size-4" />
                </Button>
              )}
            </CardHeader>

            <CardContent className="p-5 sm:px-6">
              {!selectedAppointment ? (
                <p className="text-sm text-muted-foreground">{selectedPrompt}</p>
              ) : (
                renderSelectedContent(selectedAppointment)
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </MotionConfig>
  );
}
