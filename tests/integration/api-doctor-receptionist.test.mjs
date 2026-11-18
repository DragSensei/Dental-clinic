import test from "node:test";
import assert from "node:assert/strict";

import { RUN_ID, prisma, createUserWithSession, req, cleanup } from "./_setup.mjs";

const { GET: appointmentsGET, PATCH: appointmentPATCH } = {
  ...(await import("../../src/app/api/appointments/route.ts")),
  ...(await import("../../src/app/api/appointments/[id]/route.ts")),
};
const { GET: accountsGET, POST: accountsPOST } = await import(
  "../../src/app/api/admin/accounts/route.ts"
);
const { POST: patientPlanPOST } = await import(
  "../../src/app/api/patient/treatment-plan/route.ts"
);
const { GET: calendarGET, POST: calendarPOST } = await import(
  "../../src/app/api/google/calendar/route.ts"
);
const { GET: doctorOverviewGET } = await import(
  "../../src/app/api/doctor/overview/route.ts"
);
const { PATCH: doctorStatusPATCH } = await import(
  "../../src/app/api/doctor/appointments/[id]/status/route.ts"
);
const { GET: doctorChartGET } = await import(
  "../../src/app/api/doctor/patients/[email]/route.ts"
);
const { PUT: doctorTeethPUT } = await import(
  "../../src/app/api/doctor/patients/[email]/teeth/route.ts"
);
const { PUT: doctorPlanPUT } = await import(
  "../../src/app/api/doctor/patients/[email]/treatment-plan/route.ts"
);
const { POST: doctorCarePOST } = await import(
  "../../src/app/api/doctor/patients/[email]/care/route.ts"
);
const { GET: recApptsGET, POST: recApptsPOST } = await import(
  "../../src/app/api/receptionist/appointments/route.ts"
);
const { GET: recApptDetailGET } = await import(
  "../../src/app/api/receptionist/appointments/[id]/route.ts"
);
const { PATCH: recStatusPATCH } = await import(
  "../../src/app/api/receptionist/appointments/[id]/status/route.ts"
);
const { GET: availabilityGET } = await import(
  "../../src/app/api/availability/route.ts"
);
const { POST: doctorCheckupPOST } = await import(
  "../../src/app/api/doctor/checkups/route.ts"
);
const { GET: recPatientsGET } = await import(
  "../../src/app/api/receptionist/patients/route.ts"
);
const { GET: recBillingGET, POST: recBillingPOST } = await import(
  "../../src/app/api/receptionist/billing/route.ts"
);
const { GET: recBillingDetailGET, PATCH: recBillingPATCH } = await import(
  "../../src/app/api/receptionist/billing/[id]/route.ts"
);
const { getAvailableDates, getAvailableSlots } = await import("../../src/lib/clinic-db.ts");

const PNG_SIG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

test.after(async () => {
  await cleanup();
});

test("Stage C authz: anonymous -> 401 and cross-role boundaries -> 403 across doctor & receptionist routes", async () => {
  const admin = await createUserWithSession("admin", "sc-auth-adm");
  const doctor = await createUserWithSession("doctor", "sc-auth-doc");
  const receptionist = await createUserWithSession("receptionist", "sc-auth-rec");
  const patient = await createUserWithSession("patient", "sc-auth-pat");
  const targetEmail = encodeURIComponent(patient.email);

  const doctorEndpoints = [
    () => doctorOverviewGET(req("/api/doctor/overview")),
    () =>
      doctorStatusPATCH(
        req("/api/doctor/appointments/x/status", {
          method: "PATCH",
          body: { nextStatus: "in_progress" },
        }),
        { params: Promise.resolve({ id: "x" }) }
      ),
    () => doctorChartGET(req(`/api/doctor/patients/${targetEmail}`), { params: Promise.resolve({ email: targetEmail }) }),
    () =>
      doctorTeethPUT(
        req(`/api/doctor/patients/${targetEmail}/teeth`, {
          method: "PUT",
          body: [{ toothNumber: 36, status: "urgent", condition: "Caries", proposedTreatment: "RCT" }],
        }),
        { params: Promise.resolve({ email: targetEmail }) }
      ),
    () =>
      doctorPlanPUT(
        req(`/api/doctor/patients/${targetEmail}/treatment-plan`, {
          method: "PUT",
          body: { phases: [] },
        }),
        { params: Promise.resolve({ email: targetEmail }) }
      ),
    () =>
      doctorCarePOST(
        req(`/api/doctor/patients/${targetEmail}/care`, {
          method: "POST",
          body: { appointmentId: "x", whatWasDone: "Exam", postOpInstructions: [], prescriptions: [] },
        }),
        { params: Promise.resolve({ email: targetEmail }) }
      ),
  ];

  const receptionistEndpoints = [
    () => recApptsGET(req("/api/receptionist/appointments")),
    () =>
      recApptDetailGET(req("/api/receptionist/appointments/x"), {
        params: Promise.resolve({ id: "x" }),
      }),
    () => recApptsPOST(req("/api/receptionist/appointments", { method: "POST", body: {} })),
    () =>
      recStatusPATCH(
        req("/api/receptionist/appointments/x/status", {
          method: "PATCH",
          body: { nextStatus: "checked_in" },
        }),
        { params: Promise.resolve({ id: "x" }) }
      ),
    () => recPatientsGET(req("/api/receptionist/patients")),
    () => recBillingGET(req("/api/receptionist/billing")),
    () =>
      recBillingDetailGET(req("/api/receptionist/billing/x"), {
        params: Promise.resolve({ id: "x" }),
      }),
    () => recBillingPOST(req("/api/receptionist/billing", { method: "POST", body: {} })),
    () =>
      recBillingPATCH(
        req("/api/receptionist/billing/x", { method: "PATCH", body: { action: "void" } }),
        { params: Promise.resolve({ id: "x" }) }
      ),
  ];

  // Anonymous -> 401
  for (const call of [...doctorEndpoints, ...receptionistEndpoints]) {
    const res = await call();
    assert.equal(res.status, 401);
  }
  assert.equal((await calendarGET(req("/api/google/calendar"))).status, 401);

  // Patient -> 403 on doctor & receptionist routes
  for (const [fn, path, method, body, params] of [
    [doctorOverviewGET, "/api/doctor/overview", "GET"],
    [
      doctorStatusPATCH,
      "/api/doctor/appointments/x/status",
      "PATCH",
      { nextStatus: "in_progress" },
      { params: Promise.resolve({ id: "x" }) },
    ],
    [doctorChartGET, `/api/doctor/patients/${targetEmail}`, "GET", undefined, { params: Promise.resolve({ email: targetEmail }) }],
    [recApptsGET, "/api/receptionist/appointments", "GET"],
    [recPatientsGET, "/api/receptionist/patients", "GET"],
    [recBillingGET, "/api/receptionist/billing", "GET"],
  ]) {
    const res = await fn(req(path, { method, cookie: patient.cookie, body }), params);
    assert.equal(res.status, 403, `Patient must get 403 on ${path}`);
  }

  // Admin & Receptionist -> 403 on doctor clinical routes
  for (const actor of [admin, receptionist]) {
    const resOv = await doctorOverviewGET(req("/api/doctor/overview", { cookie: actor.cookie }));
    assert.equal(resOv.status, 403);
    const resChart = await doctorChartGET(
      req(`/api/doctor/patients/${targetEmail}`, { cookie: actor.cookie }),
      { params: Promise.resolve({ email: targetEmail }) }
    );
    assert.equal(resChart.status, 403);
  }

  // Doctor -> 403 on receptionist routes
  const docRecRes = await recApptsGET(req("/api/receptionist/appointments", { cookie: doctor.cookie }));
  assert.equal(docRecRes.status, 403);
  const docBillingRes = await recBillingGET(req("/api/receptionist/billing", { cookie: doctor.cookie }));
  assert.equal(docBillingRes.status, 403);

  // Receptionist -> 403 on /api/admin/accounts
  const recAdminRes = await accountsGET(req("/api/admin/accounts", { cookie: receptionist.cookie }));
  assert.equal(recAdminRes.status, 403);

  // Admin passes receptionist routes
  const adminRecRes = await recApptsGET(req("/api/receptionist/appointments", { cookie: admin.cookie }));
  assert.equal(adminRecRes.status, 200);

  // Inactive doctor -> 403 on /api/doctor/overview and /api/appointments
  await prisma.doctor.update({
    where: { id: doctor.doctorId },
    data: { status: "inactive" },
  });
  const inactiveDocOv = await doctorOverviewGET(
    req("/api/doctor/overview", { cookie: doctor.cookie })
  );
  assert.equal(inactiveDocOv.status, 403);
  const inactiveDocAppts = await appointmentsGET(
    req("/api/appointments", { cookie: doctor.cookie })
  );
  assert.equal(inactiveDocAppts.status, 403);
});

test("Stage C admin accounts: creates receptionist user cleanly", async () => {
  const admin = await createUserWithSession("admin", "sc-rec-create");
  const recEmail = `${RUN_ID}-newrec@bluehaven.example`;
  const res = await accountsPOST(
    req("/api/admin/accounts", {
      method: "POST",
      cookie: admin.cookie,
      body: {
        name: `${RUN_ID} Nadia Desk`,
        email: recEmail,
        phone: "+20 10 8888 7777",
        role: "receptionist",
        status: "active",
      },
    })
  );
  assert.equal(res.status, 201);
  const data = await res.json();
  assert.equal(data.account.role, "receptionist");
  assert.equal(data.account.email, recEmail);

  const dbUser = await prisma.user.findUnique({ where: { email: recEmail } });
  assert.equal(dbUser?.role, "receptionist");
});

test("Stage C lifecycle, doctor scoping, clinical chart, phase_invoiced, and desk billing end-to-end", async () => {
  const docA = await createUserWithSession("doctor", "sc-doc-a");
  const docB = await createUserWithSession("doctor", "sc-doc-b");
  const receptionist = await createUserWithSession("receptionist", "sc-rec");
  const patient = await createUserWithSession("patient", "sc-pat");

  // Link docA and docB to service-1 & service-6 and give them working hours
  const services = await prisma.service.findMany({ take: 10 });
  const srvExam = services[0];
  const srvSecond = services[1] ?? services[0];

  await prisma.doctorService.createMany({
    data: [
      { doctorId: docA.doctorId, serviceId: srvExam.id },
      { doctorId: docA.doctorId, serviceId: srvSecond.id },
      { doctorId: docB.doctorId, serviceId: srvExam.id },
    ],
  });
  await prisma.doctorWorkingHours.createMany({
    data: [0, 1, 2, 3, 4, 5, 6].flatMap((dayOfWeek) => [
      { doctorId: docA.doctorId, dayOfWeek, isOff: dayOfWeek === 5, startTime: "09:00", endTime: "16:45" },
      { doctorId: docB.doctorId, dayOfWeek, isOff: dayOfWeek === 5, startTime: "09:00", endTime: "16:45" },
    ]),
  });

  // Patient intake with medical alert
  await prisma.patientIntakeForm.create({
    data: {
      patientEmail: patient.email,
      phone: "+20 10 2222 3333",
      emergencyContact: "Sister (+20 10 4444 5555)",
      conditions: ["Diabetes"],
      allergies: ["Latex"],
      consentSigned: true,
      signatureDataUrl: PNG_SIG,
      signedByName: patient.name,
      signedAt: new Date(),
    },
  });

  // Pick a real open date & slot for docA
  const dates = await getAvailableDates(srvExam.id, docA.doctorId);
  assert.ok(dates.length > 0);
  const targetDate = dates[0];
  const slots = await getAvailableSlots(srvExam.id, docA.doctorId, targetDate);
  assert.ok(slots.length >= 2);
  const slot1 = slots[0];
  const slot2 = slots[1];

  // Receptionist books appointment for patient with docA
  const bookRes = await recApptsPOST(
    req("/api/receptionist/appointments", {
      method: "POST",
      cookie: receptionist.cookie,
      body: {
        serviceId: srvExam.id,
        doctorId: docA.doctorId,
        date: targetDate,
        time: slot1,
        patientName: `${RUN_ID} Patient One`,
        email: patient.email,
        phone: "+20 10 2222 3333",
      },
    })
  );
  assert.equal(bookRes.status, 201);
  const { appointment: apptA } = await bookRes.json();
  assert.equal(apptA.status, "confirmed");

  // Also book a second appointment with docB so we test doctor isolation
  const bookBRes = await recApptsPOST(
    req("/api/receptionist/appointments", {
      method: "POST",
      cookie: receptionist.cookie,
      body: {
        serviceId: srvExam.id,
        doctorId: docB.doctorId,
        date: targetDate,
        time: slot2,
        patientName: `${RUN_ID} Patient One`,
        email: patient.email,
        phone: "+20 10 2222 3333",
      },
    })
  );
  assert.equal(bookBRes.status, 201);
  const { appointment: apptB } = await bookBRes.json();

  // Doctor A GET /api/appointments forces docA.doctorId even if docB.doctorId passed
  const forcedRes = await appointmentsGET(
    req(`/api/appointments?doctorId=${encodeURIComponent(docB.doctorId)}&date=${targetDate}`, {
      cookie: docA.cookie,
    })
  );
  assert.equal(forcedRes.status, 200);
  const forcedData = await forcedRes.json();
  assert.ok(forcedData.appointments.every((a) => a.doctorId === docA.doctorId));

  // Doctor A GET /api/doctor/overview returns own appointment + medical alert + working hours
  const ovRes = await doctorOverviewGET(req("/api/doctor/overview", { cookie: docA.cookie }));
  assert.equal(ovRes.status, 200);
  const ovData = await ovRes.json();
  assert.equal(ovData.appointments.length, 1);
  assert.equal(ovData.appointments[0].id, apptA.id);
  assert.equal(ovData.alertsByEmail[patient.email].hasMedicalAlert, true);
  assert.equal(ovData.workingHours.length, 7);

  // Doctor A trying to PATCH docB's appointment via /api/appointments/[id] or /api/doctor/appointments/[id]/status -> 403
  const crossCancel = await appointmentPATCH(
    req(`/api/appointments/${apptB.id}`, {
      method: "PATCH",
      cookie: docA.cookie,
      body: { action: "cancel" },
    }),
    { params: Promise.resolve({ id: apptB.id }) }
  );
  assert.equal(crossCancel.status, 403);

  const crossStatus = await doctorStatusPATCH(
    req(`/api/doctor/appointments/${apptB.id}/status`, {
      method: "PATCH",
      cookie: docA.cookie,
      body: { nextStatus: "in_progress" },
    }),
    { params: Promise.resolve({ id: apptB.id }) }
  );
  assert.equal(crossStatus.status, 403);

  // Doctor A cannot cancel even OWN appointment via /api/appointments/[id] -> 409 invalid_transition
  const selfCancel = await appointmentPATCH(
    req(`/api/appointments/${apptA.id}`, {
      method: "PATCH",
      cookie: docA.cookie,
      body: { action: "cancel" },
    }),
    { params: Promise.resolve({ id: apptA.id }) }
  );
  assert.equal(selfCancel.status, 409);
  assert.equal((await selfCancel.json()).error, "invalid_transition");

  // Receptionist checks in apptA -> undo -> check-in again
  const checkIn1 = await recStatusPATCH(
    req(`/api/receptionist/appointments/${apptA.id}/status`, {
      method: "PATCH",
      cookie: receptionist.cookie,
      body: { nextStatus: "checked_in" },
    }),
    { params: Promise.resolve({ id: apptA.id }) }
  );
  assert.equal(checkIn1.status, 200);
  const checkedInAppt = (await checkIn1.json()).appointment;
  assert.equal(checkedInAppt.status, "checked_in");
  assert.ok(checkedInAppt.checkedInAt);

  // Checked-in slot still blocks availability!
  const slotsWhileCheckedIn = await getAvailableSlots(srvExam.id, docA.doctorId, targetDate);
  assert.ok(!slotsWhileCheckedIn.includes(slot1));

  // Patient cannot cancel or reschedule a checked_in appointment -> 409
  const patCancelCheckedIn = await appointmentPATCH(
    req(`/api/appointments/${apptA.id}`, {
      method: "PATCH",
      cookie: patient.cookie,
      body: { action: "cancel" },
    }),
    { params: Promise.resolve({ id: apptA.id }) }
  );
  assert.equal(patCancelCheckedIn.status, 409);

  // Receptionist undo check-in -> confirmed (checkedInAt cleared)
  const undoCheckIn = await recStatusPATCH(
    req(`/api/receptionist/appointments/${apptA.id}/status`, {
      method: "PATCH",
      cookie: receptionist.cookie,
      body: { nextStatus: "confirmed" },
    }),
    { params: Promise.resolve({ id: apptA.id }) }
  );
  assert.equal(undoCheckIn.status, 200);
  const undoneAppt = (await undoCheckIn.json()).appointment;
  assert.equal(undoneAppt.status, "confirmed");
  assert.equal(undoneAppt.checkedInAt, undefined);

  // Check-in again
  await recStatusPATCH(
    req(`/api/receptionist/appointments/${apptA.id}/status`, {
      method: "PATCH",
      cookie: receptionist.cookie,
      body: { nextStatus: "checked_in" },
    }),
    { params: Promise.resolve({ id: apptA.id }) }
  );

  // Receptionist cannot move checked_in -> in_progress (400 schema or 409)
  const recStartAttempt = await recStatusPATCH(
    req(`/api/receptionist/appointments/${apptA.id}/status`, {
      method: "PATCH",
      cookie: receptionist.cookie,
      body: { nextStatus: "in_progress" },
    }),
    { params: Promise.resolve({ id: apptA.id }) }
  );
  assert.equal(recStartAttempt.status, 400);

  // Doctor cannot create care summary while status is checked_in -> 409
  const patEncoded = encodeURIComponent(patient.email);
  const earlyCare = await doctorCarePOST(
    req(`/api/doctor/patients/${patEncoded}/care`, {
      method: "POST",
      cookie: docA.cookie,
      body: {
        appointmentId: apptA.id,
        whatWasDone: "Too early",
        postOpInstructions: [],
        prescriptions: [],
      },
    }),
    { params: Promise.resolve({ email: patEncoded }) }
  );
  assert.equal(earlyCare.status, 409);

  // Doctor A starts visit (checked_in -> in_progress)
  const startRes = await doctorStatusPATCH(
    req(`/api/doctor/appointments/${apptA.id}/status`, {
      method: "PATCH",
      cookie: docA.cookie,
      body: { nextStatus: "in_progress" },
    }),
    { params: Promise.resolve({ id: apptA.id }) }
  );
  assert.equal(startRes.status, 200);
  const startedAppt = (await startRes.json()).appointment;
  assert.equal(startedAppt.status, "in_progress");
  assert.ok(startedAppt.startedAt);

  // Receptionist cannot undo or cancel once in_progress -> 409
  const recUndoLate = await recStatusPATCH(
    req(`/api/receptionist/appointments/${apptA.id}/status`, {
      method: "PATCH",
      cookie: receptionist.cookie,
      body: { nextStatus: "confirmed" },
    }),
    { params: Promise.resolve({ id: apptA.id }) }
  );
  assert.equal(recUndoLate.status, 409);

  // Doctor A upserts tooth chart & treatment plan
  const teethRes = await doctorTeethPUT(
    req(`/api/doctor/patients/${patEncoded}/teeth`, {
      method: "PUT",
      cookie: docA.cookie,
      body: [
        {
          toothNumber: 36,
          status: "urgent",
          condition: "Deep caries",
          proposedTreatment: "Root canal",
          phaseOrder: 1,
        },
      ],
    }),
    { params: Promise.resolve({ email: patEncoded }) }
  );
  assert.equal(teethRes.status, 200);
  const teethData = await teethRes.json();
  assert.equal(teethData.treatmentPlan.teeth.length, 1);

  // Unknown serviceId in treatment plan -> 422
  const badPlanRes = await doctorPlanPUT(
    req(`/api/doctor/patients/${patEncoded}/treatment-plan`, {
      method: "PUT",
      cookie: docA.cookie,
      body: {
        phases: [
          {
            order: 1,
            priority: "urgent",
            title: "Phase 1",
            description: "RCT",
            toothNumber: 36,
            serviceId: "non-existent-service",
            durationMinutes: 45,
            totalFeeEgp: 3000,
            outOfPocketEgp: 3000,
          },
        ],
      },
    }),
    { params: Promise.resolve({ email: patEncoded }) }
  );
  assert.equal(badPlanRes.status, 422);

  // Valid treatment plan save
  const planSaveRes = await doctorPlanPUT(
    req(`/api/doctor/patients/${patEncoded}/treatment-plan`, {
      method: "PUT",
      cookie: docA.cookie,
      body: {
        phases: [
          {
            order: 1,
            priority: "urgent",
            title: "Phase 1: Root Canal",
            description: "Endodontic care",
            toothNumber: 36,
            serviceId: srvExam.id,
            durationMinutes: 45,
            totalFeeEgp: 3000,
            outOfPocketEgp: 3000,
          },
          {
            order: 2,
            priority: "restorative",
            title: "Phase 2: Crown",
            description: "Zirconia crown",
            toothNumber: 36,
            serviceId: srvSecond.id,
            durationMinutes: 45,
            totalFeeEgp: 4000,
            outOfPocketEgp: 4000,
          },
        ],
      },
    }),
    { params: Promise.resolve({ email: patEncoded }) }
  );
  assert.equal(planSaveRes.status, 200);
  const savedPlanData = await planSaveRes.json();
  assert.equal(savedPlanData.approvalReset, false);
  const phase1Id = savedPlanData.treatmentPlan.phases[0].id;
  const phase2Id = savedPlanData.treatmentPlan.phases[1].id;

  // Patient approves the plan
  const approveRes = await patientPlanPOST(
    req("/api/patient/treatment-plan", {
      method: "POST",
      cookie: patient.cookie,
      body: {
        action: "approve",
        signatureDataUrl: PNG_SIG,
        signedByName: patient.name,
      },
    })
  );
  assert.equal(approveRes.status, 200);
  assert.equal((await approveRes.json()).treatmentPlan.status, "approved");

  // Doctor edits phases after patient approval -> approvalReset: true, status -> "proposed"
  const editAfterApproveRes = await doctorPlanPUT(
    req(`/api/doctor/patients/${patEncoded}/treatment-plan`, {
      method: "PUT",
      cookie: docA.cookie,
      body: {
        phases: [
          {
            id: phase1Id,
            order: 1,
            priority: "urgent",
            title: "Phase 1: Root Canal (Updated)",
            description: "Updated endodontic care",
            toothNumber: 36,
            serviceId: srvExam.id,
            durationMinutes: 45,
            totalFeeEgp: 3200,
            outOfPocketEgp: 3200,
          },
          {
            id: phase2Id,
            order: 2,
            priority: "restorative",
            title: "Phase 2: Crown",
            description: "Zirconia crown",
            toothNumber: 36,
            serviceId: srvSecond.id,
            durationMinutes: 45,
            totalFeeEgp: 4000,
            outOfPocketEgp: 4000,
          },
        ],
      },
    }),
    { params: Promise.resolve({ email: patEncoded }) }
  );
  assert.equal(editAfterApproveRes.status, 200);
  const resetData = await editAfterApproveRes.json();
  assert.equal(resetData.approvalReset, true);
  assert.equal(resetData.treatmentPlan.status, "proposed");
  assert.equal(resetData.treatmentPlan.approvedAt, undefined);

  // Doctor records VisitCareSummary during in_progress
  const careRes = await doctorCarePOST(
    req(`/api/doctor/patients/${patEncoded}/care`, {
      method: "POST",
      cookie: docA.cookie,
      body: {
        appointmentId: apptA.id,
        whatWasDone: "Completed root canal access and canal shaping.",
        postOpInstructions: ["Avoid chewing on left side for 24h"],
        prescriptions: [
          {
            medication: "Ibuprofen",
            dosage: "400mg",
            frequency: "Every 8h",
            durationDays: 3,
            instructions: "Take after meals",
          },
        ],
      },
    }),
    { params: Promise.resolve({ email: patEncoded }) }
  );
  assert.equal(careRes.status, 201);
  const { careSummary } = await careRes.json();
  assert.equal(careSummary.appointmentId, apptA.id);
  assert.equal(careSummary.prescriptions.length, 1);

  // Doctor completes visit (in_progress -> completed)
  const completeRes = await doctorStatusPATCH(
    req(`/api/doctor/appointments/${apptA.id}/status`, {
      method: "PATCH",
      cookie: docA.cookie,
      body: { nextStatus: "completed" },
    }),
    { params: Promise.resolve({ id: apptA.id }) }
  );
  assert.equal(completeRes.status, 200);
  const completedAppt = (await completeRes.json()).appointment;
  assert.equal(completedAppt.status, "completed");
  assert.ok(completedAppt.completedAt);

  // Terminal state rejects further transitions -> 409
  const afterComplete = await doctorStatusPATCH(
    req(`/api/doctor/appointments/${apptA.id}/status`, {
      method: "PATCH",
      cookie: docA.cookie,
      body: { nextStatus: "in_progress" },
    }),
    { params: Promise.resolve({ id: apptA.id }) }
  );
  assert.equal(afterComplete.status, 409);

  // Receptionist creates invoice linked to phase1Id & apptA.id
  const createInvRes = await recBillingPOST(
    req("/api/receptionist/billing", {
      method: "POST",
      cookie: receptionist.cookie,
      body: {
        patientEmail: patient.email,
        appointmentId: apptA.id,
        items: [
          {
            treatmentPhaseId: phase1Id,
            procedure: "Phase 1: Root Canal",
            tooth: "#36",
            feeEgp: 3200,
          },
        ],
      },
    })
  );
  assert.equal(createInvRes.status, 201);
  const { invoice: inv1 } = await createInvRes.json();
  assert.equal(inv1.status, "balance_due");
  assert.equal(inv1.totalFeeEgp, 3200);
  assert.equal(inv1.balanceEgp, 3200);
  assert.equal(inv1.items[0].treatmentPhaseId, phase1Id);

  // Doctor tries to delete invoiced phase1Id -> 409 phase_invoiced
  const deleteInvoicedRes = await doctorPlanPUT(
    req(`/api/doctor/patients/${patEncoded}/treatment-plan`, {
      method: "PUT",
      cookie: docA.cookie,
      body: {
        phases: [
          {
            id: phase2Id,
            order: 2,
            priority: "restorative",
            title: "Phase 2: Crown",
            description: "Zirconia crown",
            toothNumber: 36,
            serviceId: srvSecond.id,
            durationMinutes: 45,
            totalFeeEgp: 4000,
            outOfPocketEgp: 4000,
          },
        ],
      },
    }),
    { params: Promise.resolve({ email: patEncoded }) }
  );
  assert.equal(deleteInvoicedRes.status, 409);
  assert.equal((await deleteInvoicedRes.json()).error, "phase_invoiced");

  // Concurrent desk payments on inv1 -> 1x 200 (paid) & 1x 409 (already_paid)
  const payResults = await Promise.all([
    recBillingPATCH(
      req(`/api/receptionist/billing/${inv1.id}`, {
        method: "PATCH",
        cookie: receptionist.cookie,
        body: { action: "record_payment", paymentMethod: "cash" },
      }),
      { params: Promise.resolve({ id: inv1.id }) }
    ),
    recBillingPATCH(
      req(`/api/receptionist/billing/${inv1.id}`, {
        method: "PATCH",
        cookie: receptionist.cookie,
        body: { action: "record_payment", paymentMethod: "card" },
      }),
      { params: Promise.resolve({ id: inv1.id }) }
    ),
  ]);
  const payStatuses = payResults.map((r) => r.status).sort();
  assert.deepEqual(payStatuses, [200, 409]);

  // Voiding a paid invoice -> 409 invalid_transition
  const voidPaidRes = await recBillingPATCH(
    req(`/api/receptionist/billing/${inv1.id}`, {
      method: "PATCH",
      cookie: receptionist.cookie,
      body: { action: "void" },
    }),
    { params: Promise.resolve({ id: inv1.id }) }
  );
  assert.equal(voidPaidRes.status, 409);

  // Create second unpaid invoice and void it -> 200 void + voidedAt
  const createInv2Res = await recBillingPOST(
    req("/api/receptionist/billing", {
      method: "POST",
      cookie: receptionist.cookie,
      body: {
        patientEmail: patient.email,
        items: [{ procedure: "Consult", feeEgp: 500 }],
      },
    })
  );
  assert.equal(createInv2Res.status, 201);
  const { invoice: inv2 } = await createInv2Res.json();

  const voidRes = await recBillingPATCH(
    req(`/api/receptionist/billing/${inv2.id}`, {
      method: "PATCH",
      cookie: receptionist.cookie,
      body: { action: "void" },
    }),
    { params: Promise.resolve({ id: inv2.id }) }
  );
  assert.equal(voidRes.status, 200);
  const voidedInv = (await voidRes.json()).invoice;
  assert.equal(voidedInv.status, "void");
  assert.ok(voidedInv.voidedAt);

  // Receptionist detail GET endpoints return single invoice & single appointment (and 404 on missing)
  const invDetailRes = await recBillingDetailGET(
    req(`/api/receptionist/billing/${inv2.id}`, { cookie: receptionist.cookie }),
    { params: Promise.resolve({ id: inv2.id }) }
  );
  assert.equal(invDetailRes.status, 200);
  const invDetailBody = await invDetailRes.json();
  assert.equal(invDetailBody.invoice.id, inv2.id);
  assert.equal(invDetailBody.invoice.status, "void");
  assert.equal(invDetailBody.patientName, patient.name);

  const invMissingRes = await recBillingDetailGET(
    req("/api/receptionist/billing/nonexistent-id", { cookie: receptionist.cookie }),
    { params: Promise.resolve({ id: "nonexistent-id" }) }
  );
  assert.equal(invMissingRes.status, 404);

  const apptDetailRes = await recApptDetailGET(
    req(`/api/receptionist/appointments/${apptB.id}`, { cookie: receptionist.cookie }),
    { params: Promise.resolve({ id: apptB.id }) }
  );
  assert.equal(apptDetailRes.status, 200);
  const apptDetailBody = await apptDetailRes.json();
  assert.equal(apptDetailBody.appointment.id, apptB.id);
  assert.equal(apptDetailBody.alert.hasMedicalAlert, true);

  const apptMissingRes = await recApptDetailGET(
    req("/api/receptionist/appointments/nonexistent-id", { cookie: receptionist.cookie }),
    { params: Promise.resolve({ id: "nonexistent-id" }) }
  );
  assert.equal(apptMissingRes.status, 404);

  // Paying a voided invoice -> 409
  const payVoidRes = await recBillingPATCH(
    req(`/api/receptionist/billing/${inv2.id}`, {
      method: "PATCH",
      cookie: receptionist.cookie,
      body: { action: "record_payment", paymentMethod: "other" },
    }),
    { params: Promise.resolve({ id: inv2.id }) }
  );
  assert.equal(payVoidRes.status, 409);

  // Receptionist patient directory returns patient with intake alert & 0 unpaid balance
  const dirRes = await recPatientsGET(
    req(`/api/receptionist/patients?q=${encodeURIComponent(patient.email)}`, {
      cookie: receptionist.cookie,
    })
  );
  assert.equal(dirRes.status, 200);
  const dirData = await dirRes.json();
  assert.equal(dirData.patients.length, 1);
  assert.equal(dirData.patients[0].intakeStatus.hasMedicalAlert, true);
  assert.equal(dirData.patients[0].unpaidBalanceEgp, 0);

  // Doctor patient relation check: unrelated patient -> 403
  const unrelatedPatient = await createUserWithSession("patient", "sc-pat-unrelated");
  const unrelatedEncoded = encodeURIComponent(unrelatedPatient.email);
  const unrelatedChart = await doctorChartGET(
    req(`/api/doctor/patients/${unrelatedEncoded}`, { cookie: docA.cookie }),
    { params: Promise.resolve({ email: unrelatedEncoded }) }
  );
  assert.equal(unrelatedChart.status, 403);

  // Google Calendar GET connected status + POST doctor ownership check
  const calGetFalse = await calendarGET(req("/api/google/calendar", { cookie: docA.cookie }));
  assert.equal(calGetFalse.status, 200);
  assert.equal((await calGetFalse.json()).connected, false);

  await prisma.account.create({
    data: {
      accountId: `${RUN_ID}-google-acc`,
      providerId: "google",
      userId: docA.id,
      accessToken: "fake-token",
    },
  });
  const calGetTrue = await calendarGET(req("/api/google/calendar", { cookie: docA.cookie }));
  assert.equal(calGetTrue.status, 200);
  assert.equal((await calGetTrue.json()).connected, true);

  const calOtherDoc = await calendarPOST(
    req("/api/google/calendar", {
      method: "POST",
      cookie: docA.cookie,
      body: { appointmentId: apptB.id, date: targetDate, time: slot2 },
    })
  );
  assert.equal(calOtherDoc.status, 403);

  const calRec = await calendarPOST(
    req("/api/google/calendar", {
      method: "POST",
      cookie: receptionist.cookie,
      body: { appointmentId: apptB.id, date: targetDate, time: slot2 },
    })
  );
  assert.equal(calRec.status, 200);

  // Scheduled checkups beyond 21-day window: Doctor + Receptionist + extended availability + scope=all
  const futureCheckupDateObj = new Date(Date.now() + 60 * 86_400_000);
  if (futureCheckupDateObj.getUTCDay() === 5) {
    futureCheckupDateObj.setUTCDate(futureCheckupDateObj.getUTCDate() + 1);
  }
  const futureCheckupDate = futureCheckupDateObj.toISOString().slice(0, 10);

  // Patient cannot access extended availability (still capped at 21 days -> empty slots)
  const patExtAvailRes = await availabilityGET(
    req(
      `/api/availability?serviceId=${encodeURIComponent(srvExam.id)}&doctorId=${encodeURIComponent(docA.doctorId)}&date=${futureCheckupDate}&extended=1`,
      { cookie: patient.cookie }
    )
  );
  assert.equal(patExtAvailRes.status, 200);
  assert.deepEqual((await patExtAvailRes.json()).slots, []);

  // Staff (Doctor) gets real open slots on +60d date
  const docExtAvailRes = await availabilityGET(
    req(
      `/api/availability?serviceId=${encodeURIComponent(srvExam.id)}&doctorId=${encodeURIComponent(docA.doctorId)}&date=${futureCheckupDate}&extended=1`,
      { cookie: docA.cookie }
    )
  );
  assert.equal(docExtAvailRes.status, 200);
  const extSlots = (await docExtAvailRes.json()).slots;
  assert.ok(Array.isArray(extSlots) && extSlots.length > 0);

  // Non-doctor rejected on POST /api/doctor/checkups -> 403
  const patCheckupRes = await doctorCheckupPOST(
    req("/api/doctor/checkups", {
      method: "POST",
      cookie: patient.cookie,
      body: {
        serviceId: srvExam.id,
        date: futureCheckupDate,
        time: extSlots[0],
        patientName: patient.name,
        email: patient.email,
        phone: "+201012345678",
      },
    })
  );
  assert.equal(patCheckupRes.status, 403);

  // Doctor schedules checkup +60d -> 201 with reasonCategory: "checkup"
  const docCheckupRes = await doctorCheckupPOST(
    req("/api/doctor/checkups", {
      method: "POST",
      cookie: docA.cookie,
      body: {
        serviceId: srvExam.id,
        date: futureCheckupDate,
        time: extSlots[0],
        patientName: patient.name,
        email: patient.email,
        phone: "+201012345678",
        note: "60-day checkup",
      },
    })
  );
  assert.equal(docCheckupRes.status, 201);
  const { appointment: docCheckupAppt } = await docCheckupRes.json();
  assert.equal(docCheckupAppt.reasonCategory, "checkup");
  assert.equal(docCheckupAppt.date, futureCheckupDate);

  // Receptionist schedules checkup +60d for Doc B -> 201 with reasonCategory: "checkup"
  const recCheckupRes = await recApptsPOST(
    req("/api/receptionist/appointments", {
      method: "POST",
      cookie: receptionist.cookie,
      body: {
        serviceId: srvExam.id,
        doctorId: docB.doctorId,
        date: futureCheckupDate,
        time: extSlots[0],
        patientName: patient.name,
        email: patient.email,
        phone: "+201012345678",
        reasonCategory: "checkup",
      },
    })
  );
  assert.equal(recCheckupRes.status, 201);
  const { appointment: recCheckupAppt } = await recCheckupRes.json();
  assert.equal(recCheckupAppt.reasonCategory, "checkup");

  // Admin GET /api/appointments?scope=all includes appointments beyond 30 days
  const admin = await createUserWithSession("admin", "sc-admin");
  const adminAllRes = await appointmentsGET(
    req("/api/appointments?scope=all", { cookie: admin.cookie })
  );
  assert.equal(adminAllRes.status, 200);
  const adminAllBody = await adminAllRes.json();
  assert.ok(adminAllBody.appointments.some((a) => a.id === docCheckupAppt.id));
  assert.ok(adminAllBody.appointments.some((a) => a.id === recCheckupAppt.id));
});
