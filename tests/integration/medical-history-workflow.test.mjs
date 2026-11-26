import test from "node:test";
import assert from "node:assert/strict";

import { RUN_ID, prisma, createUserWithSession, req, cleanup } from "./_setup.mjs";

const { GET: clinicGET } = await import("../../src/app/api/clinic/route.ts");
const { GET: patientIntakeGET, PUT: patientIntakePUT } = await import(
  "../../src/app/api/patient/intake/route.ts"
);
const { GET: recIntakeGET, PUT: recIntakePUT } = await import(
  "../../src/app/api/receptionist/intake/route.ts"
);
const { GET: recApptDetailGET } = await import(
  "../../src/app/api/receptionist/appointments/[id]/route.ts"
);
const { PATCH: adminAccountPATCH } = await import(
  "../../src/app/api/admin/accounts/[id]/route.ts"
);
const { PUT: adminSettingsPUT } = await import(
  "../../src/app/api/admin/settings/route.ts"
);
const { markPatientIntakePendingOnFileUpload } = await import(
  "../../src/lib/clinic-db.ts"
);

let originalInsuranceSetting = true;

test.before(async () => {
  const row = await prisma.clinicSettings.findUnique({ where: { id: "default" } });
  originalInsuranceSetting = row?.insuranceSectionEnabled ?? true;
});

test.after(async () => {
  await prisma.clinicSettings
    .upsert({
      where: { id: "default" },
      update: { insuranceSectionEnabled: originalInsuranceSetting },
      create: { id: "default", insuranceSectionEnabled: originalInsuranceSetting },
    })
    .catch(() => undefined);
  await cleanup();
});

test("medical history workflow: one-time patient fill, admin unlock, receptionist pending/confirm, and clinic insurance toggle", async () => {
  const patient = await createUserWithSession("patient", "mh-pat");
  const receptionist = await createUserWithSession("receptionist", "mh-rec");
  const admin = await createUserWithSession("admin", "mh-adm");
  const doctor = await createUserWithSession("doctor", "mh-doc");

  const srv = await prisma.service.findFirst();
  assert.ok(srv, "Seeded service exists");

  const appt = await prisma.appointment.create({
    data: {
      id: `${RUN_ID}-mh-appt`,
      serviceId: srv.id,
      doctorId: doctor.doctorId,
      date: "2026-12-01",
      time: "10:00",
      durationMinutes: 45,
      patientName: patient.name,
      email: patient.email,
      phone: "+20 10 1111 2222",
      status: "confirmed",
    },
  });

  // 1. Role guards
  const anonRecRes = await recIntakeGET(
    req(`/api/receptionist/intake?appointmentId=${appt.id}`)
  );
  assert.equal(anonRecRes.status, 401);

  const patRecRes = await recIntakeGET(
    req(`/api/receptionist/intake?appointmentId=${appt.id}`, { cookie: patient.cookie })
  );
  assert.equal(patRecRes.status, 403);

  const docRecRes = await recIntakePUT(
    req("/api/receptionist/intake", {
      method: "PUT",
      cookie: doctor.cookie,
      body: { appointmentId: appt.id, confirmStatus: "confirmed" },
    })
  );
  assert.equal(docRecRes.status, 403);

  const recSettingsRes = await adminSettingsPUT(
    req("/api/admin/settings", {
      method: "PUT",
      cookie: receptionist.cookie,
      body: { insuranceSectionEnabled: false },
    })
  );
  assert.equal(recSettingsRes.status, 403);

  // 2. Initial patient GET shows editable one-time form
  const initialGet = await patientIntakeGET(
    req("/api/patient/intake", { cookie: patient.cookie })
  );
  assert.equal(initialGet.status, 200);
  const initialData = await initialGet.json();
  assert.equal(initialData.intakeForm, null);
  assert.equal(initialData.canEdit, true);
  assert.equal(initialData.allowMedicalHistoryEdit, false);

  // 3. First-time patient PUT succeeds and locks form
  const firstPut = await patientIntakePUT(
    req("/api/patient/intake", {
      method: "PUT",
      cookie: patient.cookie,
      body: {
        conditions: ["Asthma"],
        allergies: ["Latex"],
        medications: "Albuterol",
        insuranceEnabled: true,
        insuranceProvider: "AXA",
        insuranceMemberId: "AXA-1",
        consentSigned: true,
        signedByName: patient.name,
      },
    })
  );
  assert.equal(firstPut.status, 200);
  const firstPutData = await firstPut.json();
  assert.equal(firstPutData.canEdit, false);
  assert.equal(firstPutData.intakeForm.receptionConfirmed, false);
  assert.equal(firstPutData.intakeForm.lastUpdatedByRole, "patient");

  // 4. Second patient PUT fails with 403 medical_history_locked
  const secondPut = await patientIntakePUT(
    req("/api/patient/intake", {
      method: "PUT",
      cookie: patient.cookie,
      body: {
        conditions: ["Diabetes"],
        allergies: [],
        medications: "Changed",
        consentSigned: true,
        signedByName: patient.name,
      },
    })
  );
  assert.equal(secondPut.status, 403);
  const secondErr = await secondPut.json();
  assert.equal(secondErr.error, "medical_history_locked");

  // 5. Admin enables editing for this patient -> patient PUT succeeds -> admin locks again
  const unlockRes = await adminAccountPATCH(
    req(`/api/admin/accounts/${patient.id}`, {
      method: "PATCH",
      cookie: admin.cookie,
      body: { allowMedicalHistoryEdit: true },
    }),
    { params: Promise.resolve({ id: patient.id }) }
  );
  assert.equal(unlockRes.status, 200);
  assert.equal((await unlockRes.json()).account.allowMedicalHistoryEdit, true);

  const unlockedPut = await patientIntakePUT(
    req("/api/patient/intake", {
      method: "PUT",
      cookie: patient.cookie,
      body: {
        conditions: ["Asthma", "Diabetes"],
        allergies: ["Latex"],
        medications: "Albuterol + Metformin",
        consentSigned: true,
        signedByName: patient.name,
      },
    })
  );
  assert.equal(unlockedPut.status, 200);
  assert.equal((await unlockedPut.json()).canEdit, true);

  const lockAgainRes = await adminAccountPATCH(
    req(`/api/admin/accounts/${patient.id}`, {
      method: "PATCH",
      cookie: admin.cookie,
      body: { allowMedicalHistoryEdit: false },
    }),
    { params: Promise.resolve({ id: patient.id }) }
  );
  assert.equal(lockAgainRes.status, 200);

  const lockedAgainPut = await patientIntakePUT(
    req("/api/patient/intake", {
      method: "PUT",
      cookie: patient.cookie,
      body: {
        conditions: ["Asthma"],
        allergies: [],
        consentSigned: true,
        signedByName: patient.name,
      },
    })
  );
  assert.equal(lockedAgainPut.status, 403);

  // 6. Receptionist saves & leaves pending with notes visible to patient
  const recPendingRes = await recIntakePUT(
    req("/api/receptionist/intake", {
      method: "PUT",
      cookie: receptionist.cookie,
      body: {
        appointmentId: appt.id,
        insuranceEnabled: true,
        insuranceProvider: "Bupa Egypt",
        insuranceMemberId: "BUP-555",
        conditions: ["Asthma", "Diabetes"],
        allergies: ["Latex", "Penicillin / Antibiotics"],
        medications: "Albuterol + Metformin (verified at desk)",
        receptionistNotes: "Patient reported penicillin reaction during phone check.",
        confirmStatus: "pending",
      },
    })
  );
  assert.equal(recPendingRes.status, 200);
  const recPendingData = await recPendingRes.json();
  assert.equal(recPendingData.intakeForm.receptionConfirmed, false);
  assert.equal(recPendingData.intakeForm.lastUpdatedByRole, "receptionist");
  assert.equal(
    recPendingData.intakeForm.receptionistNotes,
    "Patient reported penicillin reaction during phone check."
  );

  // Patient sees what receptionist wrote
  const patientAfterRec = await patientIntakeGET(
    req("/api/patient/intake", { cookie: patient.cookie })
  );
  assert.equal(patientAfterRec.status, 200);
  const patientAfterRecData = await patientAfterRec.json();
  assert.equal(patientAfterRecData.canEdit, false);
  assert.equal(
    patientAfterRecData.intakeForm.receptionistNotes,
    "Patient reported penicillin reaction during phone check."
  );
  assert.deepEqual(patientAfterRecData.intakeForm.allergies, [
    "Latex",
    "Penicillin / Antibiotics",
  ]);
  assert.equal(patientAfterRecData.intakeForm.receptionConfirmed, false);

  // 7. Receptionist confirms medical history -> appointment detail reflects confirmed + updatedAt
  const recConfirmRes = await recIntakePUT(
    req("/api/receptionist/intake", {
      method: "PUT",
      cookie: receptionist.cookie,
      body: {
        appointmentId: appt.id,
        insuranceEnabled: true,
        insuranceProvider: "Bupa Egypt",
        insuranceMemberId: "BUP-555",
        conditions: ["Asthma", "Diabetes"],
        allergies: ["Latex", "Penicillin / Antibiotics"],
        medications: "Albuterol + Metformin (verified at desk)",
        receptionistNotes: "Confirmed face-to-face before entering.",
        confirmStatus: "confirmed",
      },
    })
  );
  assert.equal(recConfirmRes.status, 200);
  const recConfirmData = await recConfirmRes.json();
  assert.equal(recConfirmData.intakeForm.receptionConfirmed, true);
  assert.ok(recConfirmData.intakeForm.receptionConfirmedAt);

  const apptDetailRes = await recApptDetailGET(
    req(`/api/receptionist/appointments/${appt.id}`, { cookie: receptionist.cookie }),
    { params: Promise.resolve({ id: appt.id }) }
  );
  assert.equal(apptDetailRes.status, 200);
  const apptDetailData = await apptDetailRes.json();
  assert.equal(apptDetailData.alert.receptionConfirmed, true);
  assert.ok(apptDetailData.alert.updatedAt);
  assert.equal(apptDetailData.intakeForm.receptionConfirmed, true);

  // 7b. Patient uploading a medical_history PDF resets receptionConfirmed back to pending
  await markPatientIntakePendingOnFileUpload(patient.email);
  const afterUploadIntake = await prisma.patientIntakeForm.findUnique({
    where: { patientEmail: patient.email },
  });
  assert.equal(afterUploadIntake.receptionConfirmed, false);

  // 8. Admin disables insurance section -> reflected in clinic, patient, and receptionist endpoints
  const disableInsRes = await adminSettingsPUT(
    req("/api/admin/settings", {
      method: "PUT",
      cookie: admin.cookie,
      body: { insuranceSectionEnabled: false },
    })
  );
  assert.equal(disableInsRes.status, 200);
  assert.equal((await disableInsRes.json()).settings.insuranceSectionEnabled, false);

  const [clinicAfterRes, patAfterRes, recAfterRes] = await Promise.all([
    clinicGET(),
    patientIntakeGET(req("/api/patient/intake", { cookie: patient.cookie })),
    recIntakeGET(
      req(`/api/receptionist/intake?appointmentId=${appt.id}`, {
        cookie: receptionist.cookie,
      })
    ),
  ]);
  assert.equal((await clinicAfterRes.json()).settings.insuranceSectionEnabled, false);
  assert.equal((await patAfterRes.json()).insuranceSectionEnabled, false);
  assert.equal((await recAfterRes.json()).insuranceSectionEnabled, false);
});
