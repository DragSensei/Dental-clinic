"use client";

import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { HoldButton } from "@/components/ui/hold-button";
import { cn } from "@/lib/utils";

export interface CancelAppointmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description: ReactNode;
  keepLabel: string;
  holdLabel: string;
  holdingLabel: string;
  completeLabel: string;
  onHoldComplete: () => void | Promise<void>;
  warningTitle?: ReactNode;
  warningDescription?: ReactNode;
  extraContent?: ReactNode;
  blockedNotice?: ReactNode;
  pending?: boolean;
  holdDuration?: number;
  contentClassName?: string;
}

/**
 * Shared appointment cancellation confirmation dialog enforcing HoldButton destructive action.
 */
export function CancelAppointmentDialog({
  open,
  onOpenChange,
  title,
  description,
  keepLabel,
  holdLabel,
  holdingLabel,
  completeLabel,
  onHoldComplete,
  warningTitle,
  warningDescription,
  extraContent,
  blockedNotice,
  pending = false,
  holdDuration = 1500,
  contentClassName,
}: CancelAppointmentDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("rounded-3xl sm:max-w-md", contentClassName)}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-bold text-destructive">
            <AlertTriangle aria-hidden="true" className="size-5 shrink-0 text-destructive" />
            <span>{title}</span>
          </DialogTitle>
          <DialogDescription className="pt-1 text-xs leading-relaxed sm:text-sm">
            {description}
          </DialogDescription>
        </DialogHeader>

        {extraContent}

        {blockedNotice ? (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-3 text-xs font-medium text-destructive">
            {blockedNotice}
          </div>
        ) : (
          (warningTitle || warningDescription) && (
            <Alert
              variant="destructive"
              className="my-1 border-destructive/30 bg-destructive/10 text-destructive"
            >
              <AlertTriangle aria-hidden="true" className="size-4 text-destructive" />
              {warningTitle ? (
                <AlertTitle className="text-xs font-semibold">{warningTitle}</AlertTitle>
              ) : null}
              {warningDescription ? (
                <AlertDescription className="mt-1 text-xs leading-relaxed text-destructive/90">
                  {warningDescription}
                </AlertDescription>
              ) : null}
            </Alert>
          )
        )}

        <DialogFooter className="gap-2 pt-3 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => onOpenChange(false)}
            className="min-h-11 rounded-xl text-xs"
          >
            {keepLabel}
          </Button>
          {!blockedNotice && (
            <HoldButton
              variant="destructive"
              holdDuration={holdDuration}
              disabled={pending}
              holdingLabel={holdingLabel}
              completeLabel={completeLabel}
              onHoldComplete={onHoldComplete}
              className="min-h-11 rounded-xl text-xs font-semibold"
            >
              {holdLabel}
            </HoldButton>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
