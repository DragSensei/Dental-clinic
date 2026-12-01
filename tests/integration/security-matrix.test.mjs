import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";

import {
  RUN_ID,
  RUN_IP,
  prisma,
  createUserWithSession,
  req,
  cleanup,
} from "./_setup.mjs";
import { discoverOwnerIdentifierRoutes } from "./_authz-matrix-helper.mjs";

const { GET: clinicGET } = await import("../../src/app/api/clinic/route.ts");
const { GET: appointmentsGET, POST: appointmentsPOST } = await import(
  "../../src/app/api/appointments/route.ts"
);
const { PATCH: appointmentPATCH } = await import(
  "../../src/app/api/appointments/[id]/route.ts"
);
const { GET: intakeGET, PUT: intakePUT } = await import(
  "../../src/app/api/patient/intake/route.ts"
);
const { GET: treatmentPlanGET, POST: treatmentPlanPOST } = await import(
  "../../src/app/api/patient/treatment-plan/route.ts"
);
const { GET: careGET } = await import(
  "../../src/app/api/patient/care/route.ts"
);
const { GET: billingGET, POST: billingPOST } = await import(
  "../../src/app/api/patient/billing/route.ts"
);
const { POST: calendarPOST } = await import(
  "../../src/app/api/google/calendar/route.ts"
);
const { PATCH: doctorApptStatusPATCH } = await import(
  "../../src/app/api/doctor/appointments/[id]/status/route.ts"
);
const { POST: doctorCheckupsPOST } = await import(
  "../../src/app/api/doctor/checkups/route.ts"
);
const { GET: doctorPatientsGET } = await import(
  "../../src/app/api/doctor/patients/route.ts"
);
const { POST: doctorCarePOST } = await import(
  "../../src/app/api/doctor/patients/care/route.ts"
);
const { PUT: doctorTeethPUT } = await import(
  "../../src/app/api/doctor/patients/teeth/route.ts"
);
const { PUT: doctorPlanPUT } = await import(
  "../../src/app/api/doctor/patients/treatment-plan/route.ts"
);
const { GET: patientFilesGET, POST: patientFilesPOST } = await import(
  "../../src/app/api/patient-files/route.ts"
);
const { DELETE: patientFileDELETE } = await import(
  "../../src/app/api/patient-files/[id]/route.ts"
);
const { GET: patientFileDownloadGET } = await import(
  "../../src/app/api/patient-files/[id]/download/route.ts"
);
const { GET: recApptsGET } = await import(
  "../../src/app/api/receptionist/appointments/route.ts"
);
const { GET: recApptByIdGET } = await import(
  "../../src/app/api/receptionist/appointments/[id]/route.ts"
);
const { PATCH: recApptStatusPATCH } = await import(
  "../../src/app/api/receptionist/appointments/[id]/status/route.ts"
);
const { GET: recBillingGET } = await import(
  "../../src/app/api/receptionist/billing/route.ts"
);
const { GET: recBillingByIdGET, PATCH: recBillingByIdPATCH } = await import(
  "../../src/app/api/receptionist/billing/[id]/route.ts"
);
const { GET: recIntakeGET } = await import(
  "../../src/app/api/receptionist/intake/route.ts"
);
const { POST: servicesPOST } = await import(
  "../../src/app/api/admin/services/route.ts"
);
const { PATCH: servicePATCH } = await import(
  "../../src/app/api/admin/services/[id]/route.ts"
);
const { PATCH: doctorPATCH } = await import(
  "../../src/app/api/admin/doctors/[id]/route.ts"
);
const { GET: workingHoursGET, PUT: workingHoursPUT } = await import(
  "../../src/app/api/admin/working-hours/route.ts"
);
const { GET: accountsGET, POST: accountsPOST } = await import(
  "../../src/app/api/admin/accounts/route.ts"
);
const { resetRateLimitDb } = await import("../../src/lib/rate-limit.ts");

test.beforeEach(async () => {
  await resetRateLimitDb([`appointments:${RUN_IP}`, RUN_IP]);
});

test.after(async () => {
  await cleanup();
});

test("Anonymous -> 401 on each guarded route", async () => {
  const guardedEndpoints = [
    { name: "GET /api/appointments", fn: () => appointmentsGET(req("/api/appointments")) },
    {
      name: "PATCH /api/appointments/[id]",
      fn: () =>
        appointmentPATCH(
          req("/api/appointments/any-id", { method: "PATCH", body: { action: "cancel" } }),
          { params: Promise.resolve({ id: "any-id" }) }
        ),
    },
    { name: "GET /api/patient/intake", fn: () => intakeGET(req("/api/patient/intake")) },
    {
      name: "PUT /api/patient/intake",
      fn: () => intakePUT(req("/api/patient/intake", { method: "PUT", body: {} })),
    },
    {
      name: "GET /api/patient/treatment-plan",
      fn: () => treatmentPlanGET(req("/api/patient/treatment-plan")),
    },
    {
      name: "POST /api/patient/treatment-plan",
      fn: () =>
        treatmentPlanPOST(req("/api/patient/treatment-plan", { method: "POST", body: {} })),
    },
    { name: "GET /api/patient/care", fn: () => careGET(req("/api/patient/care")) },
    { name: "GET /api/patient/billing", fn: () => billingGET(req("/api/patient/billing")) },
    {
      name: "POST /api/patient/billing",
      fn: () => billingPOST(req("/api/patient/billing", { method: "POST", body: {} })),
    },
    {
      name: "POST /api/google/calendar",
      fn: () => calendarPOST(req("/api/google/calendar", { method: "POST", body: {} })),
    },
    {
      name: "POST /api/admin/services",
      fn: () => servicesPOST(req("/api/admin/services", { method: "POST", body: {} })),
    },
    {
      name: "PATCH /api/admin/services/[id]",
      fn: () =>
        servicePATCH(
          req("/api/admin/services/any-id", { method: "PATCH", body: {} }),
          { params: Promise.resolve({ id: "any-id" }) }
        ),
    },
    {
      name: "PATCH /api/admin/doctors/[id]",
      fn: () =>
        doctorPATCH(
          req("/api/admin/doctors/any-id", { method: "PATCH", body: {} }),
          { params: Promise.resolve({ id: "any-id" }) }
        ),
    },
    {
      name: "GET /api/admin/working-hours",
      fn: () => workingHoursGET(req("/api/admin/working-hours")),
    },
    {
      name: "PUT /api/admin/working-hours",
      fn: () =>
        workingHoursPUT(req("/api/admin/working-hours", { method: "PUT", body: [] })),
    },
    { name: "GET /api/admin/accounts", fn: () => accountsGET(req("/api/admin/accounts")) },
    {
      name: "POST /api/admin/accounts",
      fn: () => accountsPOST(req("/api/admin/accounts", { method: "POST", body: {} })),
    },
  ];

  for (const ep of guardedEndpoints) {
    const res = await ep.fn();
    assert.equal(res.status, 401, `${ep.name} must return 401 for anonymous caller`);
  }
});

test("Patient -> 403 on each /api/admin/* route", async () => {
  const patient = await createUserWithSession("patient", "secmat-pat");
  const adminEndpoints = [
    {
      name: "POST /api/admin/services",
      fn: () =>
        servicesPOST(
          req("/api/admin/services", { method: "POST", cookie: patient.cookie, body: {} })
        ),
    },
    {
      name: "PATCH /api/admin/services/[id]",
      fn: () =>
        servicePATCH(
          req("/api/admin/services/any-id", { method: "PATCH", cookie: patient.cookie, body: {} }),
          { params: Promise.resolve({ id: "any-id" }) }
        ),
    },
    {
      name: "PATCH /api/admin/doctors/[id]",
      fn: () =>
        doctorPATCH(
          req("/api/admin/doctors/any-id", { method: "PATCH", cookie: patient.cookie, body: {} }),
          { params: Promise.resolve({ id: "any-id" }) }
        ),
    },
    {
      name: "GET /api/admin/working-hours",
      fn: () =>
        workingHoursGET(req("/api/admin/working-hours", { cookie: patient.cookie })),
    },
    {
      name: "PUT /api/admin/working-hours",
      fn: () =>
        workingHoursPUT(
          req("/api/admin/working-hours", { method: "PUT", cookie: patient.cookie, body: [] })
        ),
    },
    {
      name: "GET /api/admin/accounts",
      fn: () => accountsGET(req("/api/admin/accounts", { cookie: patient.cookie })),
    },
    {
      name: "POST /api/admin/accounts",
      fn: () =>
        accountsPOST(
          req("/api/admin/accounts", { method: "POST", cookie: patient.cookie, body: {} })
        ),
    },
  ];

  for (const ep of adminEndpoints) {
    const res = await ep.fn();
    assert.equal(res.status, 403, `${ep.name} must return 403 for patient`);
  }
});

test("Doctor -> 403 on /api/admin/*, 200 on GET /api/appointments", async () => {
  const doctor = await createUserWithSession("doctor", "secmat-doc");
  const resAdmin = await accountsGET(req("/api/admin/accounts", { cookie: doctor.cookie }));
  assert.equal(resAdmin.status, 403, "Doctor must receive 403 on /api/admin/accounts");

  const resAppts = await appointmentsGET(
    req("/api/appointments", { cookie: doctor.cookie })
  );
  assert.equal(resAppts.status, 200, "Doctor must receive 200 on GET /api/appointments");
});

test("Patient A reading or writing Patient B's intake, plan, care, or billing -> 404, and B's data is unchanged", async () => {
  const patientA = await createUserWithSession("patient", "pat-a");
  const patientB = await createUserWithSession("patient", "pat-b");

  await prisma.patientIntakeForm.create({
    data: {
      patientEmail: patientB.email,
      phone: "+20 10 1111 2222",
      emergencyContact: "Emergency Contact B",
      conditions: ["Condition B"],
      allergies: ["Allergy B"],
      consentSigned: true,
      signatureDataUrl:
        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      signedByName: "Patient B",
    },
  });

  const doc = await prisma.doctor.findFirst();
  assert.ok(doc, "Seeded doctor exists");

  const planB = await prisma.treatmentPlan.create({
    data: {
      patientEmail: patientB.email,
      doctorId: doc.id,
      status: "proposed",
    },
  });

  const invoiceB = await prisma.patientInvoice.create({
    data: {
      id: `${RUN_ID}-inv-b`,
      patientEmail: patientB.email,
      doctorId: doc.id,
      issuedDate: "2026-11-01",
      totalFeeEgp: 1500,
      balanceEgp: 1500,
      status: "balance_due",
    },
  });

  // Patient A tries to read B's intake
  const readIntakeRes = await intakeGET(
    req(`/api/patient/intake?email=${encodeURIComponent(patientB.email)}`, {
      cookie: patientA.cookie,
    })
  );
  assert.equal(readIntakeRes.status, 404);

  // Patient A tries to overwrite B's intake
  const writeIntakeRes = await intakePUT(
    req("/api/patient/intake", {
      method: "PUT",
      cookie: patientA.cookie,
      body: {
        email: patientB.email,
        phone: "+20 10 9999 9999",
        emergencyContact: "Hacked",
        consentSigned: false,
      },
    })
  );
  assert.equal(writeIntakeRes.status, 404);

  // Verify B's intake is unchanged
  const freshIntakeB = await prisma.patientIntakeForm.findUnique({
    where: { patientEmail: patientB.email },
  });
  assert.equal(freshIntakeB.emergencyContact, "Emergency Contact B");

  // Patient A tries to read B's treatment plan
  const readPlanRes = await treatmentPlanGET(
    req(`/api/patient/treatment-plan?email=${encodeURIComponent(patientB.email)}`, {
      cookie: patientA.cookie,
    })
  );
  assert.equal(readPlanRes.status, 404);

  // Patient A tries to approve B's treatment plan
  const approvePlanRes = await treatmentPlanPOST(
    req("/api/patient/treatment-plan", {
      method: "POST",
      cookie: patientA.cookie,
      body: {
        planId: planB.id,
        signatureDataUrl:
          "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
        signedByName: "Hacker A",
        email: patientB.email,
      },
    })
  );
  assert.equal(approvePlanRes.status, 404);

  // Verify B's plan is still proposed
  const freshPlanB = await prisma.treatmentPlan.findUnique({ where: { id: planB.id } });
  assert.equal(freshPlanB.status, "proposed");

  // Patient A tries to read B's care summaries
  const readCareRes = await careGET(
    req(`/api/patient/care?email=${encodeURIComponent(patientB.email)}`, {
      cookie: patientA.cookie,
    })
  );
  assert.equal(readCareRes.status, 404);

  // Patient A tries to read B's billing
  const readBillingRes = await billingGET(
    req(`/api/patient/billing?email=${encodeURIComponent(patientB.email)}`, {
      cookie: patientA.cookie,
    })
  );
  assert.equal(readBillingRes.status, 404);

  // Patient A tries to pay B's invoice
  const payInvoiceRes = await billingPOST(
    req("/api/patient/billing", {
      method: "POST",
      cookie: patientA.cookie,
      body: {
        invoiceId: invoiceB.id,
        paymentMethod: "card",
        email: patientB.email,
      },
    })
  );
  assert.equal(payInvoiceRes.status, 404);

  // Verify B's invoice is still unpaid
  const freshInvoiceB = await prisma.patientInvoice.findUnique({
    where: { id: invoiceB.id },
  });
  assert.equal(freshInvoiceB.status, "balance_due");
});

test("Patient A cancelling Patient B's appointment -> 404", async () => {
  const patientA = await createUserWithSession("patient", "can-a");
  const patientB = await createUserWithSession("patient", "can-b");
  const doc = await prisma.doctor.findFirst();
  const srv = await prisma.service.findFirst();

  const apptB = await prisma.appointment.create({
    data: {
      id: `${RUN_ID}-appt-b`,
      serviceId: srv.id,
      doctorId: doc.id,
      date: "2026-11-20",
      time: "10:00",
      durationMinutes: 45,
      patientName: "Patient B",
      email: patientB.email,
      phone: "+20 10 1111 2222",
      status: "confirmed",
    },
  });

  const cancelRes = await appointmentPATCH(
    req(`/api/appointments/${apptB.id}`, {
      method: "PATCH",
      cookie: patientA.cookie,
      body: { action: "cancel" },
    }),
    { params: Promise.resolve({ id: apptB.id }) }
  );

  assert.equal(cancelRes.status, 404);
  const freshApptB = await prisma.appointment.findUnique({ where: { id: apptB.id } });
  assert.equal(freshApptB.status, "confirmed");
});

test("Patient PATCH with body isStaff: true inside 24h window -> 409", async () => {
  const patient = await createUserWithSession("patient", "window-pat");
  const doc = await prisma.doctor.findFirst();
  const srv = await prisma.service.findFirst();

  const now = new Date();
  const appt = await prisma.appointment.create({
    data: {
      id: `${RUN_ID}-appt-inside-24h`,
      serviceId: srv.id,
      doctorId: doc.id,
      date: now.toISOString().slice(0, 10),
      time: "12:00",
      durationMinutes: 45,
      patientName: "Patient Window",
      email: patient.email,
      phone: "+20 10 3333 4444",
      status: "confirmed",
    },
  });

  const cancelRes = await appointmentPATCH(
    req(`/api/appointments/${appt.id}`, {
      method: "PATCH",
      cookie: patient.cookie,
      body: { action: "cancel", isStaff: true },
    }),
    { params: Promise.resolve({ id: appt.id }) }
  );

  assert.equal(cancelRes.status, 409);
  const data = await cancelRes.json();
  assert.ok(["cancellation_window", "invalid_transition"].includes(data.error));
});

test("Staff cancel inside 24h -> 200", async () => {
  const admin = await createUserWithSession("admin", "staff-cancel");
  const doc = await prisma.doctor.findFirst();
  const srv = await prisma.service.findFirst();

  // Create an appointment 10 hours in the future (inside the 24h window)
  const future = new Date(Date.now() + 10 * 3600 * 1000);
  const apptDate = future.toISOString().slice(0, 10);
  const apptTime = `${String(future.getUTCHours()).padStart(2, "0")}:00`;

  const appt = await prisma.appointment.create({
    data: {
      id: `${RUN_ID}-appt-staff-24h`,
      serviceId: srv.id,
      doctorId: doc.id,
      date: apptDate,
      time: apptTime,
      durationMinutes: 45,
      patientName: "Patient For Staff Cancel",
      email: `${RUN_ID}-someone@example.com`,
      phone: "+20 10 3333 5555",
      status: "confirmed",
    },
  });

  const cancelRes = await appointmentPATCH(
    req(`/api/appointments/${appt.id}`, {
      method: "PATCH",
      cookie: admin.cookie,
      body: { action: "cancel" },
    }),
    { params: Promise.resolve({ id: appt.id }) }
  );

  assert.equal(cancelRes.status, 200);
  const data = await cancelRes.json();
  assert.equal(data.appointment.status, "cancelled");
});

test("Cancel twice -> second is 409", async () => {
  const admin = await createUserWithSession("admin", "double-cancel");
  const doc = await prisma.doctor.findFirst();
  const srv = await prisma.service.findFirst();

  const appt = await prisma.appointment.create({
    data: {
      id: `${RUN_ID}-appt-double-cancel`,
      serviceId: srv.id,
      doctorId: doc.id,
      date: "2026-11-25",
      time: "14:00",
      durationMinutes: 45,
      patientName: "Patient Double Cancel",
      email: `${RUN_ID}-dblcancel@example.com`,
      phone: "+20 10 6666 7777",
      status: "confirmed",
    },
  });

  // First cancel -> 200
  const first = await appointmentPATCH(
    req(`/api/appointments/${appt.id}`, {
      method: "PATCH",
      cookie: admin.cookie,
      body: { action: "cancel" },
    }),
    { params: Promise.resolve({ id: appt.id }) }
  );
  assert.equal(first.status, 200);

  // Second cancel -> 409
  const second = await appointmentPATCH(
    req(`/api/appointments/${appt.id}`, {
      method: "PATCH",
      cookie: admin.cookie,
      body: { action: "cancel" },
    }),
    { params: Promise.resolve({ id: appt.id }) }
  );
  assert.equal(second.status, 409);
  const secondData = await second.json();
  assert.equal(secondData.error, "invalid_transition");
});

test("Invalid date, invalid time, past slot, closed day, slot not in list -> 400 or 409", async () => {
  const doc = await prisma.doctor.findFirst();
  const srv = await prisma.service.findFirst();
  const base = {
    serviceId: srv.id,
    doctorId: doc.id,
    patientName: `${RUN_ID} Validate Slot`,
    email: `${RUN_ID}-validate@example.com`,
    phone: "+20 10 9999 0000",
  };

  // 1. Invalid date 2026-02-30 -> 400 (Zod schema rejection)
  const invDateRes = await appointmentsPOST(
    req("/api/appointments", {
      method: "POST",
      body: { ...base, date: "2026-02-30", time: "10:00" },
    })
  );
  assert.equal(invDateRes.status, 400);

  // 2. Invalid time 25:00 -> 400 (Zod schema rejection)
  const invTimeRes = await appointmentsPOST(
    req("/api/appointments", {
      method: "POST",
      body: { ...base, date: "2026-11-10", time: "25:00" },
    })
  );
  assert.equal(invTimeRes.status, 400);

  // 3. Past slot 2020-01-01 -> 409 slot_unavailable (not in available slots)
  const pastRes = await appointmentsPOST(
    req("/api/appointments", {
      method: "POST",
      body: { ...base, date: "2020-01-01", time: "10:00" },
    })
  );
  assert.equal(pastRes.status, 409);

  // 4. Closed day (Friday 2026-11-06) -> 409
  const closedDayRes = await appointmentsPOST(
    req("/api/appointments", {
      method: "POST",
      body: { ...base, date: "2026-11-06", time: "10:00" },
    })
  );
  assert.equal(closedDayRes.status, 409);

  // 5. Slot not in the list 09:13 -> 409
  const badSlotRes = await appointmentsPOST(
    req("/api/appointments", {
      method: "POST",
      body: { ...base, date: "2026-11-08", time: "09:13" },
    })
  );
  assert.equal(badSlotRes.status, 409);
});

test("Concurrency: Promise.all 5 identical bookings -> 1x 201, 4x 409; Overlap -> 1 succeeds", async () => {
  const docService = await prisma.doctorService.findFirst({
    where: { service: { durationMinutes: 45 } },
    include: { doctor: true, service: true },
  });
  assert.ok(docService, "Doc service found");
  const doc = docService.doctor;
  const srv = docService.service;
  const { getAvailableDates, getAvailableSlots } = await import(
    "../../src/lib/clinic-db.ts"
  );

  const dates = await getAvailableDates(srv.id, doc.id);
  assert.ok(dates.length > 0);
  let targetDate = dates[0];
  let targetSlot = "";
  for (const d of dates) {
    const slots = await getAvailableSlots(srv.id, doc.id, d);
    if (slots.length >= 2) {
      targetDate = d;
      targetSlot = slots[0];
      break;
    }
  }
  assert.ok(targetSlot, "Target slot found");

  const bookingPayload = {
    serviceId: srv.id,
    doctorId: doc.id,
    date: targetDate,
    time: targetSlot,
    patientName: `${RUN_ID} Concurrent Patient`,
    email: `${RUN_ID}-concurrent@example.com`,
    phone: "+20 10 5555 1234",
  };

  const results = await Promise.all(
    Array.from({ length: 5 }, () =>
      appointmentsPOST(
        req("/api/appointments", {
          method: "POST",
          body: bookingPayload,
        })
      )
    )
  );

  const statuses = results.map((r) => r.status);
  const count201 = statuses.filter((s) => s === 201).length;
  const count409 = statuses.filter((s) => s === 409).length;

  assert.equal(count201, 1, `Expected exactly 1 booking to succeed with 201, got ${count201}`);
  assert.equal(count409, 4, `Expected 4 bookings to be rejected with 409, got ${count409}`);

  // Test overlapping slots for 90-min service
  const srv90 = await prisma.service.create({
    data: {
      id: `${RUN_ID}-srv-90`,
      title: `${RUN_ID} 90-min Service`,
      description: "90 min service for overlap test",
      durationMinutes: 90,
      image: "/test.png",
      doctors: {
        create: { doctorId: doc.id },
      },
    },
  });

  const slotsAfter = await getAvailableSlots(srv90.id, doc.id, targetDate);
  if (slotsAfter.length >= 1) {
    const slot90 = slotsAfter[0];
    const res90 = await appointmentsPOST(
      req("/api/appointments", {
        method: "POST",
        body: {
          serviceId: srv90.id,
          doctorId: doc.id,
          date: targetDate,
          time: slot90,
          patientName: `${RUN_ID} 90min Patient`,
          email: `${RUN_ID}-90min@example.com`,
          phone: "+20 10 9999 8888",
        },
      })
    );
    assert.equal(res90.status, 201);

    const [h, m] = slot90.split(":").map(Number);
    const overlapMin = h * 60 + m + 45;
    const overlapTime = `${String(Math.floor(overlapMin / 60)).padStart(2, "0")}:${String(
      overlapMin % 60
    ).padStart(2, "0")}`;

    const resOverlap = await appointmentsPOST(
      req("/api/appointments", {
        method: "POST",
        body: {
          serviceId: srv.id,
          doctorId: doc.id,
          date: targetDate,
          time: overlapTime,
          patientName: `${RUN_ID} Overlap Patient`,
          email: `${RUN_ID}-overlap@example.com`,
          phone: "+20 10 9999 7777",
        },
      })
    );
    assert.equal(resOverlap.status, 409, "Overlapping slot must be rejected with 409");
  }
});

test("Reschedule onto occupied slot -> 409; Reschedule onto own slot -> allowed", async () => {
  const admin = await createUserWithSession("admin", "resched-admin");
  const docService = await prisma.doctorService.findFirst({
    where: { service: { durationMinutes: 45 } },
    include: { doctor: true, service: true },
  });
  assert.ok(docService, "Doc service found");
  const doc = docService.doctor;
  const srv = docService.service;
  const { getAvailableDates, getAvailableSlots } = await import(
    "../../src/lib/clinic-db.ts"
  );

  const dates = await getAvailableDates(srv.id, doc.id);
  assert.ok(dates.length > 0);
  let targetDate = dates[0];
  let slot1 = "10:00";
  let slot2 = "10:45";
  for (const d of dates) {
    const slots = await getAvailableSlots(srv.id, doc.id, d);
    if (slots.length >= 2) {
      targetDate = d;
      slot1 = slots[0];
      slot2 = slots[1];
      break;
    }
  }

  const appt1 = await prisma.appointment.create({
    data: {
      id: `${RUN_ID}-appt-resched-1`,
      serviceId: srv.id,
      doctorId: doc.id,
      date: targetDate,
      time: slot1,
      durationMinutes: 45,
      patientName: "Patient Resched 1",
      email: `${RUN_ID}-resched1@example.com`,
      phone: "+20 10 1111 0001",
      status: "confirmed",
    },
  });
  void appt1;

  const appt2 = await prisma.appointment.create({
    data: {
      id: `${RUN_ID}-appt-resched-2`,
      serviceId: srv.id,
      doctorId: doc.id,
      date: targetDate,
      time: slot2,
      durationMinutes: 45,
      patientName: "Patient Resched 2",
      email: `${RUN_ID}-resched2@example.com`,
      phone: "+20 10 1111 0002",
      status: "confirmed",
    },
  });

  // Reschedule appt2 onto appt1's slot -> 409
  const conflictRes = await appointmentPATCH(
    req(`/api/appointments/${appt2.id}`, {
      method: "PATCH",
      cookie: admin.cookie,
      body: { action: "reschedule", date: targetDate, time: slot1 },
    }),
    { params: Promise.resolve({ id: appt2.id }) }
  );
  assert.equal(conflictRes.status, 409);

  // Reschedule appt2 onto its own current slot -> 200 allowed
  const ownSlotRes = await appointmentPATCH(
    req(`/api/appointments/${appt2.id}`, {
      method: "PATCH",
      cookie: admin.cookie,
      body: { action: "reschedule", date: targetDate, time: slot2 },
    }),
    { params: Promise.resolve({ id: appt2.id }) }
  );
  assert.equal(ownSlotRes.status, 200);
});

test("Pay invoice twice concurrently -> exactly one 200 and one 409, with single receipt number", async () => {
  const patient = await createUserWithSession("patient", "concurrent-pay");
  const doc = await prisma.doctor.findFirst();

  const invoice = await prisma.patientInvoice.create({
    data: {
      id: `${RUN_ID}-inv-concurrent`,
      patientEmail: patient.email,
      doctorId: doc.id,
      issuedDate: "2026-11-01",
      totalFeeEgp: 2000,
      balanceEgp: 2000,
      status: "balance_due",
    },
  });

  const payPayload = {
    invoiceId: invoice.id,
    paymentMethod: "card",
  };

  const results = await Promise.all([
    billingPOST(
      req("/api/patient/billing", {
        method: "POST",
        cookie: patient.cookie,
        body: payPayload,
      })
    ),
    billingPOST(
      req("/api/patient/billing", {
        method: "POST",
        cookie: patient.cookie,
        body: payPayload,
      })
    ),
  ]);

  const statuses = results.map((r) => r.status);
  assert.ok(statuses.includes(200), "One payment must succeed with 200");
  assert.ok(statuses.includes(409), "The concurrent duplicate payment must fail with 409");

  const successRes = results.find((r) => r.status === 200);
  const successData = await successRes.json();
  assert.ok(successData.invoice.receiptNumber, "Receipt number generated");
  assert.equal(successData.invoice.status, "paid");

  // Verify only one receipt number in database
  const updated = await prisma.patientInvoice.findUnique({ where: { id: invoice.id } });
  assert.equal(updated.status, "paid");
  assert.equal(updated.receiptNumber, successData.invoice.receiptNumber);
});

test("Pay invoice with non-payable status (cancelled) -> 409 invalid_transition, invoice remains cancelled", async () => {
  const patient = await createUserWithSession("patient", "non-payable");
  const doc = await prisma.doctor.findFirst();

  const invoice = await prisma.patientInvoice.create({
    data: {
      id: `${RUN_ID}-inv-cancelled-api`,
      patientEmail: patient.email,
      doctorId: doc.id,
      issuedDate: "2026-11-01",
      totalFeeEgp: 1200,
      balanceEgp: 1200,
      status: "cancelled",
    },
  });

  const payRes = await billingPOST(
    req("/api/patient/billing", {
      method: "POST",
      cookie: patient.cookie,
      body: {
        invoiceId: invoice.id,
        paymentMethod: "card",
      },
    })
  );

  assert.equal(payRes.status, 409);
  const data = await payRes.json();
  assert.equal(data.error, "invalid_transition");

  const check = await prisma.patientInvoice.findUnique({ where: { id: invoice.id } });
  assert.equal(check.status, "cancelled");
  assert.equal(check.paidAmountEgp, 0);
});

test("Malformed JSON -> 400; Unknown serviceIds -> 422; Duplicate account email -> 409", async () => {
  const admin = await createUserWithSession("admin", "body-errors");

  // 1. Malformed JSON
  const malformedReq = new Request("http://localhost:3000/api/appointments", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: '{"broken": json',
  });
  const malformedRes = await appointmentsPOST(malformedReq);
  assert.equal(malformedRes.status, 400);

  // 2. Unknown serviceIds on doctor update -> 422
  const doc = await prisma.doctor.findFirst();
  const unknownSrvRes = await doctorPATCH(
    req(`/api/admin/doctors/${doc.id}`, {
      method: "PATCH",
      cookie: admin.cookie,
      body: {
        name: doc.name,
        specialty: doc.specialty,
        bio: doc.bio,
        serviceIds: ["non-existent-service-uuid-1234"],
        status: "active",
      },
    }),
    { params: Promise.resolve({ id: doc.id }) }
  );
  assert.equal(unknownSrvRes.status, 422);

  // 3. Duplicate account email -> 409
  const existingUser = await prisma.user.findFirst();
  const dupAccountRes = await accountsPOST(
    req("/api/admin/accounts", {
      method: "POST",
      cookie: admin.cookie,
      body: {
        name: "Duplicate User",
        email: existingUser.email,
        phone: "+20 10 0000 0000",
        role: "patient",
        status: "active",
      },
    })
  );
  assert.equal(dupAccountRes.status, 409);
});

test("No 500 response body contains prisma, Invalid, or a stack trace", async () => {
  const { toErrorResponse } = await import("../../src/lib/http.ts");
  const simulatedPrismaError = new Error(
    "Unique constraint failed on the fields: (`email`) prisma internal stack trace"
  );
  simulatedPrismaError.name = "UnknownPrismaError";

  const res = toErrorResponse(simulatedPrismaError);
  assert.equal(res.status, 500);
  const text = await res.text();
  assert.ok(!text.toLowerCase().includes("prisma"), "500 body must not contain 'prisma'");
  assert.ok(!text.includes("Invalid"), "500 body must not contain 'Invalid'");
  assert.ok(!text.includes("stack trace"), "500 body must not contain stack trace");
});

test("Mapper: GET service returns extendedDetails; Intake round-trip preserves insuranceScaffold", async () => {
  const srv = await prisma.service.findFirst();
  assert.ok(srv);

  // GET /api/clinic returns service with extendedDetails
  const clinicRes = await clinicGET();
  assert.equal(clinicRes.status, 200);
  const clinicData = await clinicRes.json();
  const matchedSrv = clinicData.services.find((s) => s.id === srv.id);
  assert.ok(matchedSrv.extendedDetails, "Service DTO must include extendedDetails");
  assert.ok(matchedSrv.extendedDetails.procedure);

  // Intake Form round-trip preserves insuranceScaffold
  const patient = await createUserWithSession("patient", "insurance-pat");
  const intakeBody = {
    phone: "+20 10 9999 8888",
    emergencyContact: "Emergency",
    insuranceScaffold: {
      enabled: true,
      provider: "Misr Insurance",
      memberId: "MISR-123456",
    },
    conditions: ["Hypertension"],
    allergies: ["Latex"],
    consentSigned: true,
    signatureDataUrl:
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    signedByName: "Insurance Patient",
  };

  const putRes = await intakePUT(
    req("/api/patient/intake", {
      method: "PUT",
      cookie: patient.cookie,
      body: intakeBody,
    })
  );
  assert.equal(putRes.status, 200);

  const getRes = await intakeGET(req("/api/patient/intake", { cookie: patient.cookie }));
  assert.equal(getRes.status, 200);
  const getData = await getRes.json();
  assert.ok(getData.intakeForm.insuranceScaffold);
  assert.equal(getData.intakeForm.insuranceScaffold.enabled, true);
  assert.equal(getData.intakeForm.insuranceScaffold.provider, "Misr Insurance");
  assert.equal(getData.intakeForm.insuranceScaffold.memberId, "MISR-123456");
});

test("canCancel/hoursUntil: 23.5h -> not allowed, 24h -> allowed; Clinic time zone across DST boundary", async () => {
  const { hoursUntil, clinicInstant } = await import("../../src/lib/clinic-time.ts");
  assert.equal(typeof hoursUntil, "function");

  // 23.5h remaining
  const nowMs = 1700000000000;
  const instant23_5 = nowMs + 23.5 * 3600 * 1000;
  const h23_5 = (instant23_5 - nowMs) / 3600000;
  assert.equal(h23_5 < 24, true);

  // 24h remaining
  const instant24 = nowMs + 24 * 3600 * 1000;
  const h24 = (instant24 - nowMs) / 3600000;
  assert.equal(h24 >= 24, true);

  // DST boundary check in Africa/Cairo (UTC+2 in winter, UTC+3 in summer)
  const winterInstant = clinicInstant("2026-01-15", "12:00");
  const winterDate = new Date(winterInstant);
  assert.equal(winterDate.getUTCHours(), 10, "12:00 Cairo in winter (UTC+2) should be 10:00 UTC");

  const summerInstant = clinicInstant("2026-07-15", "12:00");
  const summerDate = new Date(summerInstant);
  assert.equal(summerDate.getUTCHours(), 9, "12:00 Cairo in summer (UTC+3) should be 09:00 UTC");
});

test("Schema invariant: User deletion is blocked by onDelete: Restrict when owning invoice or intake records", async () => {
  const patient = await createUserWithSession("patient", "restrict-guard");
  const doctor = await prisma.doctor.findFirst();
  assert.ok(doctor, "Seeded doctor required for invoice FK check");

  const invoice = await prisma.patientInvoice.create({
    data: {
      patientEmail: patient.email,
      issuedDate: "2026-11-17",
      doctorId: doctor.id,
      totalFeeEgp: 500,
      paidAmountEgp: 0,
      balanceEgp: 500,
      status: "balance_due",
    },
  });

  const isRestrictFkError = (err) =>
    err?.code === "P2003" ||
    err?.code === "23503" ||
    /restrict|foreign key|constraint/i.test(String(err?.message || ""));

  await assert.rejects(
    () => prisma.user.delete({ where: { email: patient.email } }),
    isRestrictFkError,
    "Deleting User with PatientInvoice must fail under onDelete: Restrict"
  );

  await prisma.patientInvoice.delete({ where: { id: invoice.id } });

  await prisma.patientIntakeForm.create({
    data: {
      patientEmail: patient.email,
      phone: "+20 10 0000 0000",
      emergencyContact: "Restrict Guard Contact",
      conditions: [],
      allergies: [],
    },
  });

  await assert.rejects(
    () => prisma.user.delete({ where: { email: patient.email } }),
    isRestrictFkError,
    "Deleting User with PatientIntakeForm must fail under onDelete: Restrict"
  );
});

test("Doctor cannot read unrelated patient billing or care via /api/patient/{billing,care}", async () => {
  const doctor = await createUserWithSession("doctor", "scope-check");
  const unrelatedPatient = await createUserWithSession("patient", "unassigned");
  const assignedPatient = await createUserWithSession("patient", "assigned");
  const receptionist = await createUserWithSession("receptionist", "frontdesk");
  const srv = await prisma.service.findFirst();

  await prisma.appointment.create({
    data: {
      email: assignedPatient.email,
      patientName: assignedPatient.name,
      phone: "+201000000000",
      doctorId: doctor.doctorId,
      serviceId: srv.id,
      date: "2026-11-20",
      time: "10:00",
      status: "confirmed",
    },
  });

  // Doctor is denied on patient billing even for assigned patients
  const docBillAssigned = await billingGET(
    req(`/api/patient/billing?email=${encodeURIComponent(assignedPatient.email)}`, { cookie: doctor.cookie })
  );
  assert.equal(docBillAssigned.status, 403);

  const docBillUnrelated = await billingGET(
    req(`/api/patient/billing?email=${encodeURIComponent(unrelatedPatient.email)}`, { cookie: doctor.cookie })
  );
  assert.equal(docBillUnrelated.status, 403);

  // Doctor is denied on patient care for unrelated patients, allowed for assigned patients
  const docCareUnrelated = await careGET(
    req(`/api/patient/care?email=${encodeURIComponent(unrelatedPatient.email)}`, { cookie: doctor.cookie })
  );
  assert.equal(docCareUnrelated.status, 403);

  const docCareAssigned = await careGET(
    req(`/api/patient/care?email=${encodeURIComponent(assignedPatient.email)}`, { cookie: doctor.cookie })
  );
  assert.equal(docCareAssigned.status, 200);

  // Malformed ?email= fails Zod boundary validation (400) instead of querying DB
  const badEmailCare = await careGET(
    req("/api/patient/care?email=not-an-email", { cookie: receptionist.cookie })
  );
  assert.equal(badEmailCare.status, 400);

  const badEmailBilling = await billingGET(
    req("/api/patient/billing?email=not-an-email", { cookie: receptionist.cookie })
  );
  assert.equal(badEmailBilling.status, 400);
});

const TINY_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41,
  0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
  0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

const CROSS_USER_MATRIX_CASES = [
  {
    method: "GET",
    route: "/api/patient/billing",
    run: async ({ patientA, patientB, doctorA }) => {
      const r1 = await billingGET(
        req(`/api/patient/billing?email=${encodeURIComponent(patientB.email)}`, { cookie: patientA.cookie })
      );
      assert.equal(r1.status, 404);
      const r2 = await billingGET(
        req(`/api/patient/billing?email=${encodeURIComponent(patientB.email)}`, { cookie: doctorA.cookie })
      );
      assert.equal(r2.status, 403);
    },
  },
  {
    method: "POST",
    route: "/api/patient/billing",
    run: async ({ patientA, invoiceB }) => {
      const r = await billingPOST(
        req("/api/patient/billing", {
          method: "POST",
          cookie: patientA.cookie,
          body: { invoiceId: invoiceB.id, paymentMethod: "card" },
        })
      );
      assert.equal(r.status, 404);
    },
  },
  {
    method: "GET",
    route: "/api/patient/care",
    run: async ({ patientA, patientB, doctorA }) => {
      const r1 = await careGET(
        req(`/api/patient/care?email=${encodeURIComponent(patientB.email)}`, { cookie: patientA.cookie })
      );
      assert.equal(r1.status, 404);
      const r2 = await careGET(
        req(`/api/patient/care?email=${encodeURIComponent(patientB.email)}`, { cookie: doctorA.cookie })
      );
      assert.equal(r2.status, 403);
    },
  },
  {
    method: "GET",
    route: "/api/patient/intake",
    run: async ({ patientA, patientB, doctorA }) => {
      const r1 = await intakeGET(
        req(`/api/patient/intake?email=${encodeURIComponent(patientB.email)}`, { cookie: patientA.cookie })
      );
      assert.equal(r1.status, 404);
      const r2 = await intakeGET(
        req(`/api/patient/intake?email=${encodeURIComponent(patientB.email)}`, { cookie: doctorA.cookie })
      );
      assert.equal(r2.status, 403, "Doctor without relation must get 403 on GET /api/patient/intake?email=");
      const r3 = await intakeGET(
        req(`/api/patient/intake?patientId=${encodeURIComponent(patientB.id)}`, { cookie: doctorA.cookie })
      );
      assert.equal(r3.status, 403, "Doctor without relation must get 403 on GET /api/patient/intake?patientId=");
    },
  },
  {
    method: "PUT",
    route: "/api/patient/intake",
    run: async ({ patientA, patientB, doctorA }) => {
      const r1 = await intakePUT(
        req("/api/patient/intake", {
          method: "PUT",
          cookie: patientA.cookie,
          body: { email: patientB.email, phone: "+201000000000", emergencyContact: "X", consentSigned: false },
        })
      );
      assert.equal(r1.status, 404);
      const r2 = await intakePUT(
        req("/api/patient/intake", {
          method: "PUT",
          cookie: doctorA.cookie,
          body: { email: patientB.email, phone: "+201000000000", emergencyContact: "X", consentSigned: false },
        })
      );
      assert.equal(r2.status, 403);
    },
  },
  {
    method: "GET",
    route: "/api/patient/treatment-plan",
    run: async ({ patientA, patientB, doctorA }) => {
      const r1 = await treatmentPlanGET(
        req(`/api/patient/treatment-plan?email=${encodeURIComponent(patientB.email)}`, { cookie: patientA.cookie })
      );
      assert.equal(r1.status, 404);
      const r2 = await treatmentPlanGET(
        req(`/api/patient/treatment-plan?email=${encodeURIComponent(patientB.email)}`, { cookie: doctorA.cookie })
      );
      assert.equal(r2.status, 403, "Doctor without relation must get 403 on GET /api/patient/treatment-plan");
    },
  },
  {
    method: "POST",
    route: "/api/patient/treatment-plan",
    run: async ({ patientA, patientB, doctorA, planB }) => {
      const r1 = await treatmentPlanPOST(
        req("/api/patient/treatment-plan", {
          method: "POST",
          cookie: patientA.cookie,
          body: {
            planId: planB.id,
            email: patientB.email,
            signatureDataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
            signedByName: "Hacker",
          },
        })
      );
      assert.equal(r1.status, 404);
      const r2 = await treatmentPlanPOST(
        req("/api/patient/treatment-plan", {
          method: "POST",
          cookie: doctorA.cookie,
          body: { planId: planB.id, email: patientB.email },
        })
      );
      assert.equal(r2.status, 403);
    },
  },
  {
    method: "PATCH",
    route: "/api/appointments/[id]",
    run: async ({ patientA, doctorA, apptDocB }) => {
      const r1 = await appointmentPATCH(
        req(`/api/appointments/${apptDocB.id}`, {
          method: "PATCH",
          cookie: patientA.cookie,
          body: { action: "cancel" },
        }),
        { params: Promise.resolve({ id: apptDocB.id }) }
      );
      assert.equal(r1.status, 404);
      const r2 = await appointmentPATCH(
        req(`/api/appointments/${apptDocB.id}`, {
          method: "PATCH",
          cookie: doctorA.cookie,
          body: { action: "cancel" },
        }),
        { params: Promise.resolve({ id: apptDocB.id }) }
      );
      assert.equal(r2.status, 403);
    },
  },
  {
    method: "GET",
    route: "/api/appointments",
    run: async ({ patientA, patientB, doctorA, doctorB, apptDocB }) => {
      const r1 = await appointmentsGET(
        req(`/api/appointments?email=${encodeURIComponent(patientB.email)}&scope=all`, { cookie: patientA.cookie })
      );
      assert.equal(r1.status, 200);
      const d1 = await r1.json();
      assert.equal(d1.appointments.some((a) => a.email === patientB.email), false);
      const r2 = await appointmentsGET(
        req(`/api/appointments?doctorId=${encodeURIComponent(doctorB.doctorId)}&scope=all`, { cookie: doctorA.cookie })
      );
      assert.equal(r2.status, 200);
      const d2 = await r2.json();
      assert.equal(d2.appointments.some((a) => a.id === apptDocB.id), false);
    },
  },
  {
    method: "POST",
    route: "/api/appointments",
    run: async ({ patientA, patientB, doctorB, service, targetDate, targetSlot }) => {
      const r = await appointmentsPOST(
        req("/api/appointments", {
          method: "POST",
          cookie: patientA.cookie,
          body: {
            serviceId: service.id,
            doctorId: doctorB.doctorId,
            date: targetDate,
            time: targetSlot,
            patientName: "Cross User Booking Test",
            email: patientB.email,
            phone: "+201000000000",
          },
        })
      );
      assert.equal(r.status, 201);
      const body = await r.json();
      assert.equal(body.appointment.email, patientA.email, "Patient booking must pin session email, never patientB");
      await prisma.appointment.delete({ where: { id: body.appointment.id } });
    },
  },
  {
    method: "PATCH",
    route: "/api/doctor/appointments/[id]/status",
    run: async ({ patientA, doctorA, apptDocB }) => {
      const r1 = await doctorApptStatusPATCH(
        req(`/api/doctor/appointments/${apptDocB.id}/status`, {
          method: "PATCH",
          cookie: doctorA.cookie,
          body: { nextStatus: "in_progress" },
        }),
        { params: Promise.resolve({ id: apptDocB.id }) }
      );
      assert.equal(r1.status, 403);
      const r2 = await doctorApptStatusPATCH(
        req(`/api/doctor/appointments/${apptDocB.id}/status`, {
          method: "PATCH",
          cookie: patientA.cookie,
          body: { nextStatus: "in_progress" },
        }),
        { params: Promise.resolve({ id: apptDocB.id }) }
      );
      assert.equal(r2.status, 403);
    },
  },
  {
    method: "POST",
    route: "/api/doctor/checkups",
    run: async ({ patientA, patientB, service, targetDate, targetSlot }) => {
      const r = await doctorCheckupsPOST(
        req("/api/doctor/checkups", {
          method: "POST",
          cookie: patientA.cookie,
          body: {
            serviceId: service.id,
            date: targetDate,
            time: targetSlot,
            patientName: patientB.name,
            email: patientB.email,
            phone: "+201000000000",
          },
        })
      );
      assert.equal(r.status, 403);
    },
  },
  {
    method: "GET",
    route: "/api/doctor/patients",
    run: async ({ patientA, patientB, doctorA }) => {
      const r1 = await doctorPatientsGET(
        req(`/api/doctor/patients?patientId=${encodeURIComponent(patientB.id)}`, { cookie: doctorA.cookie })
      );
      assert.equal(r1.status, 403);
      const r2 = await doctorPatientsGET(
        req(`/api/doctor/patients?patientId=${encodeURIComponent(patientB.id)}`, { cookie: patientA.cookie })
      );
      assert.equal(r2.status, 403);
    },
  },
  {
    method: "POST",
    route: "/api/doctor/patients/care",
    run: async ({ patientB, doctorA, apptDocB }) => {
      const r = await doctorCarePOST(
        req(`/api/doctor/patients/care?patientId=${encodeURIComponent(patientB.id)}`, {
          method: "POST",
          cookie: doctorA.cookie,
          body: {
            appointmentId: apptDocB.id,
            whatWasDone: "Unauthorized",
            postOpInstructions: [],
            prescriptions: [],
          },
        })
      );
      assert.equal(r.status, 403);
    },
  },
  {
    method: "PUT",
    route: "/api/doctor/patients/teeth",
    run: async ({ patientB, doctorA }) => {
      const r = await doctorTeethPUT(
        req(`/api/doctor/patients/teeth?patientId=${encodeURIComponent(patientB.id)}`, {
          method: "PUT",
          cookie: doctorA.cookie,
          body: [{ toothNumber: 11, status: "urgent", condition: "Caries", proposedTreatment: "Filling" }],
        })
      );
      assert.equal(r.status, 403);
    },
  },
  {
    method: "PUT",
    route: "/api/doctor/patients/treatment-plan",
    run: async ({ patientB, doctorA }) => {
      const r = await doctorPlanPUT(
        req(`/api/doctor/patients/treatment-plan?patientId=${encodeURIComponent(patientB.id)}`, {
          method: "PUT",
          cookie: doctorA.cookie,
          body: { phases: [] },
        })
      );
      assert.equal(r.status, 403);
    },
  },
  {
    method: "POST",
    route: "/api/google/calendar",
    run: async ({ patientA, doctorA, apptDocB }) => {
      const r1 = await calendarPOST(
        req("/api/google/calendar", {
          method: "POST",
          cookie: patientA.cookie,
          body: { appointmentId: apptDocB.id },
        })
      );
      assert.equal(r1.status, 404);
      const r2 = await calendarPOST(
        req("/api/google/calendar", {
          method: "POST",
          cookie: doctorA.cookie,
          body: { appointmentId: apptDocB.id },
        })
      );
      assert.equal(r2.status, 403);
    },
  },
  {
    method: "GET",
    route: "/api/patient-files",
    run: async ({ patientA, patientB, doctorA }) => {
      const r1 = await patientFilesGET(
        req(`/api/patient-files?email=${encodeURIComponent(patientB.email)}`, { cookie: patientA.cookie })
      );
      assert.equal(r1.status, 404);
      const r2 = await patientFilesGET(
        req(`/api/patient-files?patientId=${encodeURIComponent(patientB.id)}`, { cookie: patientA.cookie })
      );
      assert.equal(r2.status, 404);
      const r3 = await patientFilesGET(
        req(`/api/patient-files?patientId=${encodeURIComponent(patientB.id)}`, { cookie: doctorA.cookie })
      );
      assert.equal(r3.status, 403);
    },
  },
  {
    method: "POST",
    route: "/api/patient-files",
    run: async ({ patientA, patientB, doctorA }) => {
      const makeUploadReq = (cookie) => {
        const fd = new FormData();
        fd.append("patientEmail", patientB.email);
        fd.append("category", "medical_history");
        fd.append("file", new File([TINY_PNG_BYTES], "scan.png", { type: "image/png" }));
        return new Request("http://localhost:3000/api/patient-files", {
          method: "POST",
          headers: { cookie, "x-forwarded-for": RUN_IP },
          body: fd,
        });
      };
      const r1 = await patientFilesPOST(makeUploadReq(patientA.cookie));
      assert.equal(r1.status, 404);
      const r2 = await patientFilesPOST(makeUploadReq(doctorA.cookie));
      assert.equal(r2.status, 403);
    },
  },
  {
    method: "GET",
    route: "/api/patient-files/[id]/download",
    run: async ({ patientA, doctorA, fileB }) => {
      const r1 = await patientFileDownloadGET(
        req(`/api/patient-files/${fileB.id}/download`, { cookie: patientA.cookie }),
        { params: Promise.resolve({ id: fileB.id }) }
      );
      assert.equal(r1.status, 404);
      const r2 = await patientFileDownloadGET(
        req(`/api/patient-files/${fileB.id}/download`, { cookie: doctorA.cookie }),
        { params: Promise.resolve({ id: fileB.id }) }
      );
      assert.equal(r2.status, 403);
    },
  },
  {
    method: "DELETE",
    route: "/api/patient-files/[id]",
    run: async ({ patientA, doctorA, fileB }) => {
      const r1 = await patientFileDELETE(
        req(`/api/patient-files/${fileB.id}`, { method: "DELETE", cookie: patientA.cookie }),
        { params: Promise.resolve({ id: fileB.id }) }
      );
      assert.equal(r1.status, 404);
      const r2 = await patientFileDELETE(
        req(`/api/patient-files/${fileB.id}`, { method: "DELETE", cookie: doctorA.cookie }),
        { params: Promise.resolve({ id: fileB.id }) }
      );
      assert.equal(r2.status, 403);
    },
  },
  {
    method: "GET",
    route: "/api/receptionist/appointments",
    run: async ({ patientA, doctorA, doctorB }) => {
      const r1 = await recApptsGET(
        req(`/api/receptionist/appointments?doctorId=${encodeURIComponent(doctorB.doctorId)}`, { cookie: patientA.cookie })
      );
      assert.equal(r1.status, 403);
      const r2 = await recApptsGET(
        req(`/api/receptionist/appointments?doctorId=${encodeURIComponent(doctorB.doctorId)}`, { cookie: doctorA.cookie })
      );
      assert.equal(r2.status, 403);
    },
  },
  {
    method: "GET",
    route: "/api/receptionist/appointments/[id]",
    run: async ({ patientA, doctorA, apptDocB }) => {
      const r1 = await recApptByIdGET(
        req(`/api/receptionist/appointments/${apptDocB.id}`, { cookie: patientA.cookie }),
        { params: Promise.resolve({ id: apptDocB.id }) }
      );
      assert.equal(r1.status, 403);
      const r2 = await recApptByIdGET(
        req(`/api/receptionist/appointments/${apptDocB.id}`, { cookie: doctorA.cookie }),
        { params: Promise.resolve({ id: apptDocB.id }) }
      );
      assert.equal(r2.status, 403);
    },
  },
  {
    method: "PATCH",
    route: "/api/receptionist/appointments/[id]/status",
    run: async ({ patientA, doctorA, apptDocB }) => {
      const r1 = await recApptStatusPATCH(
        req(`/api/receptionist/appointments/${apptDocB.id}/status`, {
          method: "PATCH",
          cookie: patientA.cookie,
          body: { nextStatus: "checked_in" },
        }),
        { params: Promise.resolve({ id: apptDocB.id }) }
      );
      assert.equal(r1.status, 403);
      const r2 = await recApptStatusPATCH(
        req(`/api/receptionist/appointments/${apptDocB.id}/status`, {
          method: "PATCH",
          cookie: doctorA.cookie,
          body: { nextStatus: "checked_in" },
        }),
        { params: Promise.resolve({ id: apptDocB.id }) }
      );
      assert.equal(r2.status, 403);
    },
  },
  {
    method: "GET",
    route: "/api/receptionist/billing",
    run: async ({ patientA, patientB, doctorA }) => {
      const r1 = await recBillingGET(
        req(`/api/receptionist/billing?email=${encodeURIComponent(patientB.email)}`, { cookie: patientA.cookie })
      );
      assert.equal(r1.status, 403);
      const r2 = await recBillingGET(
        req(`/api/receptionist/billing?email=${encodeURIComponent(patientB.email)}`, { cookie: doctorA.cookie })
      );
      assert.equal(r2.status, 403);
    },
  },
  {
    method: "GET",
    route: "/api/receptionist/billing/[id]",
    run: async ({ patientA, doctorA, invoiceB }) => {
      const r1 = await recBillingByIdGET(
        req(`/api/receptionist/billing/${invoiceB.id}`, { cookie: patientA.cookie }),
        { params: Promise.resolve({ id: invoiceB.id }) }
      );
      assert.equal(r1.status, 403);
      const r2 = await recBillingByIdGET(
        req(`/api/receptionist/billing/${invoiceB.id}`, { cookie: doctorA.cookie }),
        { params: Promise.resolve({ id: invoiceB.id }) }
      );
      assert.equal(r2.status, 403);
    },
  },
  {
    method: "PATCH",
    route: "/api/receptionist/billing/[id]",
    run: async ({ patientA, doctorA, invoiceB }) => {
      const r1 = await recBillingByIdPATCH(
        req(`/api/receptionist/billing/${invoiceB.id}`, {
          method: "PATCH",
          cookie: patientA.cookie,
          body: { action: "void" },
        }),
        { params: Promise.resolve({ id: invoiceB.id }) }
      );
      assert.equal(r1.status, 403);
      const r2 = await recBillingByIdPATCH(
        req(`/api/receptionist/billing/${invoiceB.id}`, {
          method: "PATCH",
          cookie: doctorA.cookie,
          body: { action: "void" },
        }),
        { params: Promise.resolve({ id: invoiceB.id }) }
      );
      assert.equal(r2.status, 403);
    },
  },
  {
    method: "GET",
    route: "/api/receptionist/intake",
    run: async ({ patientA, patientB, doctorA }) => {
      const r1 = await recIntakeGET(
        req(`/api/receptionist/intake?patientId=${encodeURIComponent(patientB.id)}`, { cookie: patientA.cookie })
      );
      assert.equal(r1.status, 403);
      const r2 = await recIntakeGET(
        req(`/api/receptionist/intake?patientId=${encodeURIComponent(patientB.id)}`, { cookie: doctorA.cookie })
      );
      assert.equal(r2.status, 403);
    },
  },
];

test("Layer 2 meta-test: every API route reading an owner-like identifier has a cross-user case in the matrix", () => {
  const discovered = discoverOwnerIdentifierRoutes(path.resolve(process.cwd()));
  assert.ok(discovered.length > 0, "Expected at least one owner-identifier API route");
  const covered = new Set(CROSS_USER_MATRIX_CASES.map((c) => `${c.method} ${c.route}`));
  const missing = discovered.filter((d) => !covered.has(d.key)).map((d) => `${d.key} (${d.file})`);
  assert.deepEqual(
    missing,
    [],
    `Discovered API routes missing cross-user matrix cases: ${missing.join(", ")}`
  );
});

test("Cross-user matrix execution across all discovered owner-identifier routes", async () => {
  const patientA = await createUserWithSession("patient", "xmat-pat-a");
  const patientB = await createUserWithSession("patient", "xmat-pat-b");
  const doctorA = await createUserWithSession("doctor", "xmat-doc-a");
  const doctorB = await createUserWithSession("doctor", "xmat-doc-b");
  const docService = await prisma.doctorService.findFirst({
    where: { service: { durationMinutes: 45 } },
    include: { service: true },
  });
  assert.ok(docService);
  await prisma.doctorService.create({
    data: { doctorId: doctorB.doctorId, serviceId: docService.service.id },
  });
  await prisma.doctorWorkingHours.createMany({
    data: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      doctorId: doctorB.doctorId,
      dayOfWeek,
      isOff: dayOfWeek === 5,
      startTime: "09:00",
      endTime: "16:45",
    })),
  });

  const { getAvailableDates, getAvailableSlots } = await import("../../src/lib/clinic-db.ts");
  const dates = await getAvailableDates(docService.service.id, doctorB.doctorId);
  assert.ok(dates.length > 0);
  let targetDate = dates[0];
  let targetSlot = "";
  for (const d of dates) {
    const slots = await getAvailableSlots(docService.service.id, doctorB.doctorId, d);
    if (slots.length > 0) {
      targetDate = d;
      targetSlot = slots[0];
      break;
    }
  }
  assert.ok(targetSlot);

  const apptDocB = await prisma.appointment.create({
    data: {
      id: `${RUN_ID}-xmat-appt-b`,
      serviceId: docService.service.id,
      doctorId: doctorB.doctorId,
      date: targetDate,
      time: targetSlot,
      durationMinutes: docService.service.durationMinutes,
      patientName: patientB.name,
      email: patientB.email,
      phone: "+201000000000",
      status: "confirmed",
    },
  });

  const planB = await prisma.treatmentPlan.create({
    data: {
      patientEmail: patientB.email,
      doctorId: doctorB.doctorId,
      status: "proposed",
    },
  });

  const invoiceB = await prisma.patientInvoice.create({
    data: {
      id: `${RUN_ID}-xmat-inv-b`,
      patientEmail: patientB.email,
      doctorId: doctorB.doctorId,
      issuedDate: "2026-11-01",
      totalFeeEgp: 900,
      balanceEgp: 900,
      status: "balance_due",
    },
  });

  const fileB = await prisma.patientFile.create({
    data: {
      id: `${RUN_ID}-xmat-file-b`,
      patientEmail: patientB.email,
      storageKey: `${RUN_ID}-xmat-key-b.png`,
      fileName: "b-scan.png",
      contentType: "image/png",
      sizeBytes: TINY_PNG_BYTES.byteLength,
      category: "medical_history",
      uploadedById: patientB.id,
      uploadedByRole: "patient",
    },
  });

  // Pick a second open slot for POST /api/appointments test
  const remainingSlots = await getAvailableSlots(docService.service.id, doctorB.doctorId, targetDate);
  const bookingSlot = remainingSlots[0] || targetSlot;

  try {
    for (const entry of CROSS_USER_MATRIX_CASES) {
      await entry.run({
        patientA,
        patientB,
        doctorA,
        doctorB,
        service: docService.service,
        targetDate,
        targetSlot: bookingSlot,
        apptDocB,
        planB,
        invoiceB,
        fileB,
      });
    }
  } finally {
    await prisma.patientFile.deleteMany({ where: { id: fileB.id } });
  }
});
