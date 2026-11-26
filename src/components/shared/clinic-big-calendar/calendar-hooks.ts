"use client";

import { useSyncExternalStore } from "react";
import { SERVER_ANCHOR_DATE } from "./calendar-math";

let cachedClientNow: Date | null = null;
const noopSubscribe = () => () => {};

function subscribeClientNow(listener: () => void) {
  if (typeof window !== "undefined" && !cachedClientNow) {
    cachedClientNow = new Date();
  }
  void listener;
  return () => {};
}

function getClientNowSnapshot(): Date {
  if (!cachedClientNow) {
    cachedClientNow = new Date();
  }
  return cachedClientNow;
}

function getServerNowSnapshot(): Date {
  return SERVER_ANCHOR_DATE;
}

export function useHydrationSafeNow(): { mounted: boolean; now: Date } {
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  );
  const now = useSyncExternalStore(
    subscribeClientNow,
    getClientNowSnapshot,
    getServerNowSnapshot
  );
  return { mounted, now };
}

const MOBILE_QUERY = "(max-width: 767px)";

function subscribeMobile(listener: () => void) {
  const mq = window.matchMedia(MOBILE_QUERY);
  mq.addEventListener("change", listener);
  return () => mq.removeEventListener("change", listener);
}

export function useIsMobileViewport(): boolean {
  return useSyncExternalStore(
    subscribeMobile,
    () => window.matchMedia(MOBILE_QUERY).matches,
    () => false
  );
}
