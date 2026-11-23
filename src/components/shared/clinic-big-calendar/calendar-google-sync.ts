"use client";

import { authClient } from "@/lib/auth-client";

export async function fetchGoogleCalendarStatus(): Promise<boolean> {
  const res = await fetch("/api/google/calendar", { credentials: "include" });
  if (!res.ok) return false;
  const data = (await res.json().catch(() => ({}))) as { connected?: boolean };
  return Boolean(data.connected);
}

export async function connectGoogleCalendar(
  callbackURL: string
): Promise<{ ok: boolean; error?: string }> {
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
}): Promise<{
  synced: boolean;
  eventId: string | null;
  templateUrl?: string;
  url?: string;
}> {
  const res = await fetch("/api/google/calendar", {
    method: "POST",
    credentials: "include",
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
