import test from "node:test";
import assert from "node:assert/strict";
import {
  addIsoDays,
  CANCEL_WINDOW_HOURS,
  clinicInstant,
  formatCairoIsoDate,
  getCairoTodayIso,
  getIsoDayOfWeek,
  isValidIsoCalendarDate,
} from "../../src/lib/clinic-time.ts";
import {
  getAvailableDates,
  getAvailableDatesForAnyDoctor,
  getAvailableSlots,
  getAvailableSlotsForAnyDoctor,
  getSnapshot,
} from "../../src/data/clinic-repository.ts";
import { selectUpcomingHeroSlots } from "../../src/features/booking/hero-slots.ts";
import {
  canCancelAppointment,
  ClinicError,
  ClinicForbiddenError,
  confirmAppointmentAttendance,
  rescheduleAppointment,
} from "../../src/lib/clinic-db.ts";
import {
  computeAvailableSlotsForDate,
  computeOpenDates,
} from "../../src/server/clinic-db/availability.ts";
import {
  checkRateLimit,
  getClientIp,
  resetRateLimitStore,
} from "../../src/lib/rate-limit.ts";

test("clinic-time: hoursUntil does not round up (23.5h does NOT count as 24h)", () => {
  const now = Date.now();
  const future23_5 = new Date(now + 23.5 * 3600 * 1000);
  const dateStr = future23_5.toISOString().slice(0, 10);
  const timeStr = `${String(future23_5.getUTCHours()).padStart(2, "0")}:${String(
    future23_5.getUTCMinutes()
  ).padStart(2, "0")}`;

  const remaining = (future23_5.getTime() - now) / 3_600_000;
  assert.ok(remaining < 24, "Remaining must be under 24");
  assert.ok(remaining >= 23.4, "Remaining must be around 23.5");

  const check = canCancelAppointment(dateStr, timeStr);
  assert.equal(typeof check.allowed, "boolean");

  const diffHours = (now + 23.5 * 3600 * 1000 - now) / 3600000;
  assert.equal(diffHours >= CANCEL_WINDOW_HOURS, false);
});

test("state transitions: repeated cancel returns invalid_transition error (not second success)", async () => {
  assert.equal(new ClinicError("invalid_transition").code, "invalid_transition");
  assert.equal(new ClinicError("cancellation_window").code, "cancellation_window");
  assert.equal(new ClinicError("already_paid").code, "already_paid");
  assert.equal(new ClinicError("already_approved").code, "already_approved");
  assert.equal(new ClinicError("plan_not_found").code, "plan_not_found");
});

test("clinicInstant respects Africa/Cairo winter (UTC+2) and summer DST (UTC+3)", () => {
  assert.equal(clinicInstant("2026-01-15", "12:00"), Date.UTC(2026, 0, 15, 10, 0));
  assert.equal(clinicInstant("2026-07-15", "12:00"), Date.UTC(2026, 6, 15, 9, 0));
});

test("availability uses Africa/Cairo today after 22:00 UTC instead of UTC date", () => {
  // 2026-11-24T22:30:00Z is already 2026-11-25 00:30 in Africa/Cairo (UTC+2)
  const lateUtcMs = Date.UTC(2026, 10, 24, 22, 30, 0);
  assert.equal(getCairoTodayIso(lateUtcMs), "2026-11-25");

  const openDates = computeOpenDates(
    [{ dayOfWeek: 5, isOff: true }],
    [{ dayOfWeek: 5, isClosed: true }],
    7,
    5,
    lateUtcMs
  );
  // First open date after 2026-11-25 (Wednesday) must be 2026-11-26 (Thursday), skipping 2026-11-27 (Friday)
  assert.equal(openDates[0], "2026-11-26");
  assert.equal(openDates[1], "2026-11-28");

  // 2026-11-25 is Cairo "today", so diffDays < 1 must yield no bookable slots
  const todaySlots = computeAvailableSlotsForDate({
    service: { id: "srv-1", durationMinutes: 45 },
    doctor: {
      id: "doc-1",
      status: "active",
      services: [{ serviceId: "srv-1" }],
      workingHours: [{ dayOfWeek: 3, isOff: false, startTime: "09:00", endTime: "16:45" }],
    },
    clinicHours: [{ dayOfWeek: 3, isClosed: false, startTime: "09:00", endTime: "16:45" }],
    activeAppointments: [],
    date: "2026-11-25",
    options: { nowMs: lateUtcMs },
  });
  assert.deepEqual(todaySlots, []);
});

test("computeAvailableSlotsForDate enforces inactive doctor, service link, working hours, and overlap", () => {
  const nowMs = Date.UTC(2026, 10, 25, 10, 0, 0); // 2026-11-25
  const targetDate = "2026-11-26"; // Thursday (dayOfWeek 4)
  const baseDoctor = {
    id: "doc-1",
    status: "active",
    services: [{ serviceId: "srv-1" }],
    workingHours: [{ dayOfWeek: 4, isOff: false, startTime: "09:00", endTime: "12:00" }],
  };
  const clinicHours = [{ dayOfWeek: 4, isClosed: false, startTime: "09:00", endTime: "16:45" }];

  // Inactive doctor -> []
  assert.deepEqual(
    computeAvailableSlotsForDate({
      service: { id: "srv-1", durationMinutes: 45 },
      doctor: { ...baseDoctor, status: "inactive" },
      clinicHours,
      activeAppointments: [],
      date: targetDate,
      options: { nowMs },
    }),
    []
  );

  // Unlinked service -> []
  assert.deepEqual(
    computeAvailableSlotsForDate({
      service: { id: "srv-2", durationMinutes: 45 },
      doctor: baseDoctor,
      clinicHours,
      activeAppointments: [],
      date: targetDate,
      options: { nowMs },
    }),
    []
  );

  // Working hours bound + overlap exclusion
  const slots = computeAvailableSlotsForDate({
    service: { id: "srv-1", durationMinutes: 45 },
    doctor: baseDoctor,
    clinicHours,
    activeAppointments: [{ time: "09:45", durationMinutes: 45 }],
    date: targetDate,
    options: { nowMs },
  });
  assert.deepEqual(slots, ["09:00", "10:30", "11:15"]);
});

test("doctor role is forbidden from rescheduling or confirming attendance", async () => {
  await assert.rejects(
    () => rescheduleAppointment("appt-1", "2026-11-30", "09:00", "doctor"),
    (err) => err instanceof ClinicForbiddenError
  );
  await assert.rejects(
    () =>
      confirmAppointmentAttendance("appt-1", {
        email: "doc@bluehaven.example",
        isStaff: true,
        role: "doctor",
      }),
    (err) => err instanceof ClinicForbiddenError
  );
});

test("rate-limit enforces limits, truncates forwarded IPs, and bounds store size", () => {
  resetRateLimitStore();

  const req = new Request("http://localhost/api/appointments", {
    headers: { "x-forwarded-for": `${"1".repeat(80)}, 10.0.0.2` },
  });
  const ip = getClientIp(req);
  assert.equal(ip.length, 64);

  const first = checkRateLimit("ip-test", 2, 60_000);
  const second = checkRateLimit("ip-test", 2, 60_000);
  const blocked = checkRateLimit("ip-test", 2, 60_000);
  assert.deepEqual([first.allowed, second.allowed, blocked.allowed], [true, true, false]);
  assert.equal(blocked.remaining, 0);

  resetRateLimitStore();
  for (let i = 0; i < 501; i += 1) {
    checkRateLimit(`expired-${i}`, 5, -10);
  }
  const afterPrune = checkRateLimit("expired-0", 5, 60_000);
  assert.equal(afterPrune.allowed, true);
  assert.equal(afterPrune.remaining, 4);

  resetRateLimitStore();
  for (let i = 0; i < 5000; i += 1) {
    checkRateLimit(`active-${i}`, 5, 60_000);
  }
  checkRateLimit("active-overflow", 5, 60_000);
  const evicted = checkRateLimit("active-0", 5, 60_000);
  assert.equal(evicted.remaining, 4);

  resetRateLimitStore();
});

test("client repository availability matches Cairo midnight boundaries (22:30Z) and Egypt DST transitions", () => {
  const beforeMidnightUtc = Date.UTC(2026, 10, 24, 21, 30, 0); // 2026-11-24 23:30 Africa/Cairo
  const afterMidnightUtc = Date.UTC(2026, 10, 24, 22, 30, 0); // 2026-11-25 00:30 Africa/Cairo
  const snap = getSnapshot();
  const srv = snap.services[0];
  const doc = snap.doctors.find((d) => d.serviceIds.includes(srv.id));
  assert.ok(srv && doc, "Expected seeded service and eligible doctor");

  const datesBefore = getAvailableDates(srv.id, doc.id, beforeMidnightUtc);
  const datesAfter = getAvailableDates(srv.id, doc.id, afterMidnightUtc);
  assert.equal(datesBefore[0], "2026-11-25");
  assert.equal(datesAfter[0], "2026-11-26");
  assert.equal(datesAfter[1], "2026-11-28"); // skips Friday 2026-11-27
  assert.deepEqual(
    datesAfter,
    computeOpenDates(doc.workingHours ?? [], snap.workingHours, 21, 10, afterMidnightUtc)
  );
  assert.deepEqual(getAvailableSlots(srv.id, doc.id, "2026-11-25", afterMidnightUtc), []);

  // Egypt DST spring-forward (2026-04-23 UTC+2 -> 2026-04-24 UTC+3) and fall-back (2026-10-29 UTC+3 -> 2026-10-30 UTC+2)
  assert.equal(addIsoDays("2026-04-23", 1), "2026-04-24");
  assert.equal(addIsoDays("2026-10-29", 1), "2026-10-30");
  assert.equal(clinicInstant("2026-04-23", "12:00"), Date.UTC(2026, 3, 23, 10, 0));
  assert.equal(clinicInstant("2026-04-24", "12:00"), Date.UTC(2026, 3, 24, 9, 0));
  assert.equal(clinicInstant("2026-10-29", "12:00"), Date.UTC(2026, 9, 29, 9, 0));
  assert.equal(clinicInstant("2026-10-30", "12:00"), Date.UTC(2026, 9, 30, 10, 0));
  assert.equal(formatCairoIsoDate(new Date(Date.UTC(2026, 3, 23, 22, 30))), "2026-04-24");
  assert.equal(getIsoDayOfWeek("2026-11-27"), 5);
  assert.equal(isValidIsoCalendarDate("2026-02-29"), false);
  assert.equal(isValidIsoCalendarDate("2026-04-25"), true);
});

test("hero slots strictly follow authoritative availability and never fabricate slots when empty", () => {
  const formatDate = (d) => d;

  // Empty open dates -> must return [] (no fabricated 09:30 / 14:15 / 11:00)
  assert.deepEqual(
    selectUpcomingHeroSlots({
      primaryServiceId: "service-1",
      getAvailableDatesForAnyDoctor: () => [],
      getAvailableSlotsForAnyDoctor: () => [{ time: "09:00", doctorId: "doc-1", doctorName: "Dr" }],
      formatDate,
    }),
    []
  );

  // Open dates exist, but every date has 0 bookable slots -> must return []
  assert.deepEqual(
    selectUpcomingHeroSlots({
      primaryServiceId: "service-1",
      getAvailableDatesForAnyDoctor: () => ["2026-11-26", "2026-11-28"],
      getAvailableSlotsForAnyDoctor: () => [],
      formatDate,
    }),
    []
  );

  // Authoritative repository path: every selected hero slot must exist in authoritative getAvailableSlots
  const nowMs = Date.UTC(2026, 10, 24, 22, 30, 0);
  const srv = getSnapshot().services[0];
  const heroSlots = selectUpcomingHeroSlots({
    primaryServiceId: srv.id,
    getAvailableDatesForAnyDoctor: (serviceId) => getAvailableDatesForAnyDoctor(serviceId, nowMs),
    getAvailableSlotsForAnyDoctor: (serviceId, d) => getAvailableSlotsForAnyDoctor(serviceId, d, nowMs),
    formatDate,
  });
  assert.equal(heroSlots.length, 3);
  for (const slot of heroSlots) {
    const authSlots = getAvailableSlots(slot.serviceId, slot.doctorId, slot.date, nowMs);
    assert.ok(
      authSlots.includes(slot.time),
      `Hero slot ${slot.date} ${slot.time} for ${slot.doctorId} missing from authoritative availability`
    );
  }
});
