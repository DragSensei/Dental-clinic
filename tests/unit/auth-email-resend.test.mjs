import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { envValue } from "../../src/server/env.ts";
import { sendClinicEmail } from "../../src/lib/auth.ts";
import {
  clearGoogleCalendarStatusCache,
  fetchGoogleCalendarStatus,
  syncAppointmentToGoogle,
} from "../../src/components/shared/clinic-big-calendar/calendar-google-sync.ts";
import { withMockFetch } from "../helpers/mock-fetch.mjs";

const originalConsoleError = console.error;
const originalConsoleWarn = console.warn;

afterEach(() => {
  console.error = originalConsoleError;
  console.warn = originalConsoleWarn;
  delete process.env.TEST_ENV_HELPER_VAL;
  clearGoogleCalendarStatusCache();
});

describe("envValue, Resend email adapter, and Google Calendar fetch adapter", () => {
  it("envValue trims whitespace and filters configured placeholders", () => {
    process.env.TEST_ENV_HELPER_VAL = "  re_...  ";
    assert.equal(envValue("TEST_ENV_HELPER_VAL", ["re_..."]), undefined);

    process.env.TEST_ENV_HELPER_VAL = "  re_live_123  ";
    assert.equal(envValue("TEST_ENV_HELPER_VAL", ["re_..."]), "re_live_123");
  });

  it("sendClinicEmail handles missing client, { data }, { error }, timeout, and thrown errors gracefully", async () => {
    const warnings = [];
    const errors = [];
    console.warn = (...args) => warnings.push(args);
    console.error = (...args) => errors.push(args);

    const dummyElement = React.createElement("div", null, "test");

    const unconfigured = await sendClinicEmail(
      { to: "a@example.com", subject: "Test", react: dummyElement, label: "verify" },
      { client: null }
    );
    assert.deepEqual(unconfigured, { ok: false, reason: "not_configured" });
    assert.equal(warnings.length, 1);

    const sent = await sendClinicEmail(
      { to: "a@example.com", subject: "Verify", react: dummyElement },
      {
        client: {
          emails: {
            send: async () => ({ data: { id: "msg_123" }, error: null }),
          },
        },
      }
    );
    assert.deepEqual(sent, { ok: true, id: "msg_123" });

    const apiError = await sendClinicEmail(
      { to: "a@example.com", subject: "Reset", react: dummyElement, label: "reset" },
      {
        client: {
          emails: {
            send: async () => ({
              data: null,
              error: { name: "validation_error", message: "Invalid sender" },
            }),
          },
        },
      }
    );
    assert.deepEqual(apiError, { ok: false, reason: "api_error" });

    const timedOut = await sendClinicEmail(
      { to: "a@example.com", subject: "Reset", react: dummyElement, label: "reset" },
      {
        timeoutMs: 15,
        client: {
          emails: {
            send: () => new Promise(() => {}),
          },
        },
      }
    );
    assert.deepEqual(timedOut, { ok: false, reason: "timeout" });

    const rejected = await sendClinicEmail(
      { to: "a@example.com", subject: "Reset", react: dummyElement, label: "reset" },
      {
        client: {
          emails: {
            send: async () => {
              throw new Error("network down");
            },
          },
        },
      }
    );
    assert.deepEqual(rejected, { ok: false, reason: "exception" });
    assert.equal(errors.length, 3);
  });

  it("calendar-google-sync attaches AbortSignal timeout to status and sync fetch calls", async () => {
    const signals = [];

    await withMockFetch(
      async (_url, init) => {
        signals.push(init?.signal);
        return new Response(
          JSON.stringify({ connected: true, synced: true, eventId: "evt_1" }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
      async () => {
        const connected = await fetchGoogleCalendarStatus({ force: true });
        assert.equal(connected, true);

        const sync = await syncAppointmentToGoogle({
          appointmentId: "apt-1",
          date: "2026-11-26",
          time: "10:00",
          durationMinutes: 45,
          doctorName: "Dr. Omar",
        });
        assert.equal(sync.synced, true);
        assert.equal(sync.eventId, "evt_1");
      }
    );

    assert.equal(signals.length, 2);
    for (const sig of signals) {
      assert.ok(sig instanceof AbortSignal, "Expected AbortSignal timeout on Google Calendar fetch");
    }
  });
});
