export type UpcomingHeroSlot = {
  serviceId: string;
  doctorId: string;
  doctorName: string;
  date: string;
  formattedDate: string;
  time: string;
};

/**
 * Selects up to `limit` bookable slots strictly from authoritative repository availability.
 * Never fabricates fallback times, dates, or clinicians when availability is empty.
 */
export function selectUpcomingHeroSlots({
  primaryServiceId,
  getAvailableDatesForAnyDoctor,
  getAvailableSlotsForAnyDoctor,
  formatDate,
  limit = 3,
}: {
  primaryServiceId?: string;
  getAvailableDatesForAnyDoctor?: (serviceId: string) => string[];
  getAvailableSlotsForAnyDoctor?: (
    serviceId: string,
    date: string
  ) => { time: string; doctorId: string; doctorName: string }[];
  formatDate: (date: string, opts: Intl.DateTimeFormatOptions) => string;
  limit?: number;
}): UpcomingHeroSlot[] {
  if (!primaryServiceId || !getAvailableDatesForAnyDoctor || !getAvailableSlotsForAnyDoctor) {
    return [];
  }

  const availableDates = getAvailableDatesForAnyDoctor(primaryServiceId);
  if (!availableDates || availableDates.length === 0) {
    return [];
  }

  const result: UpcomingHeroSlot[] = [];
  for (const d of availableDates) {
    const slots = getAvailableSlotsForAnyDoctor(primaryServiceId, d);
    for (const s of slots) {
      result.push({
        serviceId: primaryServiceId,
        doctorId: s.doctorId,
        doctorName: s.doctorName,
        date: d,
        formattedDate: formatDate(d, { weekday: "short", month: "short", day: "numeric" }),
        time: s.time,
      });
      if (result.length >= limit) return result;
    }
  }
  return result;
}
