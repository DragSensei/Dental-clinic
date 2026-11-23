"use client";

import { Button } from "@/components/ui/button";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";

export function BookingProgress({
  step,
  onSelect,
  disabled,
}: {
  step: number;
  onSelect: (step: number) => void;
  disabled: boolean;
}) {
  const { t } = useI18n();
  const steps = t.booking.steps;
  return (
    <nav aria-label={t.booking.progressLabel} className="mb-8 overflow-x-auto">
      <ol
        className="flex min-w-max gap-2"
        aria-label={interpolate(t.booking.stepOfFive, { step: Math.min(step + 1, 4) })}
      >
        {steps.slice(0, 4).map((label, index) => (
          <li key={label} aria-current={step === index ? "step" : undefined}>
            {index < step ? (
              <Button
                type="button"
                variant="secondary"
                disabled={disabled}
                onClick={() => onSelect(index)}
                aria-label={interpolate(t.booking.returnTo, { label })}
                className="min-h-11 gap-2 rounded-full bg-muted px-3 text-sm font-normal text-muted-foreground"
              >
                <span className="grid size-6 place-items-center rounded-full border border-current text-xs">
                  {index + 1}
                </span>
                <span className="hidden sm:inline">{label}</span>
              </Button>
            ) : (
              <span
                className={`flex min-h-11 items-center gap-2 rounded-full px-3 text-sm ${
                  step === index ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                }`}
              >
                <span className="grid size-6 place-items-center rounded-full border border-current text-xs">
                  {index + 1}
                </span>
                <span className={step === index ? "" : "hidden sm:inline"}>{label}</span>
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
