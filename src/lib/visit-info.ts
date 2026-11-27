export type VisitInfo = {
  locationTitle: string;
  locationAddress: string;
  mapQuery: string;
  phonePrimary: string;
  phoneWhatsapp: string;
  hoursPrimary: string;
  hoursSecondary: string;
  hoursNote: string;
  email: string;
  emergencyPhone: string;
};

export const DEFAULT_VISIT_INFO: VisitInfo = Object.freeze({
  locationTitle: "Synapsys Office, Nasr City",
  locationAddress:
    "Makram Ebeid / Abbas El Akkad District, Nasr City, Cairo Governorate, Egypt. Convenient parking and wheelchair accessible.",
  mapQuery: "Synapsys Nasr City Cairo Egypt",
  phonePrimary: "+20 2 2270 9988",
  phoneWhatsapp: "+20 100 456 7890",
  hoursPrimary: "Sat – Thu: 9:00 AM – 8:00 PM",
  hoursSecondary: "Friday: Emergency on-call only",
  hoursNote: "Appointments prioritized",
  email: "contact@bluehavendental.com",
  emergencyPhone: "+20 122 000 9988 (24/7)",
});

export function normalizeVisitInfo(raw: unknown): VisitInfo {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return DEFAULT_VISIT_INFO;
  }
  const src = raw as Record<string, unknown>;
  const pick = (key: keyof VisitInfo): string => {
    const val = src[key];
    return typeof val === "string" && val.trim().length > 0
      ? val.trim()
      : DEFAULT_VISIT_INFO[key];
  };
  return {
    locationTitle: pick("locationTitle"),
    locationAddress: pick("locationAddress"),
    mapQuery: pick("mapQuery"),
    phonePrimary: pick("phonePrimary"),
    phoneWhatsapp: pick("phoneWhatsapp"),
    hoursPrimary: pick("hoursPrimary"),
    hoursSecondary: pick("hoursSecondary"),
    hoursNote: pick("hoursNote"),
    email: pick("email"),
    emergencyPhone: pick("emergencyPhone"),
  };
}

export function buildClinicMapUrls(rawQuery: string): {
  externalUrl: string;
  embedUrl: string;
} {
  const rawTrimmed = rawQuery.trim();
  const hasUnsafeScheme =
    /^[a-z][a-z0-9+.-]*:/i.test(rawTrimmed) && !/^https?:\/\//i.test(rawTrimmed);
  const trimmed =
    !rawTrimmed || hasUnsafeScheme ? DEFAULT_VISIT_INFO.mapQuery : rawTrimmed;
  let embedQuery = trimmed;
  let externalUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(trimmed)}`;

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        externalUrl = parsed.toString();
        const qParam = parsed.searchParams.get("query") ?? parsed.searchParams.get("q");
        if (qParam?.trim()) {
          embedQuery = qParam.trim();
        } else {
          const placeMatch = parsed.pathname.match(/\/maps\/place\/([^/]+)/);
          const coordMatch = parsed.href.match(/@(-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?)/);
          if (placeMatch?.[1]) {
            embedQuery = decodeURIComponent(placeMatch[1].replace(/\+/g, " "));
          } else if (coordMatch?.[1]) {
            embedQuery = coordMatch[1];
          } else {
            embedQuery = DEFAULT_VISIT_INFO.mapQuery;
          }
        }
      }
    } catch {
      embedQuery = DEFAULT_VISIT_INFO.mapQuery;
    }
  }

  return {
    externalUrl,
    embedUrl: `https://maps.google.com/maps?q=${encodeURIComponent(embedQuery)}&z=15&ie=UTF8&output=embed`,
  };
}
