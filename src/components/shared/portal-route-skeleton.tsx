"use client";

import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/i18n/locale-provider";
import { cn } from "@/lib/utils";

export type PortalSkeletonVariant = "overview" | "detail" | "site";

export function PortalRouteSkeleton({
  variant = "overview",
  label,
  className,
}: {
  variant?: PortalSkeletonVariant;
  label?: string;
  className?: string;
}) {
  const { t } = useI18n();
  const resolvedLabel = label || t.system.loading;

  if (variant === "detail") {
    return (
      <div
        data-slot="portal-nav-skeleton"
        role="status"
        aria-live="polite"
        aria-busy="true"
        aria-label={resolvedLabel}
        className={cn("w-full space-y-6", className)}
      >
        <span className="sr-only">{resolvedLabel}</span>
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
          <div className="space-y-2.5">
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-4 w-96 max-w-full" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-11 w-32 rounded-lg" />
            <Skeleton className="h-11 w-40 rounded-lg" />
          </div>
        </div>

        <Card className="border-border bg-card shadow-xs">
          <CardHeader className="space-y-2">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            <Skeleton className="h-16 rounded-xl" />
            <Skeleton className="h-16 rounded-xl" />
            <Skeleton className="h-16 rounded-xl" />
          </CardContent>
        </Card>

        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-10 w-28 rounded-xl" />
          <Skeleton className="h-10 w-32 rounded-xl" />
          <Skeleton className="h-10 w-28 rounded-xl" />
          <Skeleton className="h-10 w-32 rounded-xl" />
        </div>

        <Skeleton className="h-80 w-full rounded-2xl border border-border" />
      </div>
    );
  }

  if (variant === "site") {
    return (
      <main
        data-slot="portal-nav-skeleton"
        role="status"
        aria-live="polite"
        aria-busy="true"
        aria-label={resolvedLabel}
        className={cn("page-shell flex-1 space-y-8 py-10", className)}
      >
        <span className="sr-only">{resolvedLabel}</span>
        <div className="surface space-y-4 p-8">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-10 max-w-lg" />
          <Skeleton className="h-4 max-w-2xl" />
        </div>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-64 rounded-2xl border border-border" />
          <Skeleton className="h-64 rounded-2xl border border-border" />
          <Skeleton className="h-64 rounded-2xl border border-border" />
        </div>
      </main>
    );
  }

  return (
    <div
      data-slot="portal-nav-skeleton"
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={resolvedLabel}
      className={cn("w-full space-y-6", className)}
    >
      <span className="sr-only">{resolvedLabel}</span>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
        <div className="space-y-2.5">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-11 w-36 rounded-xl" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Skeleton className="h-28 rounded-2xl border border-border" />
        <Skeleton className="h-28 rounded-2xl border border-border" />
        <Skeleton className="h-28 rounded-2xl border border-border" />
      </div>

      <Card className="border-border bg-card shadow-xs">
        <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-border pb-4">
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-9 w-52 rounded-xl" />
        </CardHeader>
        <CardContent className="space-y-4 p-5">
          <Skeleton className="h-28 w-full rounded-2xl border border-border" />
          <Skeleton className="h-28 w-full rounded-2xl border border-border" />
          <Skeleton className="h-28 w-full rounded-2xl border border-border" />
        </CardContent>
      </Card>
    </div>
  );
}
