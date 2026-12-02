export const CLINIC_TIME_ZONE = "Africa/Cairo";
export const CLINIC_CALENDAR_LOCATION =
  "BlueHaven Dental Clinic, Makram Ebeid, Nasr City, Cairo";

export const SLOT_STARTS = [
  "09:00",
  "09:45",
  "10:30",
  "11:15",
  "13:00",
  "13:45",
  "14:30",
  "15:15",
  "16:00",
] as const;

const cairoFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: CLINIC_TIME_ZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
  hourCycle: "h23",
});

const cairoIsoDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: CLINIC_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Formats an instant as "YYYY-MM-DD" in the clinic's Africa/Cairo timezone.
 */
export function formatCairoIsoDate(date: Date = new Date()): string {
  return cairoIsoDateFormatter.format(date);
}

/**
 * Returns today's "YYYY-MM-DD" date in Africa/Cairo (avoiding UTC day drift after 22:00 UTC).
 */
export function getCairoTodayIso(now: number | Date = Date.now()): string {
  return formatCairoIsoDate(now instanceof Date ? now : new Date(now));
}

/** Returns the current "HH:MM" clinic wall-clock time for SQL date/time comparisons. */
export function getCairoTimeIso(now: number | Date = Date.now()): string {
  const date = now instanceof Date ? now : new Date(now);
  const parts = cairoFormatter.formatToParts(date);
  const hour = parts.find((part) => part.type === "hour")?.value ?? "00";
  const minute = parts.find((part) => part.type === "minute")?.value ?? "00";
  return `${hour.padStart(2, "0")}:${minute.padStart(2, "0")}`;
}

/**
 * Returns UTC day-of-week (0 = Sunday .. 6 = Saturday) for a canonical "YYYY-MM-DD" string.
 */
export function getIsoDayOfWeek(isoDate: string): number {
  return new Date(`${isoDate}T12:00:00Z`).getUTCDay();
}

/**
 * Returns true when `date` is a valid canonical "YYYY-MM-DD" calendar date.
 */
export function isValidIsoCalendarDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const ms = Date.parse(`${date}T12:00:00.000Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === date;
}

/**
 * Adds a whole number of calendar days to a "YYYY-MM-DD" string without DST drift.
 */
export function addIsoDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0)).toISOString().slice(0, 10);
}

/**
 * Converts a "HH:MM" 24-hour wall-clock string into minutes since midnight.
 */
export function minutes(time: string): number {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

/**
 * Converts clinic-local "YYYY-MM-DD" + "HH:MM" to a UTC epoch ms, DST-safe.
 */
export function clinicInstant(date: string, time: string): number {
  const [yearStr, monthStr, dayStr] = date.split("-");
  const [hourStr, minuteStr] = time.split(":");
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);
  const day = parseInt(dayStr, 10);
  const hour = parseInt(hourStr, 10);
  const minute = parseInt(minuteStr, 10);

  const utcGuess = Date.UTC(year, month - 1, day, hour, minute);

  const parts = cairoFormatter.formatToParts(new Date(utcGuess));
  const p: Record<string, string> = {};
  for (const part of parts) {
    p[part.type] = part.value;
  }

  const cairoYear = parseInt(p.year, 10);
  const cairoMonth = parseInt(p.month, 10);
  const cairoDay = parseInt(p.day, 10);
  const cairoHour = parseInt(p.hour, 10);
  const cairoMinute = parseInt(p.minute, 10);

  const asLocal = Date.UTC(cairoYear, cairoMonth - 1, cairoDay, cairoHour, cairoMinute);
  const offset = asLocal - utcGuess;

  return utcGuess - offset;
}

export function hoursUntil(date: string, time: string, now = Date.now()): number {
  return (clinicInstant(date, time) - now) / 3_600_000;
}

export const CANCEL_WINDOW_HOURS = 24;
export const DEFAULT_ATTENDANCE_CONFIRM_WINDOW_HOURS = 24;
export const DEFAULT_APPOINTMENT_DURATION_MINUTES = 45;

/**
 * Returns true when an unresolved "confirmed" appointment's scheduled slot end time has passed.
 */
export function isAppointmentExpired(
  appointment: { status?: string; date: string; time: string; durationMinutes?: number },
  now = Date.now(),
  durationMinutes?: number
): boolean {
  if (appointment.status && appointment.status !== "confirmed") return false;
  const mins =
    durationMinutes ?? appointment.durationMinutes ?? DEFAULT_APPOINTMENT_DURATION_MINUTES;
  const durationMs = Math.max(0, Number(mins) || 0) * 60_000;
  return clinicInstant(appointment.date, appointment.time) + durationMs <= now;
}

export function canConfirmAttendanceWindow(
  date: string,
  time: string,
  windowHours = DEFAULT_ATTENDANCE_CONFIRM_WINDOW_HOURS,
  now = Date.now()
): { allowed: boolean; hoursRemaining: number } {
  const remaining = hoursUntil(date, time, now);
  return {
    allowed: remaining > 0 && remaining <= windowHours,
    hoursRemaining: Math.max(0, Math.round(remaining * 10) / 10),
  };
}

/**
 * Builds a Google Calendar web template URL using Africa/Cairo instant conversion.
 */
export function buildGoogleCalendarTemplateUrl(input: {
  title: string;
  details?: string;
  location?: string;
  date?: string;
  time?: string;
  startMs?: number;
  durationMinutes?: number;
}): string {
  const toGCal = (ms: number) =>
    new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const startMs =
    input.startMs ??
    (input.date && input.time
      ? clinicInstant(input.date, input.time)
      : Date.now() + 48 * 3_600_000);
  const duration = Math.max(15, Number(input.durationMinutes) || 45);
  const endMs = startMs + duration * 60_000;
  const dates = `${toGCal(startMs)}/${toGCal(endMs)}`;
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
    input.title
  )}&dates=${dates}&details=${encodeURIComponent(
    input.details ?? ""
  )}&location=${encodeURIComponent(input.location ?? CLINIC_CALENDAR_LOCATION)}`;
}
