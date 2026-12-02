import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computePatientBillingKpis,
  DEFAULT_PATIENT_EMAIL,
  evaluateCancellationPolicy,
  findDefaultPayableInvoice,
  formatInvoiceShortId,
  formatVisitSummaryShortId,
  getDoctorInitials,
  getPatientUserAppointments,
  getPatientVisitSummaries,
  getUpcomingPatientAppointments,
  isHhmmTimeString,
  isIsoDateString,
  resolvePatientBookingDoctorId,
  resolvePatientEmail,
} from "../../src/features/patient/patient-helpers.ts";

describe("patient-appointments & patient-care-billing pure helpers", () => {
  it("resolves patient email with default fallback and computes doctor initials", () => {
    assert.deepEqual(resolvePatientEmail(undefined), {
      email: DEFAULT_PATIENT_EMAIL,
      normalizedEmail: DEFAULT_PATIENT_EMAIL,
    });
    assert.deepEqual(resolvePatientEmail("  Mariam.A@Example.com "), {
      email: "  Mariam.A@Example.com ",
      normalizedEmail: "mariam.a@example.com",
    });

    assert.equal(getDoctorInitials("Dr. Omar Farouk"), "OF");
    assert.equal(getDoctorInitials("د. ليلى حسن"), "لح");
    assert.equal(getDoctorInitials("Dr. Layla"), "LA");
    assert.equal(getDoctorInitials("   "), "DR");
  });

  it("filters active/non-cancelled patient appointments sorted descending and evaluates cancellation policy", () => {
    const appointments = [
      {
        id: "apt-old",
        patientName: "Mariam",
        email: "mariam.a@example.com",
        phone: "010",
        serviceId: "s1",
        doctorId: "d1",
        date: "2026-11-20",
        time: "09:00",
        status: "completed",
        createdAt: "2026-11-01T10:00:00Z",
      },
      {
        id: "apt-cancelled",
        patientName: "Mariam",
        email: "mariam.a@example.com",
        phone: "010",
        serviceId: "s1",
        doctorId: "d1",
        date: "2026-11-25",
        time: "14:00",
        status: "cancelled",
        createdAt: "2026-11-01T10:00:00Z",
      },
      {
        id: "apt-active",
        patientName: "Mariam",
        email: "MARIAM.A@example.com",
        phone: "010",
        serviceId: "s1",
        doctorId: "d1",
        date: "2026-11-26",
        time: "11:30",
        status: "confirmed",
        createdAt: "2026-11-01T10:00:00Z",
      },
      {
        id: "apt-other",
        patientName: "Other",
        email: "other@example.com",
        phone: "011",
        serviceId: "s1",
        doctorId: "d1",
        date: "2026-11-28",
        time: "10:00",
        status: "confirmed",
        createdAt: "2026-11-01T10:00:00Z",
      },
    ];

    const userApts = getPatientUserAppointments(appointments, "mariam.a@example.com");
    assert.deepEqual(
      userApts.map((a) => a.id),
      ["apt-active", "apt-old"]
    );

    const upcoming = getUpcomingPatientAppointments(
      userApts,
      Date.parse("2026-11-24T12:00:00Z")
    );
    assert.deepEqual(
      upcoming.map((a) => a.id),
      ["apt-active"]
    );

    assert.deepEqual(
      evaluateCancellationPolicy(null, false, () => ({ allowed: false, hoursRemaining: 1 })),
      { allowed: true, hoursRemaining: 99 }
    );
    assert.deepEqual(
      evaluateCancellationPolicy(userApts[0], true, () => ({ allowed: true, hoursRemaining: 48 })),
      { allowed: false, hoursRemaining: 6.5 }
    );
    assert.deepEqual(
      evaluateCancellationPolicy(userApts[0], false, () => ({ allowed: true, hoursRemaining: 30 })),
      { allowed: true, hoursRemaining: 30 }
    );
  });

  it("resolves booking doctor across specific-doctor and any-available slot modes", () => {
    const doctors = [{ id: "doc-1" }, { id: "doc-2" }];
    const slots = [{ time: "13:00", doctorId: "doc-2" }];

    assert.equal(
      resolvePatientBookingDoctorId({
        anyAvailableDoctor: false,
        selectedDoctorId: "doc-1",
        availableSlotsForDate: slots,
        selectedTime: "13:00",
        doctors,
      }),
      "doc-1"
    );
    assert.equal(
      resolvePatientBookingDoctorId({
        anyAvailableDoctor: true,
        selectedDoctorId: "doc-1",
        availableSlotsForDate: slots,
        selectedTime: "13:00",
        doctors,
      }),
      "doc-2"
    );
    assert.equal(
      resolvePatientBookingDoctorId({
        anyAvailableDoctor: true,
        selectedDoctorId: "",
        availableSlotsForDate: slots,
        selectedTime: "",
        doctors,
      }),
      "doc-1"
    );
  });

  it("sorts patient visit summaries, validates date/time strings, and computes billing KPIs", () => {
    const summaries = [
      {
        id: "visit-001122",
        patientEmail: "mariam.a@example.com",
        doctorId: "d1",
        serviceId: "s1",
        visitDate: "2026-10-10",
        whatWasDone: "Cleaning",
        postOpInstructions: [],
        prescriptions: [],
      },
      {
        id: "visit-aabbcc",
        patientEmail: "MARIAM.A@example.com",
        doctorId: "d1",
        serviceId: "s1",
        visitDate: "2026-11-05",
        whatWasDone: "Exam",
        postOpInstructions: [],
        prescriptions: [],
      },
      {
        id: "visit-other",
        patientEmail: "someone@example.com",
        doctorId: "d1",
        serviceId: "s1",
        visitDate: "2026-12-01",
        whatWasDone: "Checkup",
        postOpInstructions: [],
        prescriptions: [],
      },
    ];

    const filtered = getPatientVisitSummaries(summaries, "mariam.a@example.com");
    assert.deepEqual(
      filtered.map((v) => v.id),
      ["visit-aabbcc", "visit-001122"]
    );

    assert.equal(isIsoDateString("2026-11-05"), true);
    assert.equal(isIsoDateString("Nov 5, 2026"), false);
    assert.equal(isHhmmTimeString("09:30"), true);
    assert.equal(isHhmmTimeString("9:30 AM"), false);
    assert.equal(formatVisitSummaryShortId("visit-aabbcc"), "AABBCC");
    assert.equal(formatInvoiceShortId("inv-2026-9a"), "2026-9A");

    const invoices = [
      {
        id: "inv-1",
        patientEmail: "mariam.a@example.com",
        doctorId: "d1",
        issuedDate: "2026-10-01",
        status: "paid",
        items: [],
        totalFeeEgp: 1000,
        paidAmountEgp: 1000,
        balanceEgp: 0,
      },
      {
        id: "inv-2",
        patientEmail: "mariam.a@example.com",
        doctorId: "d1",
        issuedDate: "2026-11-01",
        status: "balance_due",
        items: [],
        totalFeeEgp: 2500,
        paidAmountEgp: 1000,
        balanceEgp: 1500,
        nextInstallmentDate: "2026-12-01",
      },
    ];

    assert.equal(findDefaultPayableInvoice(invoices)?.id, "inv-2");
    assert.equal(findDefaultPayableInvoice([invoices[0]])?.id, "inv-1");
    assert.deepEqual(computePatientBillingKpis(invoices), {
      totalBilled: 3500,
      paidToDate: 2000,
      remainingBalance: 1500,
      nextInstallment: "2026-12-01",
    });
  });
});
