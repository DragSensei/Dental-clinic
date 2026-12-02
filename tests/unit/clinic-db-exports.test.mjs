import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as clinicDb from "../../src/lib/clinic-db.ts";

const EXPECTED_RUNTIME_EXPORTS = [
  "ClinicError",
  "ClinicForbiddenError",
  "minutes",
  "checkDatabaseHealth",
  "getClinicWorkingHours",
  "updateClinicWorkingHours",
  "getClinicSettings",
  "updateClinicSettings",
  "getServices",
  "createService",
  "updateService",
  "getDoctors",
  "updateDoctor",
  "getAccounts",
  "updateAccount",
  "getAvailableDates",
  "getAvailableSlots",
  "bookAppointment",
  "canCancelAppointment",
  "cancelAppointment",
  "rescheduleAppointment",
  "confirmAppointmentAttendance",
  "recordExpiredAttendance",
  "getAppointments",
  "transitionAppointmentStatus",
  "getPatientIntakeForm",
  "getPatientIntakeAccess",
  "markPatientIntakePendingOnFileUpload",
  "upsertPatientIntakeForm",
  "getTreatmentPlan",
  "approveTreatmentPlan",
  "getVisitCareSummaries",
  "getPatientInvoices",
  "payPatientInvoice",
  "getDoctorOverviewData",
  "getDoctorPatientChart",
  "upsertDoctorToothRecords",
  "upsertDoctorTreatmentPlan",
  "createDoctorVisitCare",
  "getReceptionistAppointments",
  "getReceptionistAppointmentById",
  "getReceptionistPatientIntake",
  "upsertReceptionistPatientIntake",
  "getReceptionistPatients",
  "getReceptionistBillingData",
  "getReceptionistInvoiceById",
  "createReceptionistInvoice",
  "updateReceptionistInvoice",
  "listPatientFiles",
  "getPatientFileById",
  "createPatientFileRecord",
  "deletePatientFileRecord",
];

describe("clinic-db barrel exports & pure helpers", () => {
  it("re-exports all expected domain functions, classes, and helpers without drift", () => {
    const actualKeys = Object.keys(clinicDb)
      .filter((key) => key !== "default" && key !== "module.exports")
      .sort();
    const expectedKeys = [...EXPECTED_RUNTIME_EXPORTS].sort();
    assert.deepEqual(actualKeys, expectedKeys);

    for (const key of EXPECTED_RUNTIME_EXPORTS) {
      assert.equal(typeof clinicDb[key], "function", `Expected export "${key}" to be callable/constructible`);
    }
  });

  it("computes wall-clock minutes since midnight accurately", () => {
    assert.equal(clinicDb.minutes("00:00"), 0);
    assert.equal(clinicDb.minutes("09:45"), 585);
    assert.equal(clinicDb.minutes("16:30"), 990);
  });

  it("evaluates canCancelAppointment 24h cancellation window and malformed fallbacks", () => {
    const future72h = new Date(Date.now() + 72 * 3_600_000);
    const futureIso = future72h.toISOString().slice(0, 10);
    const allowedRes = clinicDb.canCancelAppointment(futureIso, "12:00");
    assert.equal(allowedRes.allowed, true);
    assert.ok(allowedRes.hoursRemaining >= 24);

    const pastIso = new Date(Date.now() - 48 * 3_600_000).toISOString().slice(0, 10);
    const pastRes = clinicDb.canCancelAppointment(pastIso, "12:00");
    assert.deepEqual(pastRes, { allowed: false, hoursRemaining: 0 });

    assert.deepEqual(clinicDb.canCancelAppointment("invalid", "bad"), {
      allowed: false,
      hoursRemaining: 0,
    });
  });

  it("preserves ClinicError and ClinicForbiddenError class contracts", () => {
    const err = new clinicDb.ClinicError("already_paid");
    assert.ok(err instanceof Error);
    assert.ok(err instanceof clinicDb.ClinicError);
    assert.equal(err.name, "ClinicError");
    assert.equal(err.code, "already_paid");
    assert.equal(err.message, "already_paid");

    const forbiddenDefault = new clinicDb.ClinicForbiddenError();
    assert.ok(forbiddenDefault instanceof Error);
    assert.ok(forbiddenDefault instanceof clinicDb.ClinicForbiddenError);
    assert.equal(forbiddenDefault.name, "ClinicForbiddenError");
    assert.equal(forbiddenDefault.message, "forbidden");

    const forbiddenCustom = new clinicDb.ClinicForbiddenError("doctor_mismatch");
    assert.equal(forbiddenCustom.message, "doctor_mismatch");
  });
});
