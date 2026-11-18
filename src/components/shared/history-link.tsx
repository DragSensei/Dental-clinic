"use client";

import Link from "next/link";
import { ArrowRight, History } from "lucide-react";
import { cn } from "@/lib/utils";

export function HistoryLink({
  href,
  label,
  showHistoryIcon = true,
  className,
}: {
  href: string;
  label: string;
  showHistoryIcon?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "history-nav-link group relative inline-flex min-h-11 items-center gap-1.5 px-1.5 py-2 text-sm font-semibold text-foreground transition-colors hover:text-brand-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        className
      )}
    >
      {showHistoryIcon && <History aria-hidden="true" className="size-4 text-primary" />}
      <span>{label}</span>
      <ArrowRight
        aria-hidden="true"
        className="size-3.5 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
      />
    </Link>
  );
}
