import { ClinicError, type ClinicErrorCode } from "@/lib/clinic-errors";

export type TtlLoader<T> = {
  load: (options?: { force?: boolean }) => Promise<T>;
  reset: () => void;
};

/**
 * Fetch JSON from an internal API route with credentials and throw ClinicError on non-OK responses.
 */
export async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const body = (await res.json().catch(() => ({}))) as { error?: ClinicErrorCode };
  if (!res.ok) {
    throw new ClinicError(body?.error ?? "request_failed");
  }
  return body as T;
}

/**
 * In-flight deduplicating loader with a time-to-live cache and manual reset.
 * Failed fetches are not cached so subsequent calls can retry immediately.
 */
export function createTtlLoader<T>(
  fetcher: () => Promise<T>,
  ttlMs = 15_000
): TtlLoader<T> {
  let cached: { value: T; loadedAt: number } | null = null;
  let inFlight: Promise<T> | null = null;
  let epoch = 0;

  return {
    load(options?: { force?: boolean }): Promise<T> {
      if (
        !options?.force &&
        cached &&
        Date.now() - cached.loadedAt < ttlMs
      ) {
        return Promise.resolve(cached.value);
      }
      if (!options?.force && inFlight) {
        return inFlight;
      }

      const callEpoch = epoch;
      const request = fetcher()
        .then((value) => {
          if (callEpoch === epoch) {
            cached = { value, loadedAt: Date.now() };
          }
          return value;
        })
        .finally(() => {
          if (inFlight === request) {
            inFlight = null;
          }
        });

      inFlight = request;
      return request;
    },
    reset() {
      epoch += 1;
      cached = null;
      inFlight = null;
    },
  };
}
