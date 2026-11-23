import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildBookingStepSearchParams,
  buildGoogleCalendarTemplateUrl,
  canContinueBookingStep,
  isValidContact,
  parseBookingStep,
  reconcileBookingQuerySelection,
  resolveAssignedDoctorId,
  resolveBookingStepGuard,
  resolveInitialDoctorId,
  resolveInitialServiceId,
} from "../../src/features/booking-flow/booking-helpers.ts";

describe("booking-flow pure step state-machine & helpers", () => {
  const services = [{ id: "srv-checkup" }, { id: "srv-implant" }];
  const doctors = [
    { id: "doc-layla", serviceIds: ["srv-checkup"] },
    { id: "doc-omar", serviceIds: ["srv-checkup", "srv-implant"] },
  ];

  it("parses valid step indices and falls back to 0 on invalid or out-of-range values", () => {
    assert.equal(parseBookingStep("0", 5), 0);
    assert.equal(parseBookingStep("4", 5), 4);
    assert.equal(parseBookingStep("-1", 5), 0);
    assert.equal(parseBookingStep("5", 5), 0);
    assert.equal(parseBookingStep("1.5", 5), 0);
    assert.equal(parseBookingStep("abc", 5), 0);
    assert.equal(parseBookingStep(null, 5), 0);
  });

  it("validates contact fields consistently", () => {
    assert.equal(
      isValidContact({
        patientName: "Mona Saleh",
        email: "mona@example.com",
        phone: "+20 100 555 0199",
      }),
      true
    );
    assert.equal(
      isValidContact({ patientName: "   ", email: "mona@example.com", phone: "01005550199" }),
      false
    );
    assert.equal(
      isValidContact({ patientName: "Mona", email: "invalid-email", phone: "01005550199" }),
      false
    );
    assert.equal(
      isValidContact({ patientName: "Mona", email: "mona@example.com", phone: "123" }),
      false
    );
  });

  it("resolves initial service, initial doctor, and assigned doctor across slot availability", () => {
    assert.equal(resolveInitialServiceId(services, "srv-implant"), "srv-implant");
    assert.equal(resolveInitialServiceId(services, "unknown"), "srv-checkup");
    assert.equal(resolveInitialServiceId([], "srv-checkup"), "");

    assert.equal(resolveInitialDoctorId(services, doctors, "srv-implant", "doc-omar"), "doc-omar");
    assert.equal(resolveInitialDoctorId(services, doctors, "srv-implant", "doc-layla"), "");

    const slots = [{ time: "10:00", doctorId: "doc-omar", doctorName: "Dr. Omar" }];
    // Keeps current doctor when eligible and slot is available
    assert.equal(
      resolveAssignedDoctorId({
        serviceId: "srv-checkup",
        doctorId: "doc-layla",
        doctors,
        selectedDate: "2026-11-24",
        time: "10:00",
        anyDoctorSlots: slots,
        getDoctorSlots: () => ["10:00"],
      }),
      "doc-layla"
    );
    // Falls back to slot match when current doctor lacks the selected time
    assert.equal(
      resolveAssignedDoctorId({
        serviceId: "srv-checkup",
        doctorId: "doc-layla",
        doctors,
        selectedDate: "2026-11-24",
        time: "10:00",
        anyDoctorSlots: slots,
        getDoctorSlots: () => [],
      }),
      "doc-omar"
    );
    // Falls back to first eligible doctor when time is not yet picked
    assert.equal(
      resolveAssignedDoctorId({
        serviceId: "srv-implant",
        doctorId: "",
        doctors,
        selectedDate: "",
        time: "",
        anyDoctorSlots: [],
        getDoctorSlots: () => [],
      }),
      "doc-omar"
    );
  });

  it("reconciles query param updates and clears incompatible doctor selections", () => {
    const unchanged = reconcileBookingQuerySelection({
      requested: { service: "srv-checkup", doctor: "doc-layla", date: "2026-11-24", time: "10:00" },
      previous: { service: "srv-checkup", doctor: "doc-layla", date: "2026-11-24", time: "10:00" },
      current: { serviceId: "srv-checkup", doctorId: "doc-layla", date: "2026-11-24", time: "10:00" },
      services,
      doctors,
    });
    assert.equal(unchanged.changed, false);

    const switchedService = reconcileBookingQuerySelection({
      requested: { service: "srv-implant", doctor: "doc-layla", date: "2026-11-25", time: "11:00" },
      previous: { service: "srv-checkup", doctor: "doc-layla", date: "2026-11-24", time: "10:00" },
      current: { serviceId: "srv-checkup", doctorId: "doc-layla", date: "2026-11-24", time: "10:00" },
      services,
      doctors,
    });
    assert.deepEqual(switchedService, {
      changed: true,
      serviceId: "srv-implant",
      doctorId: "",
      date: "2026-11-25",
      time: "11:00",
    });
  });

  it("enforces step guard transitions, continue gating, and URL search param generation", () => {
    const completeContact = {
      patientName: "Mona Saleh",
      email: "mona@example.com",
      phone: "01005550199",
    };
    const emptyContact = { patientName: "", email: "", phone: "" };

    assert.equal(
      resolveBookingStepGuard({
        step: 4,
        hasAppointment: false,
        hasService: true,
        date: "2026-11-24",
        time: "10:00",
        contact: completeContact,
      }),
      3
    );
    assert.equal(
      resolveBookingStepGuard({
        step: 4,
        hasAppointment: false,
        hasService: true,
        date: "2026-11-24",
        time: "10:00",
        contact: emptyContact,
      }),
      2
    );
    assert.equal(
      resolveBookingStepGuard({
        step: 1,
        hasAppointment: false,
        hasService: false,
        date: "",
        time: "",
        contact: emptyContact,
      }),
      0
    );
    assert.equal(
      resolveBookingStepGuard({
        step: 2,
        hasAppointment: false,
        hasService: true,
        date: "2026-11-24",
        time: "",
        contact: emptyContact,
      }),
      1
    );
    assert.equal(
      resolveBookingStepGuard({
        step: 3,
        hasAppointment: false,
        hasService: true,
        date: "2026-11-24",
        time: "10:00",
        contact: emptyContact,
      }),
      2
    );
    assert.equal(
      resolveBookingStepGuard({
        step: 3,
        hasAppointment: false,
        hasService: true,
        date: "2026-11-24",
        time: "10:00",
        contact: completeContact,
      }),
      null
    );

    assert.equal(
      canContinueBookingStep({
        step: 1,
        hasService: true,
        resolvedDoctorId: "doc-omar",
        selectedDate: "2026-11-24",
        time: "10:00",
        availableSlots: ["09:00", "10:00"],
      }),
      true
    );
    assert.equal(
      canContinueBookingStep({
        step: 1,
        hasService: true,
        resolvedDoctorId: "doc-omar",
        selectedDate: "2026-11-24",
        time: "14:00",
        availableSlots: ["09:00", "10:00"],
      }),
      false
    );

    const params = buildBookingStepSearchParams({
      step: 2,
      serviceId: "srv-implant",
      doctorId: "",
      date: "2026-11-24",
      time: "10:00",
    });
    assert.equal(params.toString(), "step=2&serviceId=srv-implant&date=2026-11-24&time=10%3A00");

    // 2026-11-24 10:00 Africa/Cairo (UTC+2) -> 08:00Z to 08:45Z
    const gcalUrl = buildGoogleCalendarTemplateUrl(
      { id: "apt-99", date: "2026-11-24", time: "10:00" },
      "Dental Implant",
      "Dr. Omar",
      45
    );
    assert.match(gcalUrl, /dates=20261124T080000Z\/20261124T084500Z/);
    assert.match(gcalUrl, /Dental%20Appointment%20-%20Dental%20Implant/);
  });
});
