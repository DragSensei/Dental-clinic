import type { Appointment } from "@/data/clinic-contracts";
import type { Locale } from "@/i18n/locales";

// Deterministic server/hydration anchor prevents React #418/#419 mismatches across SSR and browser timezones.
export const SERVER_ANCHOR_DATE = new Date(2026, 10, 17, 12, 0, 0);
export const DEFAULT_HOURS_START = 8;
export const DEFAULT_HOURS_END = 19;

export type PositionedEvent<T = { start: Date; end: Date }> = {
  event: T;
  lane: number;
  offsetPct: number;
  widthPct: number;
};

export type MiniCalendarCell = {
  date: Date;
  iso: string;
  inMonth: boolean;
};

export type CalendarFilterCriteria = {
  showAccountPhoneFilters: boolean;
  accountFilter: string;
  phoneFilter: string;
  showDoctor: boolean;
  doctorCount: number;
  doctorFilter: string;
  categoryFilter: string;
  searchQuery: string;
  getServiceTitle: (serviceId: string) => string;
  getDoctorName: (doctorId: string) => string;
};

export function toLocalIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseLocalIsoDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return SERVER_ANCHOR_DATE;
  return new Date(y, m - 1, d, 12, 0, 0);
}

export function buildWallClockInterval(
  dateStr: string,
  timeStr: string,
  durationMinutes: number
): { start: Date; end: Date } {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh, mm] = timeStr.split(":").map(Number);
  const start = new Date(
    Number.isFinite(y) ? y : 2026,
    Number.isFinite(m) ? m - 1 : 10,
    Number.isFinite(d) ? d : 17,
    Number.isFinite(hh) ? hh : 9,
    Number.isFinite(mm) ? mm : 0,
    0,
    0
  );
  const safeDuration = Math.max(15, Number(durationMinutes) || 45);
  const end = new Date(start.getTime() + safeDuration * 60_000);
  return { start, end };
}

export function intlLocaleTag(locale: Locale): string {
  return locale === "ar" ? "ar-u-nu-latn" : "en-US";
}

export function formatHourHeading(hour: number, locale: Locale): string {
  const d = new Date(Date.UTC(2026, 0, 1, hour, 0, 0));
  return new Intl.DateTimeFormat(intlLocaleTag(locale), {
    timeZone: "UTC",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

export function computeVisibleHourRange(
  events: readonly { start: Date; end: Date }[],
  baseStart = DEFAULT_HOURS_START,
  baseEnd = DEFAULT_HOURS_END
): { minHour: number; maxHour: number } {
  let minH = baseStart;
  let maxH = baseEnd;
  for (const ev of events) {
    const sh = ev.start.getHours();
    const eh = ev.end.getHours() + (ev.end.getMinutes() > 0 ? 1 : 0);
    if (sh < minH) minH = Math.max(0, sh);
    if (eh > maxH) maxH = Math.min(24, eh);
  }
  return { minHour: minH, maxHour: Math.max(minH + 1, maxH) };
}

export function computeNowOffsetPct(
  mounted: boolean,
  nowMinutesOfDay: number | null,
  minHour: number,
  maxHour: number
): number | null {
  const windowStartMin = minHour * 60;
  const windowTotalMin = Math.max(60, (maxHour - minHour) * 60);
  if (
    !mounted ||
    nowMinutesOfDay === null ||
    nowMinutesOfDay < windowStartMin ||
    nowMinutesOfDay > maxHour * 60
  ) {
    return null;
  }
  return ((nowMinutesOfDay - windowStartMin) / windowTotalMin) * 100;
}

export function layoutDayEvents<T extends { start: Date; end: Date }>(
  dayEvents: readonly T[],
  minHour: number,
  maxHour: number
): { items: PositionedEvent<T>[]; laneCount: number } {
  const windowStartMin = minHour * 60;
  const windowEndMin = maxHour * 60;
  const totalWindowMin = Math.max(60, windowEndMin - windowStartMin);

  const sorted = [...dayEvents].sort((a, b) => {
    const diff = a.start.getTime() - b.start.getTime();
    if (diff !== 0) return diff;
    return b.end.getTime() - a.end.getTime();
  });

  const laneEnds: number[] = [];
  const items: PositionedEvent<T>[] = [];

  for (const ev of sorted) {
    const startMin = ev.start.getHours() * 60 + ev.start.getMinutes();
    const rawDuration = Math.max(20, Math.round((ev.end.getTime() - ev.start.getTime()) / 60_000));
    const clampedStart = Math.max(windowStartMin, Math.min(windowEndMin - 15, startMin));
    const visualEnd = Math.min(windowEndMin, clampedStart + Math.max(rawDuration, 35));

    let assignedLane = laneEnds.findIndex((laneEnd) => laneEnd <= clampedStart);
    if (assignedLane === -1) {
      assignedLane = laneEnds.length;
      laneEnds.push(visualEnd);
    } else {
      laneEnds[assignedLane] = visualEnd;
    }

    const offsetPct = ((clampedStart - windowStartMin) / totalWindowMin) * 100;
    const widthPct = (Math.max(rawDuration, 30) / totalWindowMin) * 100;

    items.push({
      event: ev,
      lane: assignedLane,
      offsetPct,
      widthPct: Math.min(100 - offsetPct, widthPct),
    });
  }

  return { items, laneCount: Math.max(1, laneEnds.length) };
}

export function buildMiniCalendarCells(visibleMonthDate: Date): MiniCalendarCell[] {
  const year = visibleMonthDate.getFullYear();
  const month = visibleMonthDate.getMonth();
  const firstOfMonth = new Date(year, month, 1, 12, 0, 0);
  const startWeekday = firstOfMonth.getDay();
  const startGrid = new Date(year, month, 1 - startWeekday, 12, 0, 0);
  return Array.from({ length: 42 }, (_, idx) => {
    const cell = new Date(
      startGrid.getFullYear(),
      startGrid.getMonth(),
      startGrid.getDate() + idx,
      12,
      0,
      0
    );
    return {
      date: cell,
      iso: toLocalIsoDate(cell),
      inMonth: cell.getMonth() === month,
    };
  });
}

export function buildMonthWeekGrid(anchorDate: Date): Date[][] {
  const month = anchorDate.getMonth();
  const first = new Date(anchorDate.getFullYear(), month, 1, 12);
  const gridStart = new Date(first);
  gridStart.setDate(1 - first.getDay()); // Sunday-first
  const daysInMonth = new Date(anchorDate.getFullYear(), month + 1, 0).getDate();
  const rows = Math.ceil((first.getDay() + daysInMonth) / 7);
  return Array.from({ length: rows }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const day = new Date(gridStart);
      day.setDate(gridStart.getDate() + w * 7 + d);
      return day;
    })
  );
}

export function normalizePhoneForFilter(value: string): string {
  return value.replace(/[^0-9+]/g, "").toLowerCase();
}

export function getActiveCalendarAppointments(
  appointments: readonly Appointment[]
): Appointment[] {
  return appointments.filter((a) => a.status !== "cancelled");
}

export function buildAccountFilterOptions(
  appointments: readonly Appointment[],
  allAccountsLabel: string
): Array<{ value: string; label: string }> {
  const seen = new Map<string, string>();
  for (const appt of appointments) {
    const email = appt.email.trim().toLowerCase();
    if (email && !seen.has(email)) {
      seen.set(email, `${appt.patientName} (${email})`);
    }
  }
  return [
    { value: "all", label: allAccountsLabel },
    ...Array.from(seen.entries())
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([value, label]) => ({ value, label })),
  ];
}

export function filterCalendarAppointments(
  appointments: readonly Appointment[],
  {
    showAccountPhoneFilters,
    accountFilter,
    phoneFilter,
    showDoctor,
    doctorCount,
    doctorFilter,
    categoryFilter,
    searchQuery,
    getServiceTitle,
    getDoctorName,
  }: CalendarFilterCriteria
): Appointment[] {
  const normalizedPhone = normalizePhoneForFilter(phoneFilter.trim());
  const q = searchQuery.trim().toLowerCase();

  return appointments.filter((appt) => {
    if (showAccountPhoneFilters && accountFilter !== "all") {
      if (appt.email.trim().toLowerCase() !== accountFilter.toLowerCase()) return false;
    }
    if (showAccountPhoneFilters && normalizedPhone) {
      const apptPhone = normalizePhoneForFilter(appt.phone ?? "");
      if (!apptPhone.includes(normalizedPhone)) return false;
    }
    if (showDoctor && doctorCount > 1 && doctorFilter !== "all") {
      if (appt.doctorId !== doctorFilter) return false;
    }
    if (categoryFilter === "checkup") {
      if (appt.reasonCategory !== "checkup") return false;
    } else if (categoryFilter !== "all") {
      if (appt.status !== categoryFilter) return false;
    }
    if (q) {
      const srvTitle = getServiceTitle(appt.serviceId);
      const docName = getDoctorName(appt.doctorId);
      const haystack = `${appt.patientName} ${appt.email} ${appt.phone} ${srvTitle} ${docName} ${appt.note ?? ""}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}
