import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  addIsoDays,
  buildGoogleCalendarTemplateUrl,
  formatCairoIsoDate,
  getCairoTodayIso,
  getIsoDayOfWeek,
  minutes,
  SLOT_STARTS,
} from "../../src/lib/clinic-time.ts";
import {
  formatCairoTimestamp,
  formatEgp,
  formatShortDate,
  SHORT_DATE_OPTIONS,
} from "../../src/i18n/format.ts";
import {
  formatInvoiceShortId,
  getInitials,
  normalizePhone,
} from "../../src/lib/utils.ts";
import { withMockFetch, withMockWindow } from "../helpers/mock-fetch.mjs";

describe("canonical Africa/Cairo time, i18n formatting, and normalization helpers", () => {
  it("computes getCairoTodayIso and formatCairoIsoDate across 22:00-23:59 UTC without 1-day drift", () => {
    // Winter (UTC+2): 22:30 UTC on Nov 25 is 00:30 Nov 26 in Africa/Cairo
    const winterLateUtc = Date.UTC(2026, 10, 25, 22, 30, 0);
    assert.equal(getCairoTodayIso(winterLateUtc), "2026-11-26");
    assert.equal(formatCairoIsoDate(new Date(winterLateUtc)), "2026-11-26");

    // Summer DST (UTC+3): 21:30 UTC on Jul 15 is 00:30 Jul 16 in Africa/Cairo
    const summerLateUtc = Date.UTC(2026, 6, 15, 21, 30, 0);
    assert.equal(getCairoTodayIso(summerLateUtc), "2026-07-16");

    // Daytime UTC matches same Cairo calendar day
    assert.equal(getCairoTodayIso(Date.UTC(2026, 10, 25, 12, 0, 0)), "2026-11-25");
  });

  it("provides pure slot/date helpers and Google Calendar template URL builder", () => {
    assert.equal(minutes("09:45"), 585);
    assert.equal(SLOT_STARTS[0], "09:00");
    assert.equal(addIsoDays("2026-11-30", 1), "2026-12-01");
    assert.equal(getIsoDayOfWeek("2026-11-27"), 5); // Friday

    const url = buildGoogleCalendarTemplateUrl({
      title: "Dental Appointment - Checkup",
      details: "Appointment with Dr. Omar (Ref #apt-1).",
      date: "2026-11-24",
      time: "10:00",
      durationMinutes: 45,
    });
    assert.match(url, /^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE/);
    assert.match(url, /dates=20261124T080000Z\/20261124T084500Z/);
  });

  it("formats EGP currency, short dates, and Cairo timestamps using Western digits in EN and AR", () => {
    const enEgp = formatEgp(1500, "en", "EGP");
    const arEgp = formatEgp(1500, "ar", "ج.م");
    assert.equal(enEgp, "1,500 EGP");
    assert.ok(arEgp.includes("1,500") || arEgp.includes("1500"));
    assert.ok(arEgp.endsWith("ج.م"));
    assert.doesNotMatch(arEgp, /[٠-٩]/);

    assert.deepEqual(SHORT_DATE_OPTIONS, { month: "short", day: "numeric", year: "numeric" });
    const arShortDate = formatShortDate("2026-11-25", "ar");
    assert.doesNotMatch(arShortDate, /[٠-٩]/);
    assert.match(arShortDate, /2026/);

    const tsAr = formatCairoTimestamp("2026-11-25T22:30:00Z", "ar");
    assert.doesNotMatch(tsAr, /[٠-٩]/);
    assert.match(tsAr, /26/);
  });

  it("normalizes phone numbers, invoice short IDs, and display initials", () => {
    assert.equal(normalizePhone("+20 (10) 123-4567"), "+20101234567");
    assert.equal(formatInvoiceShortId("inv-2026-9a"), "2026-9A");
    assert.equal(formatInvoiceShortId("inv-abcdefgh", 6), "CDEFGH");
    assert.equal(getInitials("Dr. Omar Farouk"), "OF");
    assert.equal(getInitials("د. ليلى حسن"), "لح");
    assert.equal(getInitials("   "), "DR");
  });

  it("restores global fetch and window after both normal completion and thrown errors", async () => {
    const prevFetch = globalThis.fetch;
    const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, "window");
    const prevWindow = globalThis.window;

    await assert.rejects(
      () =>
        withMockWindow({ marker: true }, () =>
          withMockFetch(
            async () => new Response("{}"),
            async () => {
              assert.equal(globalThis.window.marker, true);
              throw new Error("boom");
            }
          )
        ),
      /boom/
    );

    assert.equal(globalThis.fetch, prevFetch);
    assert.equal(Object.prototype.hasOwnProperty.call(globalThis, "window"), hadWindow);
    if (hadWindow) assert.equal(globalThis.window, prevWindow);
  });
});
