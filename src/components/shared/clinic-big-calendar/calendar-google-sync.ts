"use client";

import { authClient } from "@/lib/auth-client";

const GOOGLE_STATUS_TTL_MS = 60_000;
const GOOGLE_FETCH_TIMEOUT_MS = 10_000;
let cachedGoogleStatus: { connected: boolean; fetchedAt: number } | null = null;
let pendingGoogleStatus: Promise<boolean> | null = null;

export function clearGoogleCalendarStatusCache(): void {
  cachedGoogleStatus = null;
  pendingGoogleStatus = null;
}

export async function fetchGoogleCalendarStatus(options?: { force?: boolean }): Promise<boolean> {
  if (
    !options?.force &&
    cachedGoogleStatus &&
    Date.now() - cachedGoogleStatus.fetchedAt < GOOGLE_STATUS_TTL_MS
  ) {
    return cachedGoogleStatus.connected;
  }
  if (!options?.force && pendingGoogleStatus) {
    return pendingGoogleStatus;
  }
  const request = (async () => {
    const res = await fetch("/api/google/calendar", {
      credentials: "include",
      signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return false;
    const data = (await res.json().catch(() => ({}))) as { connected?: boolean };
    const connected = Boolean(data.connected);
    cachedGoogleStatus = { connected, fetchedAt: Date.now() };
    return connected;
  })().finally(() => {
    if (pendingGoogleStatus === request) pendingGoogleStatus = null;
  });
  pendingGoogleStatus = request;
  return request;
}

export async function connectGoogleCalendar(
  callbackURL: string
): Promise<{ ok: boolean; error?: string }> {
  clearGoogleCalendarStatusCache();
  try {
    const linkRes = await authClient.linkSocial({
      provider: "google",
      callbackURL,
    });
    if (linkRes?.error) {
      const signInRes = await authClient.signIn.social({
        provider: "google",
        callbackURL,
      });
      if (signInRes?.error) {
        return { ok: false, error: signInRes.error.message || "google_connect_failed" };
      }
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "google_connect_failed",
    };
  }
}

export async function syncAppointmentToGoogle(input: {
  appointmentId: string;
  date: string;
  time: string;
  durationMinutes: number;
  doctorName?: string;
  title?: string;
  description?: string;
}): Promise<{
  synced: boolean;
  eventId: string | null;
  templateUrl?: string;
  url?: string;
}> {
  const res = await fetch("/api/google/calendar", {
    method: "POST",
    credentials: "include",
    signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as {
    synced?: boolean;
    eventId?: string | null;
    templateUrl?: string;
    url?: string;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || "google_sync_failed");
  }
  return {
    synced: Boolean(data.synced),
    eventId: data.eventId ?? null,
    templateUrl: data.templateUrl,
    url: data.url,
  };
}
