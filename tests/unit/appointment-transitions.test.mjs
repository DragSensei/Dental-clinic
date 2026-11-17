import test from "node:test";
import assert from "node:assert/strict";
import {
  APPOINTMENT_STATUSES,
  ACTIVE_APPOINTMENT_STATUSES,
  TERMINAL_APPOINTMENT_STATUSES,
  PATIENT_LOCKED_STATUSES,
  getAllowedTransitions,
  resolveAppointmentTransition,
} from "../../src/lib/appointment-transitions.ts";
import { ClinicError } from "../../src/lib/clinic-errors.ts";

test("status group constants cover lifecycle states accurately", () => {
  assert.deepEqual(APPOINTMENT_STATUSES, [
    "confirmed",
    "checked_in",
    "in_progress",
    "completed",
    "no_show",
    "cancelled",
  ]);
  assert.deepEqual(ACTIVE_APPOINTMENT_STATUSES, ["confirmed", "checked_in", "in_progress"]);
  assert.deepEqual(TERMINAL_APPOINTMENT_STATUSES, ["completed", "no_show", "cancelled"]);
  assert.deepEqual(PATIENT_LOCKED_STATUSES, [
    "checked_in",
    "in_progress",
    "completed",
    "no_show",
    "cancelled",
  ]);
});

test("front-desk (receptionist & admin) transition matrix and timestamps", () => {
  const fixedNow = new Date("2026-11-17T12:00:00.000Z");

  for (const role of ["receptionist", "admin"]) {
    assert.deepEqual(getAllowedTransitions(role, "confirmed"), [
      "checked_in",
      "no_show",
      "cancelled",
    ]);
    assert.deepEqual(getAllowedTransitions(role, "checked_in"), ["confirmed"]);

    const checkedIn = resolveAppointmentTransition({
      role,
      currentStatus: "confirmed",
      nextStatus: "checked_in",
      now: fixedNow,
    });
    assert.deepEqual(checkedIn, { status: "checked_in", checkedInAt: fixedNow });

    const undone = resolveAppointmentTransition({
      role,
      currentStatus: "checked_in",
      nextStatus: "confirmed",
      now: fixedNow,
    });
    assert.deepEqual(undone, { status: "confirmed", checkedInAt: null });

    assert.deepEqual(
      resolveAppointmentTransition({ role, currentStatus: "confirmed", nextStatus: "no_show" }),
      { status: "no_show" }
    );
    assert.deepEqual(
      resolveAppointmentTransition({ role, currentStatus: "confirmed", nextStatus: "cancelled" }),
      { status: "cancelled" }
    );

    // Front desk cannot start or complete clinical visits
    assert.throws(
      () =>
        resolveAppointmentTransition({
          role,
          currentStatus: "checked_in",
          nextStatus: "in_progress",
        }),
      (err) => err instanceof ClinicError && err.code === "invalid_transition"
    );
    assert.throws(
      () =>
        resolveAppointmentTransition({
          role,
          currentStatus: "in_progress",
          nextStatus: "completed",
        }),
      (err) => err instanceof ClinicError && err.code === "invalid_transition"
    );
  }
});

test("doctor transition matrix, shortcuts, and timestamps", () => {
  const fixedNow = new Date("2026-11-17T13:00:00.000Z");

  assert.deepEqual(getAllowedTransitions("doctor", "confirmed"), ["in_progress", "no_show"]);
  assert.deepEqual(getAllowedTransitions("doctor", "checked_in"), ["in_progress"]);
  assert.deepEqual(getAllowedTransitions("doctor", "in_progress"), ["completed"]);

  const started = resolveAppointmentTransition({
    role: "doctor",
    currentStatus: "checked_in",
    nextStatus: "in_progress",
    now: fixedNow,
  });
  assert.deepEqual(started, { status: "in_progress", startedAt: fixedNow });

  const shortcutStarted = resolveAppointmentTransition({
    role: "doctor",
    currentStatus: "confirmed",
    nextStatus: "in_progress",
    now: fixedNow,
  });
  assert.deepEqual(shortcutStarted, { status: "in_progress", startedAt: fixedNow });

  const completed = resolveAppointmentTransition({
    role: "doctor",
    currentStatus: "in_progress",
    nextStatus: "completed",
    now: fixedNow,
  });
  assert.deepEqual(completed, { status: "completed", completedAt: fixedNow });

  // Doctor cannot check-in, undo check-in, or cancel
  for (const [currentStatus, nextStatus] of [
    ["confirmed", "checked_in"],
    ["confirmed", "cancelled"],
    ["checked_in", "confirmed"],
    ["checked_in", "completed"],
  ]) {
    assert.throws(
      () =>
        resolveAppointmentTransition({
          role: "doctor",
          currentStatus,
          nextStatus,
        }),
      (err) => err instanceof ClinicError && err.code === "invalid_transition"
    );
  }
});

test("terminal states have zero outgoing transitions for any role", () => {
  for (const role of ["admin", "receptionist", "doctor", "patient"]) {
    for (const terminal of TERMINAL_APPOINTMENT_STATUSES) {
      assert.deepEqual(getAllowedTransitions(role, terminal), []);
      for (const target of APPOINTMENT_STATUSES) {
        assert.throws(
          () =>
            resolveAppointmentTransition({
              role,
              currentStatus: terminal,
              nextStatus: target,
            }),
          (err) => err instanceof ClinicError && err.code === "invalid_transition"
        );
      }
    }
  }
});
