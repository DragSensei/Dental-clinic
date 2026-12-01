"use client";

import { useMemo } from "react";
import { MotionConfig, motion } from "motion/react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { fdiToothLabels, type ToothRecord, type ToothStatus } from "@/data/clinic-contracts";
import { cn } from "@/lib/utils";

const UPPER_RIGHT_QUAD = [18, 17, 16, 15, 14, 13, 12, 11] as const;
const UPPER_LEFT_QUAD = [21, 22, 23, 24, 25, 26, 27, 28] as const;
const LOWER_RIGHT_QUAD = [48, 47, 46, 45, 44, 43, 42, 41] as const;
const LOWER_LEFT_QUAD = [31, 32, 33, 34, 35, 36, 37, 38] as const;

const TOOTH_STATUS_ORDER: readonly ToothStatus[] = [
  "urgent",
  "restorative",
  "elective",
  "treated",
  "healthy",
] as const;

const toothStatusStyles: Record<ToothStatus, string> = {
  urgent:
    "border-destructive/35 bg-destructive/12 text-destructive hover:bg-destructive/20",
  restorative:
    "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20",
  elective:
    "border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20",
  treated:
    "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20",
  healthy:
    "border-border/70 bg-muted/60 text-muted-foreground hover:bg-muted",
};

const legendDotStyles: Record<ToothStatus, string> = {
  urgent: "bg-destructive",
  restorative: "bg-amber-500",
  elective: "bg-sky-500",
  treated: "bg-emerald-500",
  healthy: "bg-muted-foreground/35",
};

export function ToothSilhouette({
  toothNumber,
  isSelected,
}: {
  toothNumber: number;
  isSelected: boolean;
}) {
  const position = toothNumber % 10;
  const isLower = toothNumber >= 30;
  const fillOpacity = isSelected ? 0.24 : 0.12;

  return (
    <svg
      viewBox="0 0 24 28"
      aria-hidden="true"
      className={cn("h-6 w-5 shrink-0", isLower && "scale-y-[-1]")}
      fill="none"
    >
      {position <= 2 && (
        <path
          d="M8.5 3.5C9.4 2 10.6 1.5 12 1.5C13.4 1.5 14.6 2 15.5 3.5C16.2 5.4 16.5 9.2 16.7 13.8C17.4 15.8 17.5 19.6 16.7 22.8C16.1 24.8 14.6 25.8 12 25.8C9.4 25.8 7.9 24.8 7.3 22.8C6.5 19.6 6.6 15.8 7.3 13.8C7.5 9.2 7.8 5.4 8.5 3.5Z"
          fill="currentColor"
          fillOpacity={fillOpacity}
          stroke="currentColor"
          strokeWidth={1.55}
          strokeLinejoin="round"
        />
      )}
      {position === 3 && (
        <path
          d="M12 1.4C13.3 1.4 14.6 3.1 15.4 6.2C16.1 9.1 16.4 12.1 16.8 14.5C17.4 17.4 16.8 21.4 14.9 24.2C13.8 25.7 12.9 26.4 12 26.4C11.1 26.4 10.2 25.7 9.1 24.2C7.2 21.4 6.6 17.4 7.2 14.5C7.6 12.1 7.9 9.1 8.6 6.2C9.4 3.1 10.7 1.4 12 1.4Z"
          fill="currentColor"
          fillOpacity={fillOpacity}
          stroke="currentColor"
          strokeWidth={1.55}
          strokeLinejoin="round"
        />
      )}
      {(position === 4 || position === 5) && (
        <path
          d="M8.2 3.4C9.2 1.9 10.4 1.8 12 2.4C13.6 1.8 14.8 1.9 15.8 3.4C16.8 5.6 17.1 10.1 17.6 14.2C18.2 17.2 18 21.2 16.6 23.6C15.5 25.4 14 25.9 12.8 25.1C12.3 24.8 11.7 24.8 11.2 25.1C10 25.9 8.5 25.4 7.4 23.6C6 21.2 5.8 17.2 6.4 14.2C6.9 10.1 7.2 5.6 8.2 3.4Z"
          fill="currentColor"
          fillOpacity={fillOpacity}
          stroke="currentColor"
          strokeWidth={1.55}
          strokeLinejoin="round"
        />
      )}
      {position >= 6 && (
        <>
          <path
            d="M5.6 4.2C6.3 2.1 7.8 1.7 9.1 3.1C10.3 4.5 11 7.5 11.5 10.2C11.8 10.6 12.2 10.6 12.5 10.2C13 7.5 13.7 4.5 14.9 3.1C16.2 1.7 17.7 2.1 18.4 4.2C19.2 7.2 19.3 11.4 19.6 14.6C20.2 18.1 19.7 22.3 17.8 24.4C16.3 25.9 14.2 25.9 12.8 24.9C12.3 24.6 11.7 24.6 11.2 24.9C9.8 25.9 7.7 25.9 6.2 24.4C4.3 22.3 3.8 18.1 4.4 14.6C4.7 11.4 4.8 7.2 5.6 4.2Z"
            fill="currentColor"
            fillOpacity={fillOpacity}
            stroke="currentColor"
            strokeWidth={1.55}
            strokeLinejoin="round"
          />
          <path
            d="M8.5 17.2C9.8 18.2 14.2 18.2 15.5 17.2"
            stroke="currentColor"
            strokeWidth={1.25}
            strokeLinecap="round"
            opacity={0.75}
          />
        </>
      )}
    </svg>
  );
}

export interface FdiDentalChartProps {
  teeth: readonly ToothRecord[];
  selectedToothNumber?: number | null;
  onSelectTooth: (toothNumber: number) => void;
  statusLabels: Record<ToothStatus, string>;
  upperArchLabel: string;
  lowerArchLabel: string;
  upperRightLabel: string;
  upperLeftLabel: string;
  lowerRightLabel: string;
  lowerLeftLabel: string;
  legendTitle: string;
  defaultCondition?: string;
  formatToothTitle?: (toothNumber: number, label?: string) => string;
}

export function FdiDentalChart({
  teeth,
  selectedToothNumber,
  onSelectTooth,
  statusLabels,
  upperArchLabel,
  lowerArchLabel,
  upperRightLabel,
  upperLeftLabel,
  lowerRightLabel,
  lowerLeftLabel,
  legendTitle,
  defaultCondition = "",
  formatToothTitle,
}: FdiDentalChartProps) {
  const teethMap = useMemo(() => {
    const map = new Map<number, ToothRecord>();
    for (const tooth of teeth) {
      map.set(tooth.toothNumber, tooth);
    }
    return map;
  }, [teeth]);

  const getTooth = (num: number): ToothRecord =>
    teethMap.get(num) ?? {
      toothNumber: num,
      label: fdiToothLabels[num] ?? "",
      status: "healthy",
      condition: defaultCondition,
      proposedTreatment: "",
    };

  const renderQuadrant = (nums: readonly number[]) => (
    <div className="flex gap-1 sm:gap-1.5">
      {nums.map((num) => {
        const tooth = getTooth(num);
        const isSelected = selectedToothNumber === num;
        const baseTitle = formatToothTitle
          ? formatToothTitle(num, tooth.label)
          : tooth.label
          ? `#${num} — ${tooth.label}`
          : `#${num}`;
        const statusText = statusLabels[tooth.status];
        const tooltipText = tooth.condition ? `${baseTitle} (${statusText}) — ${tooth.condition}` : `${baseTitle} (${statusText})`;

        return (
          <motion.button
            key={num}
            type="button"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => onSelectTooth(num)}
            aria-pressed={isSelected}
            aria-label={tooltipText}
            title={tooltipText}
            className={cn(
              "relative flex min-h-16 min-w-11 flex-col items-center justify-between rounded-xl border px-1 py-1.5 text-xs font-semibold transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
              toothStatusStyles[tooth.status],
              isSelected && "z-10 scale-[1.03] font-bold shadow-md ring-2 ring-primary ring-offset-2 ring-offset-background"
            )}
          >
            <span className="flex h-3.5 items-center justify-center">
              {tooth.phaseOrder ? (
                <span className="rounded-full border border-current/25 bg-background/85 px-1 text-[9px] font-bold leading-tight text-foreground tabular-nums">
                  P{tooth.phaseOrder}
                </span>
              ) : tooth.status !== "healthy" ? (
                <span className="size-1.5 rounded-full bg-current" />
              ) : null}
            </span>
            <ToothSilhouette toothNumber={num} isSelected={isSelected} />
            <span className="text-[11px] leading-none tabular-nums">{num}</span>
          </motion.button>
        );
      })}
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-6">
        {/* Status Color Legend */}
        <div className="flex flex-wrap items-center justify-center gap-3 rounded-xl bg-muted/40 p-3 text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">{legendTitle}</span>
          {TOOTH_STATUS_ORDER.map((status) => (
            <div key={status} className="flex items-center gap-1.5">
              <span className={cn("size-3 rounded-full", legendDotStyles[status])} />
              <span>{statusLabels[status]}</span>
            </div>
          ))}
        </div>

        {/* Dental Arches Grid (FDI anatomical layout stays LTR regardless of document dir) */}
        <div dir="ltr" className="w-full overflow-x-auto pb-2">
          <div className="mx-auto min-w-[740px] max-w-4xl space-y-5">
            {/* Maxilla (Upper Jaw) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1 text-xs font-semibold text-muted-foreground">
                <span>{upperRightLabel}</span>
                <span className="text-foreground uppercase tracking-wider">{upperArchLabel}</span>
                <span>{upperLeftLabel}</span>
              </div>
              <div className="flex items-center justify-center gap-1.5 sm:gap-2">
                {renderQuadrant(UPPER_RIGHT_QUAD)}
                <div aria-hidden="true" className="mx-1 h-12 w-px shrink-0 bg-border/80" />
                {renderQuadrant(UPPER_LEFT_QUAD)}
              </div>
            </div>

            <div aria-hidden="true" className="mx-auto h-px w-11/12 bg-border/60" />

            {/* Mandible (Lower Jaw) */}
            <div className="space-y-2">
              <div className="flex items-center justify-center gap-1.5 sm:gap-2">
                {renderQuadrant(LOWER_RIGHT_QUAD)}
                <div aria-hidden="true" className="mx-1 h-12 w-px shrink-0 bg-border/80" />
                {renderQuadrant(LOWER_LEFT_QUAD)}
              </div>
              <div className="flex items-center justify-between px-1 text-xs font-semibold text-muted-foreground">
                <span>{lowerRightLabel}</span>
                <span className="text-foreground uppercase tracking-wider">{lowerArchLabel}</span>
                <span>{lowerLeftLabel}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}

export interface FdiToothPickerDialogProps extends Omit<FdiDentalChartProps, "selectedToothNumber" | "onSelectTooth"> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedToothNumber?: number | null;
  onSelectTooth: (toothNumber: number | null) => void;
  title: string;
  description: string;
  generalArchLabel: string;
  cancelLabel: string;
}

/** Modal FDI 32-tooth visual selector for attaching a phase to a tooth or clearing to full arch. */
export function FdiToothPickerDialog({
  open,
  onOpenChange,
  selectedToothNumber,
  onSelectTooth,
  title,
  description,
  generalArchLabel,
  cancelLabel,
  ...chartProps
}: FdiToothPickerDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-dvh overflow-y-auto p-6 sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="font-display text-lg font-bold tracking-tight">
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="pt-2">
          <FdiDentalChart
            {...chartProps}
            selectedToothNumber={selectedToothNumber ?? null}
            onSelectTooth={(toothNum) => {
              onSelectTooth(toothNum);
              onOpenChange(false);
            }}
          />
        </div>

        <DialogFooter className="mt-2 justify-between sm:justify-between">
          <Button
            type="button"
            variant={selectedToothNumber == null ? "default" : "outline"}
            onClick={() => {
              onSelectTooth(null);
              onOpenChange(false);
            }}
            className="min-h-11"
          >
            {generalArchLabel}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            className="min-h-11"
          >
            {cancelLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
