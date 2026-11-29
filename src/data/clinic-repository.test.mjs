import test from "node:test";
import assert from "node:assert/strict";

let idCounter = 1;
const bookedSlots = new Set();

const originalFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const method = init.method || "GET";
  const body = init.body ? JSON.parse(init.body) : {};

  if (url === "/api/appointments" && method === "POST") {
    const slotKey = `${body.doctorId}:${body.date}:${body.time}`;
    if (bookedSlots.has(slotKey)) {
      return {
        ok: false,
        status: 409,
        json: async () => ({ error: "slot_unavailable" }),
      };
    }
    bookedSlots.add(slotKey);
    return {
      ok: true,
      status: 201,
      json: async () => ({
        appointment: {
          id: `app-${idCounter++}`,
          ...body,
          status: "confirmed",
          createdAt: new Date().toISOString(),
        },
      }),
    };
  }

  if (url.startsWith("/api/appointments/") && method === "PATCH") {
    const id = url.split("/").pop();
    const app = repository.getSnapshot().appointments.find((a) => a.id === id);
    if (body.action === "cancel") {
      if (app) {
        bookedSlots.delete(`${app.doctorId}:${app.date}:${app.time}`);
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          appointment: { ...(app || {}), status: "cancelled" },
        }),
      };
    }
    if (body.action === "reschedule") {
      if (app) {
        bookedSlots.delete(`${app.doctorId}:${app.date}:${app.time}`);
        bookedSlots.add(`${app.doctorId}:${body.date}:${body.time}`);
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          appointment: { ...(app || {}), date: body.date, time: body.time },
        }),
      };
    }
  }

  if (url.startsWith("/api/admin/services") && (method === "PATCH" || method === "PUT")) {
    return {
      ok: true,
      status: 200,
      json: async () => ({ service: body }),
    };
  }

  if (url.startsWith("/api/admin/doctors") && method === "PATCH") {
    return {
      ok: true,
      status: 200,
      json: async () => ({ doctor: body }),
    };
  }

  return {
    ok: true,
    status: 200,
    json: async () => ({}),
  };
};

test.beforeEach(() => {
  bookedSlots.clear();
});

test.after(() => {
  globalThis.fetch = originalFetch;
});

const repository = await import("./clinic-repository.ts");
const { services, doctors } = await import("./mock/catalog.ts");

test("clinic contracts are available independently of demo records and through the compatibility barrel", async () => {
  const contract = await import("./clinic-contracts.ts");
  const fixture = await import("./mock/catalog.ts");
  assert.equal(fixture.ROLES, contract.ROLES);
  assert.equal(fixture.fdiToothNumbers, contract.fdiToothNumbers);
  assert.equal(fixture.buildFdiTeeth, contract.buildFdiTeeth);
  assert.equal(contract.buildFdiTeeth({ 36: { status: "urgent" } }).find((row) => row.toothNumber === 36)?.status, "urgent");
  assert.equal("doctors" in contract, false);
  assert.equal("demoAccounts" in contract, false);
});

test("reset discards an in-flight private read even when it resolves successfully", async () => {
  repository.resetDemo();
  const prevFetch = globalThis.fetch;
  const prevWindow = globalThis.window;
  const pending = Promise.withResolvers();
  globalThis.window = globalThis;
  globalThis.fetch = () => pending.promise;
  try {
    const hydration = repository.hydrateAccounts();
    repository.resetDemo();
    pending.resolve(Response.json({ accounts: [{ id: "stale-admin" }] }));
    await hydration;
    assert.ok(!repository.getSnapshot().accounts.some((row) => row.id === "stale-admin"));
  } finally {
    globalThis.fetch = prevFetch;
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    repository.resetDemo();
  }
});

test("role change and sign-out clear private reads while keeping the public catalog", async () => {
  repository.resetDemo();
  const prevFetch = globalThis.fetch;
  const prevWindow = globalThis.window;
  let appointmentRequests = 0;
  globalThis.window = globalThis;
  globalThis.fetch = async (url) => {
    switch (url) {
      case "/api/clinic":
        return Response.json({ services: [{ ...services[0], id: "live-service" }] });
      case "/api/admin/accounts":
        return Response.json({ accounts: [{ id: "private-admin" }] });
      case "/api/appointments?scope=all":
        appointmentRequests += 1;
        return Response.json({ appointments: [{ id: "visible-booking-" + appointmentRequests }] });
      default:
        throw new Error("Unexpected call " + url);
    }
  };
  try {
    const email = "role-change@example.test";
    repository.setClinicReadScope(email, "admin");
    await repository.hydrateClinicData();
    await repository.hydrateAccounts();
    await repository.hydrateAppointments();
    assert.equal(repository.getSnapshot().accounts[0].id, "private-admin");
    assert.equal(repository.getSnapshot().appointments[0].id, "visible-booking-1");

    repository.setClinicReadScope(email, "patient");
    assert.ok(!repository.getSnapshot().accounts.some((row) => row.id === "private-admin"));
    assert.deepEqual(repository.getSnapshot().appointments, []);
    await repository.hydrateAppointments();
    assert.equal(repository.getSnapshot().appointments[0].id, "visible-booking-2");

    repository.setClinicReadScope(null, null);
    assert.deepEqual(repository.getSnapshot().appointments, []);
    assert.equal(repository.getSnapshot().services[0].id, "live-service");
  } finally {
    globalThis.fetch = prevFetch;
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    repository.resetDemo();
  }
});

test("availability is generated from today and excludes Friday", () => {
  const dates = repository.getAvailableDates(services[0].id, doctors[0].id);
  assert.ok(dates.length > 0);
  assert.ok(dates.every((date) => new Date(`${date}T00:00:00Z`).getUTCDay() !== 5));
  assert.ok(dates[0] > new Date().toISOString().slice(0, 10));
  assert.deepEqual(repository.getAvailableDates("missing", doctors[0].id), []);
  assert.deepEqual(repository.getAvailableDates(services[2].id, doctors[0].id), []);
  for (const service of services) assert.ok(doctors.some((doctor) => doctor.serviceIds.includes(service.id)), `${service.id} should have an eligible clinician`);
});

test("booking rejects an ineligible clinician for the selected service", async () => {
  repository.resetDemo();
  await assert.rejects(repository.bookAppointment({
    serviceId: services[2].id,
    doctorId: doctors[0].id,
    date: repository.getAvailableDates(services[0].id, doctors[0].id)[0],
    time: "09:00",
    patientName: "Demo Patient",
    email: "demo@example.test",
    phone: "5550100",
  }), { code: "service_clinician_mismatch" });
});

test("same-slot concurrent submissions are conflict guarded and duplicate pending submits are idempotent", async () => {
  repository.resetDemo();
  const service = services[0];
  const doctor = doctors[0];
  const date = repository.getAvailableDates(service.id, doctor.id)[0];
  const time = repository.getAvailableSlots(service.id, doctor.id, date)[0];
  const input = { serviceId: service.id, doctorId: doctor.id, date, time, patientName: "Demo Patient", email: "demo@example.test", phone: "5550100" };
  const first = repository.bookAppointment(input);
  const duplicate = repository.bookAppointment(input);
  assert.strictEqual(first, duplicate);
  const appointment = await first;
  assert.equal(repository.getSnapshot().appointments.length, 1);
  await assert.rejects(repository.bookAppointment({ ...input, email: "other@example.test" }), { code: "slot_unavailable" });
  assert.equal(repository.getSnapshot().appointments.length, 1);
  assert.equal(appointment.status, "confirmed");
});

test("competing distinct submissions for one slot allow only one booking", async () => {
  repository.resetDemo();
  const service = services[4];
  const doctor = doctors[0];
  const date = repository.getAvailableDates(service.id, doctor.id)[0];
  const time = repository.getAvailableSlots(service.id, doctor.id, date)[0];
  const base = { serviceId: service.id, doctorId: doctor.id, date, time, phone: "5550100" };
  const results = await Promise.allSettled([
    repository.bookAppointment({ ...base, patientName: "Patient One", email: "one@example.test" }),
    repository.bookAppointment({ ...base, patientName: "Patient Two", email: "two@example.test" }),
  ]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(results.filter((result) => result.status === "rejected").length, 1);
  assert.equal(repository.getSnapshot().appointments.length, 1);
});

test("reschedule rejects conflicts without exposing a transient removal", async () => {
  repository.resetDemo();
  const service = services[4];
  const doctor = doctors[0];
  const [date] = repository.getAvailableDates(service.id, doctor.id);
  const [firstTime, secondTime] = repository.getAvailableSlots(service.id, doctor.id, date);
  const shortService = services[0];
  const base = { doctorId: doctor.id, date, patientName: "Demo Patient", phone: "5550100" };
  const first = await repository.bookAppointment({ ...base, serviceId: shortService.id, time: secondTime, email: "demo@example.test" });
  await repository.bookAppointment({ ...base, serviceId: service.id, time: firstTime, patientName: "Another Patient", email: "other@example.test" });
  const before = repository.getSnapshot().appointments;
  await assert.rejects(repository.rescheduleAppointment(first.id, date, firstTime), { code: "time_unavailable" });
  assert.deepEqual(repository.getSnapshot().appointments, before);
});

test("service durations prevent cross-service overlap and conflicting catalog edits", async () => {
  repository.resetDemo();
  const doctor = doctors[0];
  const firstService = services[0];
  const secondService = services[4];
  const date = repository.getAvailableDates(firstService.id, doctor.id)[0];
  const firstTime = repository.getAvailableSlots(firstService.id, doctor.id, date)[0];
  const laterTime = repository.getAvailableSlots(firstService.id, doctor.id, date)[1];
  await repository.bookAppointment({ serviceId: firstService.id, doctorId: doctor.id, date, time: firstTime, patientName: "Patient One", email: "one@example.test", phone: "5550100" });
  await assert.rejects(repository.bookAppointment({ serviceId: secondService.id, doctorId: doctor.id, date, time: firstTime, patientName: "Patient Two", email: "two@example.test", phone: "5550101" }), { code: "slot_unavailable" });
  await repository.bookAppointment({ serviceId: secondService.id, doctorId: doctor.id, date, time: laterTime, patientName: "Patient Two", email: "two@example.test", phone: "5550101" });
  await assert.rejects(repository.updateService({ ...firstService, durationMinutes: 60 }), { code: "duration_overlap" });
  await assert.rejects(repository.updateService({ ...firstService, durationMinutes: 30.5 }), { code: "invalid_service" });
  await assert.rejects(repository.updateDoctor({ ...doctor, serviceIds: doctor.serviceIds.filter((id) => id !== firstService.id) }), { code: "doctor_service_blocked" });
});

test("cancelled appointments free their time and invalid contact data is rejected", async () => {
  repository.resetDemo();
  const service = services[0];
  const doctor = doctors[0];
  const date = repository.getAvailableDates(service.id, doctor.id)[0];
  const time = repository.getAvailableSlots(service.id, doctor.id, date)[0];
  const input = { serviceId: service.id, doctorId: doctor.id, date, time, patientName: "Patient", email: "bad-email", phone: "5550100" };
  await assert.rejects(repository.bookAppointment(input), { code: "invalid_contact" });
  const appointment = await repository.bookAppointment({ ...input, email: "patient@example.test" });
  await repository.cancelAppointment(appointment.id);
  assert.ok(repository.getAvailableSlots(service.id, doctor.id, date).includes(time));
});

test("successful rescheduling is atomic, and reset restores the shared catalog baseline", async () => {
  repository.resetDemo();
  const service = services[0];
  const doctor = doctors[0];
  const date = repository.getAvailableDates(service.id, doctor.id)[0];
  const [originalTime, nextTime] = repository.getAvailableSlots(service.id, doctor.id, date);
  const appointment = await repository.bookAppointment({ serviceId: service.id, doctorId: doctor.id, date, time: originalTime, patientName: "Demo Patient", email: "demo@example.test", phone: "5550100" });
  const moved = await repository.rescheduleAppointment(appointment.id, date, nextTime);
  assert.equal(moved.time, nextTime);
  assert.ok(repository.getAvailableSlots(service.id, doctor.id, date).includes(originalTime));
  await repository.updateService({ ...service, title: "Temporary demo title" });
  repository.resetDemo();
  assert.equal(repository.getSnapshot().services[0].title, service.title);
  assert.equal(repository.getSnapshot().appointments.length, 0);
});

test("per-doctor workingHours filter off-days and shift bounds while any-doctor slots aggregate eligible clinicians", () => {
  repository.resetDemo();
  // doctor-3 (Nour) is off on Tuesday (2) and works 09:00–14:30
  const doc3 = doctors[2];
  const doc3ServiceId = doc3.serviceIds[0];
  const doc3Dates = repository.getAvailableDates(doc3ServiceId, doc3.id);
  assert.ok(doc3Dates.length > 0);
  assert.ok(doc3Dates.every((d) => ![2, 5].includes(new Date(`${d}T00:00:00Z`).getUTCDay())));
  const doc3Slots = repository.getAvailableSlots(doc3ServiceId, doc3.id, doc3Dates[doc3Dates.length - 1]);
  assert.ok(doc3Slots.includes("09:00"));
  assert.ok(!doc3Slots.includes("14:30"));
  assert.ok(!doc3Slots.includes("16:00"));

  // doctor-4 (Adam) is off on Wednesday (3) and works 10:30–16:45
  const doc4 = doctors[3];
  const doc4ServiceId = doc4.serviceIds[0];
  const doc4Dates = repository.getAvailableDates(doc4ServiceId, doc4.id);
  assert.ok(doc4Dates.every((d) => ![3, 5].includes(new Date(`${d}T00:00:00Z`).getUTCDay())));
  const doc4Slots = repository.getAvailableSlots(doc4ServiceId, doc4.id, doc4Dates[doc4Dates.length - 1]);
  assert.ok(!doc4Slots.includes("09:00"));
  assert.ok(!doc4Slots.includes("09:45"));
  assert.ok(doc4Slots.includes("10:30"));
  assert.ok(doc4Slots.includes("16:00"));

  const anyDates = repository.getAvailableDatesForAnyDoctor(doc4ServiceId);
  assert.ok(anyDates.length > 0);
  const anySlots = repository.getAvailableSlotsForAnyDoctor(doc4ServiceId, anyDates[0]);
  assert.ok(anySlots.some((s) => s.doctorId));
});

test("hydratePatientData clears fake defaults for newly hydrated patients with empty DB records", async () => {
  repository.resetDemo();
  const prevFetch = globalThis.fetch;
  const hadWindow = "window" in globalThis;
  const prevWindow = globalThis.window;

  globalThis.window = globalThis;
  globalThis.fetch = async (url) => {
    const s = String(url);
    if (s.startsWith("/api/patient/intake")) {
      return { ok: true, status: 200, json: async () => ({ intakeForm: null }) };
    }
    if (s.startsWith("/api/patient/treatment-plan")) {
      return { ok: false, status: 404, json: async () => ({ error: "not_found" }) };
    }
    if (s.startsWith("/api/patient/care")) {
      return { ok: true, status: 200, json: async () => ({ careSummaries: [] }) };
    }
    if (s.startsWith("/api/patient/billing")) {
      return { ok: true, status: 200, json: async () => ({ invoices: [] }) };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };

  try {
    const freshEmail = "brandnew.patient@example.com";
    await repository.hydratePatientData(freshEmail);
    assert.equal(repository.findPatientTreatmentPlan(freshEmail), null);
    assert.deepEqual(repository.getPatientVisitSummaries(freshEmail), []);
    assert.deepEqual(repository.getPatientInvoices(freshEmail), []);
    assert.ok(repository.getPatientTreatmentPlan(freshEmail));
  } finally {
    globalThis.fetch = prevFetch;
    if (hadWindow) {
      globalThis.window = prevWindow;
    } else {
      delete globalThis.window;
    }
    repository.resetDemo();
  }
});

test("createAccount forwards optional password only when provided", async () => {
  repository.resetDemo();
  const prevFetch = globalThis.fetch;
  const capturedBodies = [];

  globalThis.fetch = async (url, init = {}) => {
    if (url === "/api/admin/accounts" && init.method === "POST") {
      const parsed = JSON.parse(init.body);
      capturedBodies.push(parsed);
      return {
        ok: true,
        status: 201,
        json: async () => ({
          account: {
            id: `acc-${capturedBodies.length}`,
            name: parsed.name,
            email: parsed.email,
            phone: parsed.phone || "",
            role: parsed.role,
            status: parsed.status || "active",
            createdAt: "2026-11-17",
          },
        }),
      };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };

  try {
    await repository.createAccount({
      name: "Nadia Desk",
      email: "nadia.desk@example.com",
      phone: "+20 10 0000 1111",
      role: "receptionist",
      status: "active",
      password: "CustomPassword123!",
    });
    await repository.createAccount({
      name: "Salma Desk",
      email: "salma.desk@example.com",
      phone: "+20 10 0000 2222",
      role: "receptionist",
      status: "active",
    });

    assert.equal(capturedBodies[0].password, "CustomPassword123!");
    assert.equal("password" in capturedBodies[1], false);
  } finally {
    globalThis.fetch = prevFetch;
    repository.resetDemo();
  }
});

test("hydratePatientData does not cache hydratedPatientEmails on partial fetch failure and retries", async () => {
  repository.resetDemo();
  const prevFetch = globalThis.fetch;
  const hadWindow = "window" in globalThis;
  const prevWindow = globalThis.window;

  let failBilling = true;
  let billingCalls = 0;

  globalThis.window = globalThis;
  globalThis.fetch = async (url) => {
    const s = String(url);
    if (s.startsWith("/api/patient/intake")) {
      return { ok: true, status: 200, json: async () => ({ intakeForm: null }) };
    }
    if (s.startsWith("/api/patient/treatment-plan")) {
      return { ok: false, status: 404, json: async () => ({ error: "not_found" }) };
    }
    if (s.startsWith("/api/patient/care")) {
      return { ok: true, status: 200, json: async () => ({ careSummaries: [] }) };
    }
    if (s.startsWith("/api/patient/billing")) {
      billingCalls += 1;
      if (failBilling) {
        return { ok: false, status: 500, json: async () => ({ error: "request_failed" }) };
      }
      return { ok: true, status: 200, json: async () => ({ invoices: [] }) };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };

  try {
    const email = "partial.fail@example.com";
    await repository.hydratePatientData(email);

    assert.equal(billingCalls, 1);
    assert.equal(repository.getSnapshot().hydratedPatientEmails[email], undefined);
    assert.equal(repository.getPatientInvoices(email).length > 0, true);

    failBilling = false;
    await repository.hydratePatientData(email);

    assert.equal(billingCalls, 2, "failed partial hydration must not be TTL-cached");
    assert.equal(repository.getSnapshot().hydratedPatientEmails[email], true);
    assert.deepEqual(repository.getPatientInvoices(email), []);
  } finally {
    globalThis.fetch = prevFetch;
    if (hadWindow) {
      globalThis.window = prevWindow;
    } else {
      delete globalThis.window;
    }
    repository.resetDemo();
  }
});
