import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isActiveSessionUser } from "@/lib/authz";
import { getAvailableDates, getAvailableSlots } from "@/lib/clinic-db";
import { toErrorResponse } from "@/lib/http";
import { availabilityQuerySchema } from "@/lib/clinic-schemas";
import { getCachedAvailability } from "@/server/public-cache";

export const PUBLIC_ROUTE = "public appointment slot availability lookup for guest and patient booking";

export async function GET(request: NextRequest) {
  try {
    const searchParams =
      request.nextUrl?.searchParams ?? new URL(request.url).searchParams;
    const parsed = availabilityQuerySchema.parse({
      serviceId: searchParams.get("serviceId"),
      doctorId: searchParams.get("doctorId"),
      date: searchParams.get("date") || undefined,
      extended: searchParams.get("extended") || undefined,
    });

    let maxDaysAhead = 21;
    if (parsed.extended) {
      const session = await auth.api.getSession({ headers: request.headers }).catch(() => null);
      const u = session?.user as (Record<string, unknown> | undefined);
      const role = typeof u?.role === "string" ? u.role : "patient";
      if (
        isActiveSessionUser(u) &&
        (role === "admin" || role === "receptionist" || role === "doctor")
      ) {
        maxDaysAhead = 365;
      }
    }

    const cacheKey = `${parsed.doctorId}:${parsed.serviceId}:${parsed.date ?? "dates"}:${maxDaysAhead}`;
    const payload = await getCachedAvailability(cacheKey, async () => {
      if (parsed.date) {
        const slots = await getAvailableSlots(
          parsed.serviceId,
          parsed.doctorId,
          parsed.date,
          undefined,
          { maxDaysAhead }
        );
        return { slots };
      }

      const dates = await getAvailableDates(parsed.serviceId, parsed.doctorId, {
        maxDaysAhead,
        limit: maxDaysAhead > 21 ? 90 : 10,
      });
      return { dates };
    });

    return NextResponse.json(payload);
  } catch (error) {
    return toErrorResponse(error);
  }
}
