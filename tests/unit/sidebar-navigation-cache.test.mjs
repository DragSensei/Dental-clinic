import test from "node:test";
import assert from "node:assert/strict";
import {
  hydrateAccounts,
  hydrateAppointments,
  resetDemo,
} from "../../src/data/clinic-repository.ts";
import {
  clearGoogleCalendarStatusCache,
  fetchGoogleCalendarStatus,
} from "../../src/components/shared/clinic-big-calendar/calendar-google-sync.ts";

test("clinic-repository hydration deduplicates within TTL and supports force/reset", async () => {
  resetDemo();
  const originalWindow = globalThis.window;
  const originalFetch = globalThis.fetch;

  let accountCalls = 0;
  let appointmentCalls = 0;

  globalThis.window = {};
  globalThis.fetch = async (url) => {
    if (url === "/api/admin/accounts") {
      accountCalls += 1;
      return new Response(JSON.stringify({ accounts: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (url === "/api/appointments?scope=all") {
      appointmentCalls += 1;
      return new Response(JSON.stringify({ appointments: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ error: "not_found" }), { status: 404 });
  };

  try {
    await hydrateAccounts();
    await hydrateAccounts();
    assert.equal(accountCalls, 1, "second hydrateAccounts within TTL should reuse cache");

    await hydrateAccounts({ force: true });
    assert.equal(accountCalls, 2, "force: true should bypass TTL");

    await Promise.all([hydrateAppointments(), hydrateAppointments()]);
    assert.equal(appointmentCalls, 1, "concurrent hydrateAppointments should share one request");

    resetDemo();
    await hydrateAppointments();
    assert.equal(appointmentCalls, 2, "resetDemo should clear hydration TTL timestamps");
  } finally {
    globalThis.window = originalWindow;
    globalThis.fetch = originalFetch;
    resetDemo();
  }
});

test("fetchGoogleCalendarStatus deduplicates concurrent calls, caches within TTL, and clears cleanly", async () => {
  clearGoogleCalendarStatusCache();
  const originalFetch = globalThis.fetch;
  let calls = 0;

  globalThis.fetch = async (url) => {
    assert.equal(url, "/api/google/calendar");
    calls += 1;
    return new Response(JSON.stringify({ connected: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  try {
    const [a, b] = await Promise.all([
      fetchGoogleCalendarStatus(),
      fetchGoogleCalendarStatus(),
    ]);
    assert.equal(a, true);
    assert.equal(b, true);
    assert.equal(calls, 1, "concurrent calls should share one in-flight fetch");

    const c = await fetchGoogleCalendarStatus();
    assert.equal(c, true);
    assert.equal(calls, 1, "subsequent call within TTL should hit cache");

    clearGoogleCalendarStatusCache();
    const d = await fetchGoogleCalendarStatus();
    assert.equal(d, true);
    assert.equal(calls, 2, "clearGoogleCalendarStatusCache should force a fresh fetch");
  } finally {
    globalThis.fetch = originalFetch;
    clearGoogleCalendarStatusCache();
  }
});
