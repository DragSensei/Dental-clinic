import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildAccountFilterOptions,
  buildMiniCalendarCells,
  buildMonthWeekGrid,
  buildWallClockInterval,
  computeNowOffsetPct,
  computeVisibleHourRange,
  filterCalendarAppointments,
  getActiveCalendarAppointments,
  layoutDayEvents,
  normalizePhoneForFilter,
  parseLocalIsoDate,
  SERVER_ANCHOR_DATE,
  toLocalIsoDate,
} from "../../src/components/shared/clinic-big-calendar/calendar-math.ts";

describe("clinic-big-calendar pure math & filtering helpers", () => {
  it("formats and parses local ISO dates with deterministic anchor fallback", () => {
    const sample = new Date(2026, 0, 5, 9, 30, 0);
    assert.equal(toLocalIsoDate(sample), "2026-01-05");

    const parsed = parseLocalIsoDate("2026-11-18");
    assert.equal(parsed.getFullYear(), 2026);
    assert.equal(parsed.getMonth(), 10);
    assert.equal(parsed.getDate(), 18);
    assert.equal(parsed.getHours(), 12);

    assert.equal(parseLocalIsoDate("invalid"), SERVER_ANCHOR_DATE);
    assert.equal(parseLocalIsoDate(""), SERVER_ANCHOR_DATE);
  });

  it("builds wall-clock intervals with 15-minute minimum and 45-minute default duration", () => {
    const standard = buildWallClockInterval("2026-11-18", "09:30", 60);
    assert.equal(standard.start.getHours(), 9);
    assert.equal(standard.start.getMinutes(), 30);
    assert.equal(standard.end.getHours(), 10);
    assert.equal(standard.end.getMinutes(), 30);

    const clamped = buildWallClockInterval("2026-11-18", "14:00", 5);
    assert.equal((clamped.end.getTime() - clamped.start.getTime()) / 60_000, 15);

    const fallback = buildWallClockInterval("2026-11-18", "14:00", 0);
    assert.equal((fallback.end.getTime() - fallback.start.getTime()) / 60_000, 45);
  });

  it("computes visible hour range and now-indicator offset percentage", () => {
    const baseRange = computeVisibleHourRange([], 8, 19);
    assert.deepEqual(baseRange, { minHour: 8, maxHour: 19 });

    const expanded = computeVisibleHourRange(
      [
        {
          start: new Date(2026, 10, 18, 6, 30, 0),
          end: new Date(2026, 10, 18, 20, 15, 0),
        },
        {
          start: new Date(2026, 10, 18, 18, 0, 0),
          end: new Date(2026, 10, 18, 19, 0, 0),
        },
      ],
      8,
      19
    );
    assert.deepEqual(expanded, { minHour: 6, maxHour: 21 });

    assert.equal(computeNowOffsetPct(false, 13 * 60, 8, 18), null);
    assert.equal(computeNowOffsetPct(true, null, 8, 18), null);
    assert.equal(computeNowOffsetPct(true, 7 * 60, 8, 18), null);
    assert.equal(computeNowOffsetPct(true, 19 * 60, 8, 18), null);
    assert.equal(computeNowOffsetPct(true, 13 * 60, 8, 18), 50);
  });

  it("assigns non-overlapping lanes and percentage positions in layoutDayEvents", () => {
    const events = [
      {
        id: "late",
        start: new Date(2026, 10, 18, 11, 0, 0),
        end: new Date(2026, 10, 18, 11, 45, 0),
      },
      {
        id: "early-short",
        start: new Date(2026, 10, 18, 9, 0, 0),
        end: new Date(2026, 10, 18, 9, 30, 0),
      },
      {
        id: "early-overlap",
        start: new Date(2026, 10, 18, 9, 15, 0),
        end: new Date(2026, 10, 18, 10, 0, 0),
      },
    ];

    const layout = layoutDayEvents(events, 8, 18);
    assert.equal(layout.laneCount, 2);
    assert.deepEqual(
      layout.items.map((item) => ({ id: item.event.id, lane: item.lane })),
      [
        { id: "early-short", lane: 0 },
        { id: "early-overlap", lane: 1 },
        { id: "late", lane: 0 },
      ]
    );
    assert.ok(Math.abs(layout.items[0].offsetPct - 10) < 0.001);
    for (const item of layout.items) {
      assert.ok(item.offsetPct >= 0 && item.offsetPct + item.widthPct <= 100);
    }
  });

  it("builds 42-cell mini-calendar grids and variable-row Sunday-first month week grids", () => {
    const novCells = buildMiniCalendarCells(new Date(2026, 10, 15, 12, 0, 0));
    assert.equal(novCells.length, 42);
    assert.equal(novCells[0].iso, "2026-11-01");
    assert.equal(novCells[0].inMonth, true);
    assert.equal(novCells[29].iso, "2026-11-30");
    assert.equal(novCells[29].inMonth, true);
    assert.equal(novCells[30].iso, "2026-12-01");
    assert.equal(novCells[30].inMonth, false);

    // Feb 2026 starts on Sunday Feb 1 (28 days -> exact 4 week rows)
    const febWeeks = buildMonthWeekGrid(new Date(2026, 1, 10, 12, 0, 0));
    assert.equal(febWeeks.length, 4);
    assert.equal(febWeeks[0][0].getDay(), 0);

    // May 2026 starts on Friday May 1 (31 days -> 6 week rows)
    const mayWeeks = buildMonthWeekGrid(new Date(2026, 4, 10, 12, 0, 0));
    assert.equal(mayWeeks.length, 6);
    assert.equal(mayWeeks[0][0].getDay(), 0);
  });

  it("normalizes phones, builds unique sorted account options, and filters active calendar appointments", () => {
    assert.equal(normalizePhoneForFilter("+20 (100) 123-4567"), "+201001234567");

    const appointments = [
      {
        id: "a1",
        patientName: "Zainab Ali",
        email: "Zainab@Example.com",
        phone: "+20 100 111 2222",
        serviceId: "srv-1",
        doctorId: "doc-1",
        date: "2026-11-18",
        time: "09:00",
        status: "confirmed",
        reasonCategory: "checkup",
        note: "Follow-up",
        createdAt: "2026-11-01T10:00:00Z",
      },
      {
        id: "a2",
        patientName: "Amr Hassan",
        email: "amr@example.com",
        phone: "011-999-8888",
        serviceId: "srv-2",
        doctorId: "doc-2",
        date: "2026-11-18",
        time: "11:00",
        status: "checked_in",
        createdAt: "2026-11-01T10:00:00Z",
      },
      {
        id: "a3",
        patientName: "Cancelled Patient",
        email: "cancelled@example.com",
        phone: "0120000000",
        serviceId: "srv-1",
        doctorId: "doc-1",
        date: "2026-11-18",
        time: "12:00",
        status: "cancelled",
        createdAt: "2026-11-01T10:00:00Z",
      },
    ];

    const active = getActiveCalendarAppointments(appointments);
    assert.deepEqual(
      active.map((a) => a.id),
      ["a1", "a2"]
    );

    const options = buildAccountFilterOptions(active, "All accounts");
    assert.deepEqual(options, [
      { value: "all", label: "All accounts" },
      { value: "amr@example.com", label: "Amr Hassan (amr@example.com)" },
      { value: "zainab@example.com", label: "Zainab Ali (zainab@example.com)" },
    ]);

    const byPhone = filterCalendarAppointments(active, {
      showAccountPhoneFilters: true,
      accountFilter: "all",
      phoneFilter: "100-111",
      showDoctor: true,
      doctorCount: 2,
      doctorFilter: "all",
      categoryFilter: "all",
      searchQuery: "",
      getServiceTitle: (id) => id,
      getDoctorName: (id) => id,
    });
    assert.deepEqual(
      byPhone.map((a) => a.id),
      ["a1"]
    );

    const bySearchAndDoctor = filterCalendarAppointments(active, {
      showAccountPhoneFilters: false,
      accountFilter: "zainab@example.com", // ignored when showAccountPhoneFilters is false
      phoneFilter: "ignored",
      showDoctor: true,
      doctorCount: 2,
      doctorFilter: "doc-2",
      categoryFilter: "checked_in",
      searchQuery: "Whitening",
      getServiceTitle: (id) => (id === "srv-2" ? "Laser Whitening" : "Routine Exam"),
      getDoctorName: (id) => (id === "doc-2" ? "Dr. Omar" : "Dr. Layla"),
    });
    assert.deepEqual(
      bySearchAndDoctor.map((a) => a.id),
      ["a2"]
    );
  });
});
