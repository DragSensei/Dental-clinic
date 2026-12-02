import type { EffectiveAppointmentStatus } from "@/lib/appointment-transitions";
import { cn } from "@/lib/utils";

export function getAppointmentStatusBadgeClass(status: EffectiveAppointmentStatus): string {
  switch (status) {
    case "confirmed":
      return "border-primary/30 bg-primary/15 text-foreground";
    case "expired":
      return "border-amber-500/45 bg-amber-500/15 text-amber-950 dark:text-amber-200";
    case "checked_in":
      return "border-amber-500/35 bg-amber-500/15 text-amber-900 dark:text-amber-200";
    case "in_progress":
      return "border-purple-500/35 bg-purple-500/15 text-purple-900 dark:text-purple-200";
    case "completed":
      return "border-emerald-500/35 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200";
    case "no_show":
      return "border-destructive/35 bg-red-50 text-destructive dark:bg-red-950 dark:text-red-200";
    case "cancelled":
    default:
      return "border-border bg-muted text-muted-foreground";
  }
}

export function getAppointmentCardClasses(
  status: EffectiveAppointmentStatus,
  isSelected: boolean,
  isCheckup = false
): string {
  const base = (() => {
    if (isCheckup && status === "confirmed") {
      return "border-sky-500/50 bg-sky-500/12 text-foreground hover:border-sky-500/80 hover:bg-sky-500/18";
    }
    switch (status) {
      case "confirmed":
        return "border-primary/40 bg-primary/12 text-foreground hover:border-primary/70 hover:bg-primary/18";
      case "expired":
        return "border-amber-500/50 bg-amber-500/12 text-foreground hover:border-amber-500/80 hover:bg-amber-500/18";
      case "checked_in":
        return "border-amber-500/45 bg-amber-500/12 text-foreground hover:border-amber-500/75 hover:bg-amber-500/18";
      case "in_progress":
        return "border-purple-500/45 bg-purple-500/12 text-foreground hover:border-purple-500/75 hover:bg-purple-500/18";
      case "completed":
        return "border-emerald-500/45 bg-emerald-500/12 text-foreground hover:border-emerald-500/75 hover:bg-emerald-500/18";
      case "no_show":
        return "border-destructive/40 bg-destructive/10 text-foreground hover:border-destructive/70";
      case "cancelled":
      default:
        return "border-border bg-muted/70 text-muted-foreground opacity-75";
    }
  })();
  return cn(
    base,
    isSelected && "ring-2 ring-ring ring-offset-1 ring-offset-card shadow-md"
  );
}

export function getAppointmentStatusDotClass(status: EffectiveAppointmentStatus): string {
  switch (status) {
    case "confirmed":
      return "bg-primary";
    case "expired":
    case "checked_in":
      return "bg-amber-500";
    case "in_progress":
      return "bg-purple-500";
    case "completed":
      return "bg-emerald-500";
    case "no_show":
      return "bg-destructive";
    case "cancelled":
    default:
      return "bg-muted-foreground";
  }
}
