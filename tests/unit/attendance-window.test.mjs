import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  canConfirmAttendanceWindow,
  clinicInstant,
  DEFAULT_ATTENDANCE_CONFIRM_WINDOW_HOURS,
  getCairoTimeIso,
  getCairoTodayIso,
} from "../../src/lib/clinic-time.ts";

describe("attendance confirmation window", () => {
  it("formats one instant as the Cairo calendar date and wall-clock time", () => {
    const afterCairoMidnight = Date.UTC(2026, 11, 1, 22, 5);
    assert.equal(getCairoTodayIso(afterCairoMidnight), "2026-12-02");
    assert.equal(getCairoTimeIso(afterCairoMidnight), "00:05");
  });

  it("defaults to 24 hours", () => {
    assert.equal(DEFAULT_ATTENDANCE_CONFIRM_WINDOW_HOURS, 24);
  });

  it("blocks confirmation when too early (25h out with 24h window)", () => {
    const apptMs = clinicInstant("2026-12-01", "10:00");
    const nowMs = apptMs - 25 * 3_600_000;
    const res = canConfirmAttendanceWindow("2026-12-01", "10:00", 24, nowMs);
    assert.equal(res.allowed, false);
    assert.equal(res.hoursRemaining, 25);
  });

  it("allows confirmation within the configured window (12h out with 24h window)", () => {
    const apptMs = clinicInstant("2026-12-01", "10:00");
    const nowMs = apptMs - 12 * 3_600_000;
    const res = canConfirmAttendanceWindow("2026-12-01", "10:00", 24, nowMs);
    assert.equal(res.allowed, true);
    assert.equal(res.hoursRemaining, 12);
  });

  it("respects custom admin window (e.g. 48h allows 36h out, blocks 60h out)", () => {
    const apptMs = clinicInstant("2026-12-01", "10:00");
    assert.equal(
      canConfirmAttendanceWindow("2026-12-01", "10:00", 48, apptMs - 36 * 3_600_000).allowed,
      true
    );
    assert.equal(
      canConfirmAttendanceWindow("2026-12-01", "10:00", 48, apptMs - 60 * 3_600_000).allowed,
      false
    );
  });
});
