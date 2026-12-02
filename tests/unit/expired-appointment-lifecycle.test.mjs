import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { clinicInstant, isAppointmentExpired } from "../../src/lib/clinic-time.ts";
import {
  getAllowedTransitions,
  getEffectiveAppointmentStatus,
  resolveAppointmentTransition,
} from "../../src/lib/appointment-transitions.ts";
import { ClinicError, ClinicForbiddenError } from "../../src/lib/clinic-errors.ts";
import { recordExpiredAttendance } from "../../src/server/clinic-db/appointments.ts";
import {
  findLatestMissedPatientAppointment,
  findNextActivePatientAppointment,
} from "../../src/lib/clinic-view-filters.ts";
import {
  getMissedPatientAppointments,
  getUpcomingPatientAppointments,
} from "../../src/features/patient/patient-helpers.ts";

const ROOT = process.cwd();

test("isAppointmentExpired and getEffectiveAppointmentStatus respect Cairo slot end time and status", () => {
  const appt = {
    id: "demo-mariam-upcoming",
    serviceId: "service-1",
    doctorId: "doctor-1",
    date: "2026-11-17",
    time: "10:30",
    durationMinutes: 30,
    patientName: "Mariam Ahmed",
    email: "mariam.a@example.com",
    phone: "+20 10 1234 5678",
    status: "confirmed",
  };

  const beforeStart = clinicInstant("2026-11-17", "10:00");
  const duringVisit = clinicInstant("2026-11-17", "10:45");
  const atSlotEnd = clinicInstant("2026-11-17", "11:00");
  const weeksLater = clinicInstant("2026-12-02", "16:45");

  assert.equal(isAppointmentExpired(appt, beforeStart), false);
  assert.equal(getEffectiveAppointmentStatus(appt, beforeStart), "confirmed");

  assert.equal(isAppointmentExpired(appt, duringVisit), false);
  assert.equal(getEffectiveAppointmentStatus(appt, duringVisit), "confirmed");

  assert.equal(isAppointmentExpired(appt, atSlotEnd), true);
  assert.equal(getEffectiveAppointmentStatus(appt, atSlotEnd), "expired");

  assert.equal(isAppointmentExpired(appt, weeksLater), true);
  assert.equal(getEffectiveAppointmentStatus(appt, weeksLater), "expired");

  for (const status of ["checked_in", "in_progress", "completed", "no_show", "cancelled"]) {
    assert.equal(
      isAppointmentExpired({ ...appt, status }, weeksLater),
      false,
      `${status} must never be marked expired`
    );
    assert.equal(getEffectiveAppointmentStatus({ ...appt, status }, weeksLater), status);
  }
});

test("front-desk retroactive completion is allowed only when confirmed appointment is expired", async () => {
  const fixedNow = new Date("2026-12-02T14:00:00.000Z");

  for (const role of ["admin", "receptionist"]) {
    assert.equal(getAllowedTransitions(role, "confirmed").includes("completed"), false);
    assert.throws(
      () =>
        resolveAppointmentTransition({
          role,
          currentStatus: "confirmed",
          nextStatus: "completed",
          now: fixedNow,
          isExpired: false,
        }),
      (err) => err instanceof ClinicError && err.code === "invalid_transition"
    );

    assert.equal(
      getAllowedTransitions(role, "confirmed", { isExpired: true }).includes("completed"),
      true
    );
    assert.deepEqual(
      resolveAppointmentTransition({
        role,
        currentStatus: "confirmed",
        nextStatus: "completed",
        now: fixedNow,
        isExpired: true,
      }),
      { status: "completed", completedAt: fixedNow }
    );
  }

  await assert.rejects(
    () =>
      recordExpiredAttendance("demo-mariam-upcoming", {
        email: "doc@bluehaven.example",
        isStaff: true,
        role: "doctor",
      }),
    (err) => err instanceof ClinicForbiddenError
  );
  await assert.rejects(
    () =>
      recordExpiredAttendance("demo-mariam-upcoming", {
        email: "mariam.a@example.com",
        isStaff: false,
        role: "patient",
      }),
    (err) => err instanceof ClinicForbiddenError
  );
});

test("patient dashboard selectors separate expired/missed visits from upcoming visits", () => {
  const nowMs = clinicInstant("2026-12-02", "16:45");
  const pastConfirmed = {
    id: "demo-mariam-upcoming",
    serviceId: "service-1",
    doctorId: "doctor-1",
    date: "2026-11-17",
    time: "10:30",
    durationMinutes: 30,
    patientName: "Mariam Ahmed",
    email: "mariam.a@example.com",
    phone: "+20 10 1234 5678",
    status: "confirmed",
  };
  const pastNoShow = {
    ...pastConfirmed,
    id: "appt-no-show",
    date: "2026-11-10",
    status: "no_show",
  };
  const futureConfirmed = {
    ...pastConfirmed,
    id: "appt-future",
    date: "2026-12-10",
    time: "11:15",
  };

  // With only past-due/no-show appointments, there is no "next active" or "upcoming" visit
  const onlyPast = [pastConfirmed, pastNoShow];
  assert.equal(
    findNextActivePatientAppointment(onlyPast, "mariam.a@example.com", nowMs),
    null
  );
  assert.deepEqual(getUpcomingPatientAppointments(onlyPast, nowMs), []);
  assert.equal(
    findLatestMissedPatientAppointment(onlyPast, "mariam.a@example.com", nowMs)?.id,
    "demo-mariam-upcoming"
  );
  assert.deepEqual(
    getMissedPatientAppointments(onlyPast, nowMs).map((a) => a.id),
    ["demo-mariam-upcoming", "appt-no-show"]
  );

  // Once rescheduled or with a future booking, upcoming returns the future visit only
  const mixed = [pastConfirmed, futureConfirmed];
  assert.equal(
    findNextActivePatientAppointment(mixed, "mariam.a@example.com", nowMs)?.id,
    "appt-future"
  );
  assert.deepEqual(
    getUpcomingPatientAppointments(mixed, nowMs).map((a) => a.id),
    ["appt-future"]
  );
});

test("staff and patient UI enforce temporal guards before rendering pre-visit confirm attendance", () => {
  const adminAppointments = fs.readFileSync(
    path.join(ROOT, "src/features/admin/admin-appointments.tsx"),
    "utf8"
  );
  const receptionistShared = fs.readFileSync(
    path.join(ROOT, "src/features/receptionist/receptionist-shared.tsx"),
    "utf8"
  );
  const patientOverview = fs.readFileSync(
    path.join(ROOT, "src/features/patient/patient-overview.tsx"),
    "utf8"
  );
  const patientActionBar = fs.readFileSync(
    path.join(ROOT, "src/features/patient/patient-visit-action-bar.tsx"),
    "utf8"
  );

  // Staff Confirm Attendance must check hoursUntil(...) > 0 and expose expired recovery
  assert.match(adminAppointments, /hoursUntil\(item\.date,\s*item\.time,\s*nowMs\)\s*>\s*0/);
  assert.match(adminAppointments, /recordExpiredAttendance/);
  assert.match(adminAppointments, /markAppointmentNoShow/);

  assert.match(
    receptionistShared,
    /hoursUntil\(appointment\.date,\s*appointment\.time,\s*nowMs\)\s*>\s*0/
  );
  assert.match(receptionistShared, /isAppointmentExpired/);

  // Patient dashboard surfaces missed visits + Request Reschedule CTA
  assert.match(patientOverview, /findLatestMissedPatientAppointment/);
  assert.match(patientOverview, /requestRescheduleCta/);
  assert.match(patientActionBar, /getEffectiveAppointmentStatus/);
  assert.match(patientActionBar, /requestRescheduleCta/);
});
