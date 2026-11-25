"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { cn } from "@/lib/utils";

type PageToken = number | "ellipsis-start" | "ellipsis-end";

function buildPageTokens(current: number, total: number): PageToken[] {
  if (total <= 5) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const tokens: PageToken[] = [1];
  const windowStart = Math.max(2, current - 1);
  const windowEnd = Math.min(total - 1, current + 1);

  if (windowStart > 2) {
    tokens.push("ellipsis-start");
  }
  for (let p = windowStart; p <= windowEnd; p++) {
    tokens.push(p);
  }
  if (windowEnd < total - 1) {
    tokens.push("ellipsis-end");
  }
  tokens.push(total);
  return tokens;
}

export interface PaginationBarProps {
  page: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
  className?: string;
}

/**
 * Accessible, RTL-aware pagination bar. Hidden automatically when totalItems fits in a single page.
 */
export function PaginationBar({
  page,
  totalItems,
  pageSize,
  onPageChange,
  className,
}: PaginationBarProps) {
  const { t } = useI18n();

  if (pageSize <= 0 || totalItems <= pageSize) {
    return null;
  }

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);
  const tokens = buildPageTokens(safePage, totalPages);

  return (
    <nav
      aria-label={t.pagination.navLabel}
      className={cn(
        "flex flex-col gap-3 border-t border-border/70 pt-4 sm:flex-row sm:items-center sm:justify-between",
        className
      )}
    >
      <p className="text-xs font-medium text-muted-foreground tabular-nums">
        {interpolate(t.pagination.showingRange, { start, end, total: totalItems })}
      </p>

      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className="min-h-11 gap-1 rounded-xl px-3 text-xs font-semibold transition-all duration-200"
        >
          <ChevronLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
          <span>{t.pagination.previous}</span>
        </Button>

        <div className="hidden items-center gap-1 sm:flex">
          {tokens.map((token) =>
            typeof token === "number" ? (
              <Button
                key={token}
                type="button"
                variant={token === safePage ? "default" : "ghost"}
                size="sm"
                aria-current={token === safePage ? "page" : undefined}
                onClick={() => onPageChange(token)}
                className="min-h-11 min-w-11 rounded-xl px-2.5 text-xs font-semibold tabular-nums transition-all duration-200"
              >
                {token}
              </Button>
            ) : (
              <span
                key={token}
                aria-hidden="true"
                className="px-1.5 text-xs text-muted-foreground select-none"
              >
                …
              </span>
            )
          )}
        </div>

        <span className="px-2 text-xs font-medium text-muted-foreground tabular-nums sm:hidden">
          {interpolate(t.pagination.pageOf, { page: safePage, total: totalPages })}
        </span>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          className="min-h-11 gap-1 rounded-xl px-3 text-xs font-semibold transition-all duration-200"
        >
          <span>{t.pagination.next}</span>
          <ChevronRight aria-hidden="true" className="size-4 rtl:rotate-180" />
        </Button>
      </div>
    </nav>
  );
}
