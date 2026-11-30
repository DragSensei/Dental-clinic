import type { HistoryPage } from "@/data/clinic-contracts";

export const HISTORY_PAGE_SIZE = 100;

export function historyPageLimit(limit = HISTORY_PAGE_SIZE): number {
  return Math.min(Math.max(1, limit), HISTORY_PAGE_SIZE);
}

export function historyPage<T extends { id: string }>(rows: T[], limit: number): HistoryPage<T> {
  const items = rows.slice(0, limit);
  return { items, nextCursor: rows.length > limit ? items[items.length - 1].id : null };
}
