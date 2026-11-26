"use client";

import { Fragment, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { PaginationBar } from "@/components/shared/pagination-bar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

export type DataTableSort = {
  key: string;
  direction: "asc" | "desc";
};

export interface DataTableColumn<T> {
  id: string;
  header: ReactNode;
  cell: (row: T, index: number) => ReactNode;
  headerClassName?: string;
  cellClassName?: string;
  align?: "start" | "end";
  numeric?: boolean;
  sortKey?: string;
}

export interface DataTableProps<T> {
  columns: readonly DataTableColumn<T>[];
  data: readonly T[];
  getRowId: (row: T) => string;
  ariaLabel: string;
  tableClassName?: string;
  desktopBreakpoint?: "always" | "md" | "lg" | "xl";
  renderMobileCard?: (row: T, index: number) => ReactNode;
  loading?: boolean;
  loadingRows?: number;
  loadingLabel?: string;
  emptyState?: ReactNode;
  sort?: DataTableSort | null;
  onSortChange?: (next: DataTableSort) => void;
  footer?: ReactNode;
  pageSize?: number;
}

const DESKTOP_VISIBILITY: Record<NonNullable<DataTableProps<unknown>["desktopBreakpoint"]>, string> = {
  always: "block",
  md: "hidden md:block",
  lg: "hidden lg:block",
  xl: "hidden xl:block",
};

const MOBILE_VISIBILITY: Record<NonNullable<DataTableProps<unknown>["desktopBreakpoint"]>, string> = {
  always: "hidden",
  md: "grid min-w-0 gap-3 md:hidden",
  lg: "grid min-w-0 gap-3 lg:hidden",
  xl: "grid min-w-0 gap-3 xl:hidden",
};

/**
 * Shared shadcn/ui Table composition with feature-controlled sortable headers,
 * accessible loading skeletons, empty states, tabular numerals, and mobile cards.
 */
export function DataTable<T>({
  columns,
  data,
  getRowId,
  ariaLabel,
  tableClassName,
  desktopBreakpoint,
  renderMobileCard,
  loading = false,
  loadingRows = 4,
  loadingLabel,
  emptyState,
  sort,
  onSortChange,
  footer,
  pageSize = 10,
}: DataTableProps<T>) {
  const breakpoint = desktopBreakpoint ?? (renderMobileCard ? "xl" : "always");
  const dataKey = data.map(getRowId).join("\0");
  const [pageState, setPageState] = useState<{ key: string; page: number }>({
    key: dataKey,
    page: 1,
  });

  const page = pageState.key === dataKey ? pageState.page : 1;
  const setPage = (nextPage: number) => {
    setPageState({ key: dataKey, page: nextPage });
  };

  const totalPages = pageSize > 0 ? Math.max(1, Math.ceil(data.length / pageSize)) : 1;
  const safePage = Math.min(page, totalPages);
  const visibleData =
    pageSize > 0 && totalPages > 1
      ? data.slice((safePage - 1) * pageSize, safePage * pageSize)
      : data;

  const handleSortClick = (sortKey: string) => {
    setPage(1);
    if (!onSortChange) return;
    if (sort?.key === sortKey) {
      onSortChange({
        key: sortKey,
        direction: sort.direction === "asc" ? "desc" : "asc",
      });
    } else {
      onSortChange({ key: sortKey, direction: "asc" });
    }
  };

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        aria-label={loadingLabel ?? ariaLabel}
        className="space-y-4"
      >
        <span className="sr-only">{loadingLabel ?? ariaLabel}</span>
        {renderMobileCard && (
          <div aria-hidden="true" className={MOBILE_VISIBILITY[breakpoint]}>
            {Array.from({ length: Math.min(loadingRows, 3) }).map((_, idx) => (
              <Skeleton key={idx} className="h-24 w-full rounded-2xl border border-border" />
            ))}
          </div>
        )}
        <div
          aria-hidden="true"
          className={cn(
            "min-w-0 rounded-xl border border-border/70",
            DESKTOP_VISIBILITY[breakpoint]
          )}
        >
          <Table className={tableClassName}>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                {columns.map((col) => (
                  <TableHead
                    key={col.id}
                    scope="col"
                    className={cn(col.align === "end" && "text-end", col.headerClassName)}
                  >
                    {col.header}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {Array.from({ length: loadingRows }).map((_, rowIdx) => (
                <TableRow key={rowIdx} className="hover:bg-transparent">
                  {columns.map((col) => (
                    <TableCell key={col.id} className={col.cellClassName}>
                      <Skeleton className="h-4 w-full max-w-[160px]" />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    );
  }

  if (data.length === 0 && emptyState) {
    return (
      <div role="region" aria-label={ariaLabel} className="min-w-0">
        {emptyState}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {renderMobileCard && (
        <div key={`m-${safePage}`} className={cn(MOBILE_VISIBILITY[breakpoint], "tab-panel-enter")}>
          {visibleData.map((row, index) => (
            <Fragment key={getRowId(row)}>{renderMobileCard(row, index)}</Fragment>
          ))}
        </div>
      )}

      <div
        className={cn(
          "min-w-0 rounded-xl border border-border/70",
          DESKTOP_VISIBILITY[breakpoint]
        )}
      >
        <Table
          className={tableClassName}
          containerClassName="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring rounded-xl"
          containerProps={{
            role: "region",
            "aria-label": ariaLabel,
            tabIndex: 0,
          }}
        >
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {columns.map((col) => {
                const isSorted = Boolean(col.sortKey && sort?.key === col.sortKey);
                const ariaSort = col.sortKey
                  ? isSorted
                    ? sort?.direction === "asc"
                      ? "ascending"
                      : "descending"
                    : "none"
                  : undefined;

                return (
                  <TableHead
                    key={col.id}
                    scope="col"
                    aria-sort={ariaSort}
                    className={cn(
                      col.align === "end" && "text-end",
                      col.headerClassName
                    )}
                  >
                    {col.sortKey && onSortChange ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleSortClick(col.sortKey!)}
                        className={cn(
                          "-ms-2 min-h-11 gap-1.5 px-2 text-xs font-medium uppercase tracking-wide text-muted-foreground hover:text-foreground",
                          col.align === "end" && "ms-0 -me-2 flex-row-reverse"
                        )}
                      >
                        <span>{col.header}</span>
                        {isSorted ? (
                          sort?.direction === "asc" ? (
                            <ArrowUp aria-hidden="true" className="size-3.5 text-foreground" />
                          ) : (
                            <ArrowDown aria-hidden="true" className="size-3.5 text-foreground" />
                          )
                        ) : (
                          <ArrowUpDown aria-hidden="true" className="size-3.5 opacity-60" />
                        )}
                      </Button>
                    ) : (
                      col.header
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody key={`t-${safePage}`} className="divide-y divide-border tab-panel-enter">
            {visibleData.map((row, index) => (
              <TableRow key={getRowId(row)} className="transition-colors duration-150">
                {columns.map((col) => (
                  <TableCell
                    key={col.id}
                    className={cn(
                      "whitespace-normal",
                      col.align === "end" && "text-end",
                      col.numeric && "tabular-nums",
                      col.cellClassName
                    )}
                  >
                    {col.cell(row, index)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
          {footer ? <TableFooter>{footer}</TableFooter> : null}
        </Table>
      </div>

      {totalPages > 1 && (
        <PaginationBar
          page={safePage}
          totalItems={data.length}
          pageSize={pageSize}
          onPageChange={setPage}
        />
      )}
    </div>
  );
}
