import test from "node:test";
import assert from "node:assert/strict";
import {
  isoDateSchema,
  hhmmSchema,
  signatureDataUrlSchema,
  createServiceSchema,
  workingHoursBodySchema,
  upsertTeethSchema,
  upsertTreatmentPlanSchema,
  createVisitCareSchema,
  createInvoiceSchema,
  patchInvoiceSchema,
  payInvoiceSchema,
  idParamSchema,
  patientIdQuerySchema,
  emailQuerySchema,
  paginationQuerySchema,
  uploadMetaSchema,
  uploadFieldsSchema,
  deleteImageSchema,
  demoLoginSchema,
  doctorStatusTransitionSchema,
  receptionistStatusTransitionSchema,
} from "../../src/lib/clinic-schemas.ts";
import {
  toServiceDTO,
  fromServiceInput,
  toDoctorDTO,
  toIntakeDTO,
  fromIntakeInput,
  toCareSummaryDTO,
  toAppointmentDTO,
  toInvoiceDTO,
} from "../../src/lib/clinic-mappers.ts";

test("isoDateSchema validates calendar dates and rejects invalid leap dates", () => {
  assert.equal(isoDateSchema.parse("2026-02-28"), "2026-02-28");
  assert.throws(() => isoDateSchema.parse("2026-02-30"), /Invalid calendar date/);
  assert.throws(() => isoDateSchema.parse("not-a-date"));
  assert.throws(() => isoDateSchema.parse("2026-13-01"));
});

test("hhmmSchema validates 24h time format", () => {
  assert.equal(hhmmSchema.parse("09:30"), "09:30");
  assert.equal(hhmmSchema.parse("23:59"), "23:59");
  assert.throws(() => hhmmSchema.parse("24:00"));
  assert.throws(() => hhmmSchema.parse("9:30"));
  assert.throws(() => hhmmSchema.parse("abc"));
});

test("signatureDataUrlSchema validates png base64 and 300,000 char cap", () => {
  const valid = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  assert.equal(signatureDataUrlSchema.parse(valid), valid);
  assert.throws(() => signatureDataUrlSchema.parse("data:image/jpeg;base64,..."));
  assert.throws(() => signatureDataUrlSchema.parse("data:image/png;base64," + "a".repeat(300_001)));
});

test("Service DTO mappers round-trip extendedDetails correctly", () => {
  const row = {
    id: "s-1",
    title: "Exam",
    description: "Dental Exam",
    durationMinutes: 45,
    category: "General",
    image: "/img.png",
    overview: "Overview text",
    procedure: "Procedure text",
    benefits: "Benefits text",
    aftercare: "Aftercare text",
  };

  const dto = toServiceDTO(row);
  assert.deepEqual(dto.extendedDetails, {
    overview: "Overview text",
    procedure: "Procedure text",
    benefits: "Benefits text",
    aftercare: "Aftercare text",
  });

  const flattened = fromServiceInput(dto);
  assert.equal(flattened.overview, "Overview text");
  assert.equal(flattened.procedure, "Procedure text");
  assert.equal(flattened.benefits, "Benefits text");
  assert.equal(flattened.aftercare, "Aftercare text");
});

test("Intake Form DTO mappers map insuranceScaffold to/from flat columns", () => {
  const row = {
    patientEmail: "test@example.com",
    phone: "+201012345678",
    emergencyContact: "Emergency Name",
    noChangesVerified: true,
    insuranceEnabled: false,
    insuranceProvider: "AXA Egypt",
    insuranceMemberId: "AXA-12345",
    conditions: ["Hypertension"],
    allergies: ["Penicillin"],
    medications: "None",
    consentSigned: true,
    signatureDataUrl: "data:image/png;base64,...",
    signedByName: "Test User",
    updatedAt: new Date("2026-03-01T10:00:00.000Z"),
  };

  const dto = toIntakeDTO(row);
  assert.equal(dto.insuranceScaffold.providerPlaceholder, "AXA Egypt");
  assert.equal(dto.insuranceScaffold.memberIdPlaceholder, "AXA-12345");
  assert.equal(dto.insuranceScaffold.enabled, false);

  const flatInput = fromIntakeInput(dto);
  assert.equal(flatInput.insuranceProvider, "AXA Egypt");
  assert.equal(flatInput.insuranceMemberId, "AXA-12345");
  assert.equal(flatInput.insuranceEnabled, false);
});

test("DTO mappers convert null to undefined for optional fields", () => {
  const apptRow = {
    id: "a-1",
    serviceId: "s-1",
    doctorId: "d-1",
    date: "2026-10-30",
    time: "10:00",
    patientName: "Patient Name",
    email: "p@example.com",
    phone: "+201000000000",
    status: "confirmed",
    note: null,
    attendanceConfirmed: null,
    calendarSynced: null,
    googleEventId: null,
    reasonCategory: null,
  };
  const apptDto = toAppointmentDTO(apptRow);
  assert.equal(apptDto.note, undefined);
  assert.equal(apptDto.googleEventId, undefined);
  assert.equal(apptDto.reasonCategory, undefined);
  assert.equal(apptDto.attendanceConfirmed, false);

  const invRow = {
    id: "inv-1",
    patientEmail: "p@example.com",
    issuedDate: "2026-10-25",
    doctorId: "d-1",
    totalFeeEgp: 1000,
    paidAmountEgp: 0,
    balanceEgp: 1000,
    status: "balance_due",
    nextInstallmentDate: null,
    paymentMethod: null,
    receiptNumber: null,
    paidAt: null,
    items: [{ id: "item-1", procedure: "Consult", tooth: null, feeEgp: 1000 }],
  };
  const invDto = toInvoiceDTO(invRow);
  assert.equal(invDto.nextInstallmentDate, undefined);
  assert.equal(invDto.paymentMethod, undefined);
  assert.equal(invDto.receiptNumber, undefined);
  assert.equal(invDto.paidAt, undefined);
  assert.equal(invDto.items[0].tooth, undefined);
});

test("Service DTO mappers round-trip bilingual fields and defaultLocale", () => {
  const row = {
    id: "s-bilingual",
    title: "Whitening",
    titleAr: "تبييض الأسنان",
    description: "Safe whitening",
    descriptionAr: "تبييض آمن للأسنان",
    defaultLocale: "bilingual",
    durationMinutes: 45,
    category: "Cosmetic Dentistry",
    image: "/img.png",
    overview: "EN overview",
    procedure: "EN procedure",
    benefits: "EN benefits",
    aftercare: "EN aftercare",
    overviewAr: "نظرة عامة",
    procedureAr: "الإجراء",
    benefitsAr: "الفوائد",
    aftercareAr: "العناية اللاحقة",
  };

  const dto = toServiceDTO(row);
  assert.equal(dto.titleAr, "تبييض الأسنان");
  assert.equal(dto.descriptionAr, "تبييض آمن للأسنان");
  assert.equal(dto.defaultLocale, "bilingual");
  assert.deepEqual(dto.extendedDetailsAr, {
    overview: "نظرة عامة",
    procedure: "الإجراء",
    benefits: "الفوائد",
    aftercare: "العناية اللاحقة",
  });

  const flattened = fromServiceInput(dto);
  assert.equal(flattened.titleAr, "تبييض الأسنان");
  assert.equal(flattened.defaultLocale, "bilingual");
  assert.equal(flattened.overviewAr, "نظرة عامة");
  assert.equal(flattened.aftercareAr, "العناية اللاحقة");

  const arabicOnly = createServiceSchema.parse({
    titleAr: "خدمة عربية فقط",
    descriptionAr: "وصف عربي فقط",
    defaultLocale: "ar",
    durationMinutes: 30,
    image: "/img.png",
  });
  assert.equal(arabicOnly.defaultLocale, "ar");
  assert.equal(arabicOnly.titleAr, "خدمة عربية فقط");
});

test("toDoctorDTO maps workingHours and strips null startTime/endTime overrides", () => {
  const dto = toDoctorDTO({
    id: "doctor-3",
    name: "Dr. Nour Samir",
    specialty: "Orthodontics",
    bio: "Bio",
    services: [{ serviceId: "service-3" }],
    workingHours: [
      { dayOfWeek: 0, isOff: false, startTime: "09:00", endTime: "14:30" },
      { dayOfWeek: 2, isOff: true, startTime: null, endTime: null },
    ],
  });
  assert.deepEqual(dto.serviceIds, ["service-3"]);
  assert.deepEqual(dto.workingHours, [
    { dayOfWeek: 0, isOff: false, startTime: "09:00", endTime: "14:30" },
    { dayOfWeek: 2, isOff: true },
  ]);
});

test("Stage C schemas validate teeth, treatment plans, care summaries, invoices, and transitions", () => {
  // Single tooth vs array
  const singleTooth = upsertTeethSchema.parse({
    toothNumber: 36,
    status: "urgent",
    condition: "Deep caries",
    proposedTreatment: "Root canal",
    phaseOrder: 1,
  });
  assert.equal(singleTooth.length, 1);
  assert.equal(singleTooth[0].toothNumber, 36);
  assert.throws(() =>
    upsertTeethSchema.parse({
      toothNumber: 99,
      status: "urgent",
      condition: "Invalid FDI",
      proposedTreatment: "None",
    })
  );

  // Plan phases
  const plan = upsertTreatmentPlanSchema.parse({
    phases: [
      {
        order: 1,
        priority: "urgent",
        title: "Endodontics",
        description: "Root canal therapy",
        toothNumber: 36,
        serviceId: "service-6",
        durationMinutes: 45,
        totalFeeEgp: 3200,
        outOfPocketEgp: 3200,
      },
    ],
  });
  assert.equal(plan.phases.length, 1);

  // Care summary
  const care = createVisitCareSchema.parse({
    appointmentId: "appt-1",
    whatWasDone: "Completed RCT",
    postOpInstructions: ["Avoid hard foods"],
    prescriptions: [
      {
        medication: "Ibuprofen",
        dosage: "400mg",
        frequency: "Every 8h",
        durationDays: 3,
        instructions: "After food",
      },
    ],
  });
  assert.equal(care.prescriptions.length, 1);

  // Invoice + patch
  const inv = createInvoiceSchema.parse({
    patientEmail: "Mariam.A@Example.com",
    items: [{ procedure: "Crown", tooth: "#36", feeEgp: 4500 }],
  });
  assert.equal(inv.patientEmail, "mariam.a@example.com");
  assert.throws(() =>
    createInvoiceSchema.parse({
      patientEmail: "mariam.a@example.com",
      items: [],
    })
  );
  assert.deepEqual(patchInvoiceSchema.parse({ action: "record_payment", paymentMethod: "cash" }), {
    action: "record_payment",
    paymentMethod: "cash",
  });
  assert.deepEqual(patchInvoiceSchema.parse({ action: "void" }), { action: "void" });
  assert.throws(() => patchInvoiceSchema.parse({ action: "record_payment", paymentMethod: "apple_pay" }));

  // Role transition schemas
  assert.equal(doctorStatusTransitionSchema.parse({ nextStatus: "in_progress" }).nextStatus, "in_progress");
  assert.throws(() => doctorStatusTransitionSchema.parse({ nextStatus: "checked_in" }));
  assert.equal(
    receptionistStatusTransitionSchema.parse({ nextStatus: "checked_in" }).nextStatus,
    "checked_in"
  );
  assert.throws(() => receptionistStatusTransitionSchema.parse({ nextStatus: "completed" }));
});

test("Stage C DTO mappers map lifecycle timestamps, care appointmentId, and invoice voidedAt/phase links", () => {
  const appt = toAppointmentDTO({
    id: "a-2",
    serviceId: "s-1",
    doctorId: "d-1",
    date: "2026-11-18",
    time: "11:00",
    patientName: "Mariam",
    email: "mariam@example.com",
    phone: "+201000000000",
    status: "completed",
    checkedInAt: new Date("2026-11-18T08:50:00.000Z"),
    startedAt: new Date("2026-11-18T09:00:00.000Z"),
    completedAt: new Date("2026-11-18T09:45:00.000Z"),
  });
  assert.equal(appt.status, "completed");
  assert.equal(appt.checkedInAt, "2026-11-18T08:50:00.000Z");
  assert.equal(appt.startedAt, "2026-11-18T09:00:00.000Z");
  assert.equal(appt.completedAt, "2026-11-18T09:45:00.000Z");

  const care = toCareSummaryDTO({
    id: "c-1",
    patientEmail: "mariam@example.com",
    appointmentId: "a-2",
    visitDate: "2026-11-18",
    doctorId: "d-1",
    serviceId: "s-1",
    whatWasDone: "Done",
    postOpInstructions: [],
    prescriptions: [],
  });
  assert.equal(care.appointmentId, "a-2");

  const inv = toInvoiceDTO({
    id: "inv-void",
    patientEmail: "mariam@example.com",
    appointmentId: "a-2",
    issuedDate: "2026-11-18",
    doctorId: "d-1",
    totalFeeEgp: 500,
    paidAmountEgp: 0,
    balanceEgp: 500,
    status: "void",
    voidedAt: new Date("2026-11-18T10:00:00.000Z"),
    items: [{ id: "li-1", treatmentPhaseId: "ph-1", procedure: "Consult", tooth: null, feeEgp: 500 }],
  });
  assert.equal(inv.appointmentId, "a-2");
  assert.equal(inv.status, "void");
  assert.equal(inv.voidedAt, "2026-11-18T10:00:00.000Z");
  assert.equal(inv.items[0].treatmentPhaseId, "ph-1");
});

test("workingHoursBodySchema rejects arrays exceeding 7 days", () => {
  const sevenDays = Array.from({ length: 7 }, (_, dayOfWeek) => ({
    dayOfWeek,
    isClosed: false,
    startTime: "09:00",
    endTime: "17:00",
  }));
  assert.equal(workingHoursBodySchema.parse(sevenDays).length, 7);
  assert.equal(workingHoursBodySchema.parse({ workingHours: sevenDays }).length, 7);

  const eightDays = [...sevenDays, { dayOfWeek: 0, isClosed: true, startTime: "09:00", endTime: "17:00" }];
  assert.throws(() => workingHoursBodySchema.parse(eightDays));
  assert.throws(() => workingHoursBodySchema.parse({ workingHours: eightDays }));
});

test("payInvoiceSchema restricts patient checkout to card and mobile_wallet", () => {
  assert.deepEqual(payInvoiceSchema.parse({ invoiceId: "inv-1" }), {
    invoiceId: "inv-1",
    paymentMethod: "card",
  });
  assert.deepEqual(payInvoiceSchema.parse({ invoiceId: "inv-1", paymentMethod: "mobile_wallet" }), {
    invoiceId: "inv-1",
    paymentMethod: "mobile_wallet",
  });
  for (const forbidden of ["cash", "insurance", "fawry", "apple_pay", "other"]) {
    assert.throws(() => payInvoiceSchema.parse({ invoiceId: "inv-1", paymentMethod: forbidden }));
  }
});

test("shared param, query, pagination, and upload/demo route schemas validate bounds", () => {
  assert.equal(idParamSchema.parse("  appt-123  "), "appt-123");
  assert.throws(() => idParamSchema.parse("   "));
  assert.throws(() => idParamSchema.parse("a".repeat(121)));

  assert.deepEqual(patientIdQuerySchema.parse({ patientId: "guest-appt-1" }), {
    patientId: "guest-appt-1",
  });
  assert.throws(() => patientIdQuerySchema.parse({ patientId: "user@example.com" }));
  assert.throws(() => patientIdQuerySchema.parse({ patientId: "" }));

  assert.deepEqual(emailQuerySchema.parse({ email: "  Alice@Example.com " }), {
    email: "alice@example.com",
  });
  assert.equal(emailQuerySchema.parse({}).email, undefined);

  assert.deepEqual(paginationQuerySchema.parse({ limit: "50", cursor: "cur-1" }), {
    limit: 50,
    cursor: "cur-1",
  });
  assert.deepEqual(paginationQuerySchema.parse({ limit: "", cursor: "" }), {
    limit: undefined,
    cursor: undefined,
  });
  assert.throws(() => paginationQuerySchema.parse({ limit: "0" }));
  assert.throws(() => paginationQuerySchema.parse({ limit: "201" }));
  assert.throws(() => paginationQuerySchema.parse({ limit: "abc" }));

  assert.deepEqual(uploadMetaSchema.parse({}), {
    category: "medical_history",
  });
  assert.deepEqual(uploadMetaSchema.parse({ category: "lab_report", notes: "  x-ray  " }), {
    category: "lab_report",
    notes: "x-ray",
  });
  assert.deepEqual(uploadFieldsSchema.parse({ fileSize: 1024 }), {
    folder: "doctors",
    fileSize: 1024,
  });
  assert.equal(deleteImageSchema.parse({ url: "/api/uploads/image/doctors/a.webp" }).url, "/api/uploads/image/doctors/a.webp");
  assert.deepEqual(demoLoginSchema.parse({ role: "doctor" }), { role: "doctor" });
  assert.throws(() => demoLoginSchema.parse({ role: "superuser" }));
});
