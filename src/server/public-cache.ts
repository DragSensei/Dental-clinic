import { revalidateTag, unstable_cache } from "next/cache";

export const CLINIC_CACHE_TAG = "clinic-catalog";
const CLINIC_TTL_MS = 5 * 60 * 1000;
const HEALTH_TTL_MS = 10 * 1000;
const AVAILABILITY_TTL_MS = 30 * 1000;
const MAX_AVAILABILITY_ENTRIES = 500;

type CacheEntry<T> = { value: T; expiresAt: number };

const clinicFallback = new Map<string, CacheEntry<unknown>>();
const availabilityCache = new Map<string, CacheEntry<unknown>>();
const inFlight = new Map<string, Promise<unknown>>();
let healthEntry: CacheEntry<{ status: "healthy" | "unhealthy"; timestamp: string }> | null = null;
let healthInFlight: Promise<{ status: "healthy" | "unhealthy"; timestamp: string }> | null = null;

function readFresh<T>(map: Map<string, CacheEntry<unknown>>, key: string, now: number): T | undefined {
  const hit = map.get(key);
  if (!hit) return undefined;
  if (hit.expiresAt <= now) {
    map.delete(key);
    return undefined;
  }
  return hit.value as T;
}

function coalesce<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inFlight.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const p = fn().finally(() => {
    inFlight.delete(key);
  });
  inFlight.set(key, p);
  return p;
}

export async function getCachedClinicCatalog<T>(loader: () => Promise<T>, now = Date.now()): Promise<T> {
  try {
    const cachedFn = unstable_cache(loader, [CLINIC_CACHE_TAG], {
      tags: [CLINIC_CACHE_TAG],
      revalidate: Math.floor(CLINIC_TTL_MS / 1000),
    });
    return await cachedFn();
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (!msg.includes("incrementalCache missing")) throw err;
  }

  const cached = readFresh<T>(clinicFallback, CLINIC_CACHE_TAG, now);
  if (cached !== undefined) return cached;

  return coalesce(`clinic:${CLINIC_CACHE_TAG}`, async () => {
    const value = await loader();
    clinicFallback.set(CLINIC_CACHE_TAG, { value, expiresAt: Date.now() + CLINIC_TTL_MS });
    return value;
  });
}

export function invalidateClinicCatalogCache(): void {
  clinicFallback.delete(CLINIC_CACHE_TAG);
  availabilityCache.clear();
  try {
    revalidateTag(CLINIC_CACHE_TAG, { expire: 0 });
  } catch (err) {
    console.warn("[public-cache] Clinic catalog invalidation failed:", err);
  }
}

export async function getCachedHealthStatus(
  loader: () => Promise<{ status: string }>,
  now = Date.now()
): Promise<{ status: "healthy" | "unhealthy"; timestamp: string }> {
  if (healthEntry && healthEntry.expiresAt > now) {
    return healthEntry.value;
  }
  if (healthInFlight) return healthInFlight;

  healthInFlight = (async () => {
    const res = await loader();
    const status = res.status === "healthy" ? "healthy" : "unhealthy";
    const value: { status: "healthy" | "unhealthy"; timestamp: string } = {
      status,
      timestamp: new Date(now).toISOString(),
    };
    healthEntry = { value, expiresAt: now + HEALTH_TTL_MS };
    return value;
  })().finally(() => {
    healthInFlight = null;
  });

  return healthInFlight;
}

export async function getCachedAvailability<T>(
  key: string,
  loader: () => Promise<T>,
  now = Date.now()
): Promise<T> {
  const cached = readFresh<T>(availabilityCache, key, now);
  if (cached !== undefined) return cached;

  return coalesce(`avail:${key}`, async () => {
    const value = await loader();
    if (availabilityCache.size >= MAX_AVAILABILITY_ENTRIES) {
      const oldestKey = availabilityCache.keys().next().value;
      if (oldestKey !== undefined) availabilityCache.delete(oldestKey);
    }
    availabilityCache.set(key, { value, expiresAt: now + AVAILABILITY_TTL_MS });
    return value;
  });
}

export function clearPublicCachesForTest(): void {
  clinicFallback.clear();
  availabilityCache.clear();
  inFlight.clear();
  healthEntry = null;
  healthInFlight = null;
}
