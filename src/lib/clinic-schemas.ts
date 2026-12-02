import { z } from "zod";
import { APPOINTMENT_STATUSES } from "@/lib/appointment-transitions";
import { isValidIsoCalendarDate } from "@/lib/clinic-time";
import {
  ACCOUNT_STATUSES,
  DESK_PAYMENT_METHODS,
  INVOICE_STATUSES,
  PATIENT_ONLINE_PAYMENT_METHODS,
  PAYMENT_METHODS,
  ROLES,
  VISIT_REASON_CATEGORIES,
  fdiToothNumbers,
} from "@/data/clinic-contracts";
import {
  MAX_COMPRESSED_UPLOAD_BYTES,
  PATIENT_FILE_CATEGORIES,
  UPLOAD_FOLDERS,
} from "@/lib/upload-validation";

// ==========================================
// 1. Shared Primitives
// ==========================================

const FDI_TOOTH_SET = new Set<number>(fdiToothNumbers);

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format, expected YYYY-MM-DD")
  .refine(isValidIsoCalendarDate, "Invalid calendar date");

export const hhmmSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Invalid time format, expected HH:MM");

export const emailSchema = z.string().trim().toLowerCase().email().max(254);

export function parseEmailParam(rawParam: string): string {
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawParam);
  } catch {
    throw new z.ZodError([
      {
        code: z.ZodIssueCode.custom,
        path: ["email"],
        message: "Invalid encoded email parameter",
      },
    ]);
  }
  return emailSchema.parse(decoded);
}

export const nameSchema = z.string().trim().min(1).max(120);

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^[+0-9 ()-]{6,24}$/, "Invalid phone number format");

export const noteSchema = z.string().max(1000).optional();

export const signatureDataUrlSchema = z
  .string()
  .max(300_000, "Signature data URL exceeds 300,000 characters")
  .refine(
    (val) => val.startsWith("data:image/png;base64,"),
    "Signature must be a base64 png data URL"
  );

export const stringArraySchema = z.array(z.string().trim().max(200)).max(50);

export const idParamSchema = z.string().trim().min(1).max(120);

export const patientIdQuerySchema = z.object({
  patientId: z
    .string()
    .trim()
    .min(1)
    .max(128)
    .refine((val) => !val.includes("@"), "Invalid patientId"),
});

export const emailQuerySchema = z.object({
  email: emailSchema.optional(),
});

export const paginationQuerySchema = z.object({
  limit: z.preprocess(
    (v) => (v === "" || v === null ? undefined : v),
    z.coerce.number().int().min(1).max(200).optional()
  ),
  cursor: z.preprocess(
    (v) => (typeof v === "string" && !v.trim() ? undefined : v),
    z.string().trim().min(1).max(120).optional()
  ),
});

export const deskPaymentMethodSchema = z.enum(DESK_PAYMENT_METHODS);

export const patientOnlinePaymentMethodSchema = z.enum(PATIENT_ONLINE_PAYMENT_METHODS);

export const paymentMethodSchema = z.enum(PAYMENT_METHODS);

export const fdiToothNumberSchema = z
  .number()
  .int()
  .refine((n) => FDI_TOOTH_SET.has(n), "Invalid FDI tooth number");

export const toothStatusSchema = z.enum([
  "healthy",
  "urgent",
  "restorative",
  "elective",
  "treated",
]);

// ==========================================
// 2. Request Schemas
// ==========================================

const doctorProfileFieldsShape = {
  image: z.string().trim().max(1000).nullish(),
  credentials: z.string().trim().max(300).nullish(),
  experienceBadge: z.string().trim().max(60).nullish(),
  experienceSummary: z.string().trim().max(300).nullish(),
  languages: z.string().trim().max(200).nullish(),
  comfortFocus: z.string().trim().max(1000).nullish(),
};

export const createAccountSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: z.string().min(8).optional(),
  phone: phoneSchema.optional(),
  role: z.enum(ROLES),
  specialty: z.string().trim().max(120).optional(),
  bio: z.string().max(2000).optional(),
  ...doctorProfileFieldsShape,
  serviceIds: stringArraySchema.optional(),
  status: z.enum(ACCOUNT_STATUSES).optional(),
});

export const updateAccountSchema = z.object({
  name: nameSchema.optional(),
  phone: z.string().trim().max(30).nullish(),
  status: z.enum(ACCOUNT_STATUSES).optional(),
  password: z.string().min(8).optional(),
  allowMedicalHistoryEdit: z.boolean().optional(),
});

export const updateDoctorSchema = z.object({
  name: nameSchema.optional(),
  specialty: z.string().trim().max(120).optional(),
  bio: z.string().max(2000).optional(),
  ...doctorProfileFieldsShape,
  serviceIds: stringArraySchema.optional(),
  status: z.enum(ACCOUNT_STATUSES).optional(),
});

export const serviceLanguageModeSchema = z.enum(["bilingual", "en", "ar"]);

const extendedDetailsInputSchema = z.object({
  overview: z.string().max(2000).nullish(),
  procedure: z.string().max(2000).nullish(),
  benefits: z.string().max(2000).nullish(),
  aftercare: z.string().max(2000).nullish(),
});

const baseServiceSchema = z.object({
  title: z.string().trim().max(120).optional(),
  titleAr: z.string().trim().max(120).nullish(),
  description: z.string().trim().max(1000).optional(),
  descriptionAr: z.string().trim().max(1000).nullish(),
  defaultLocale: serviceLanguageModeSchema.optional(),
  durationMinutes: z.number().int().min(15).max(180).default(45),
  category: z.string().trim().max(100).default("Preventive Care"),
  image: z.string().trim().min(1).max(1000),
  extendedDetails: extendedDetailsInputSchema.nullish(),
  extendedDetailsAr: extendedDetailsInputSchema.nullish(),
  overview: z.string().max(2000).nullish(),
  overviewAr: z.string().max(2000).nullish(),
  procedure: z.string().max(2000).nullish(),
  procedureAr: z.string().max(2000).nullish(),
  benefits: z.string().max(2000).nullish(),
  benefitsAr: z.string().max(2000).nullish(),
  aftercare: z.string().max(2000).nullish(),
  aftercareAr: z.string().max(2000).nullish(),
});

export const createServiceSchema = baseServiceSchema.superRefine((data, ctx) => {
  const mode = data.defaultLocale ?? "bilingual";
  if (mode === "ar") {
    if (!data.titleAr?.trim() && !data.title?.trim()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["titleAr"], message: "Arabic title is required" });
    }
    if (!data.descriptionAr?.trim() && !data.description?.trim()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["descriptionAr"], message: "Arabic description is required" });
    }
    return;
  }
  if (!data.title?.trim()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["title"], message: "Title is required" });
  }
  if (!data.description?.trim()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["description"], message: "Description is required" });
  }
});

export const updateServiceSchema = baseServiceSchema.partial();

export const workingHourItemSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    isClosed: z.boolean(),
    startTime: hhmmSchema,
    endTime: hhmmSchema,
    slotIntervalMinutes: z.number().int().min(5).max(120).optional(),
  })
  .refine(
    (data) => {
      if (data.isClosed) return true;
      return data.startTime < data.endTime;
    },
    {
      message: "startTime must be before endTime",
      path: ["endTime"],
    }
  );

export const workingHoursBodySchema = z.union([
  z.array(workingHourItemSchema).max(7),
  z
    .object({
      workingHours: z.array(workingHourItemSchema).max(7),
    })
    .transform((val) => val.workingHours),
]);

export const getAppointmentsQuerySchema = z.object({
  email: emailSchema.optional(),
  doctorId: z.string().max(100).optional(),
  date: isoDateSchema.optional(),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
  status: z.enum(APPOINTMENT_STATUSES).optional(),
  scope: z.enum(["upcoming", "all"]).optional(),
});

export const bookAppointmentSchema = z.object({
  serviceId: z.string().min(1).max(100),
  doctorId: z.string().min(1).max(100),
  date: isoDateSchema,
  time: hhmmSchema,
  patientName: nameSchema,
  email: emailSchema.optional(),
  phone: phoneSchema,
  note: noteSchema,
  reasonCategory: z.enum(VISIT_REASON_CATEGORIES).optional(),
});

export const deskBookAppointmentSchema = bookAppointmentSchema.extend({
  email: emailSchema,
});

export const scheduleCheckupSchema = z.object({
  serviceId: z.string().min(1).max(100),
  doctorId: z.string().min(1).max(100).optional(),
  date: isoDateSchema,
  time: hhmmSchema,
  patientName: nameSchema,
  email: emailSchema,
  phone: phoneSchema,
  note: noteSchema,
});

export const patchAppointmentSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("cancel"),
  }),
  z.object({
    action: z.literal("reschedule"),
    date: isoDateSchema,
    time: hhmmSchema,
  }),
  z.object({
    action: z.literal("confirm_attendance"),
  }),
  z.object({
    action: z.literal("record_attended"),
  }),
]);

export const doctorStatusTransitionSchema = z.object({
  nextStatus: z.enum(["in_progress", "completed", "no_show"]),
});

export const receptionistStatusTransitionSchema = z.object({
  nextStatus: z.enum(["checked_in", "confirmed", "no_show", "cancelled"]),
});

export const toothInputSchema = z.object({
  toothNumber: fdiToothNumberSchema,
  status: toothStatusSchema,
  label: z.string().trim().min(1).max(120).optional(),
  condition: z.string().trim().min(1).max(500),
  proposedTreatment: z.string().trim().min(1).max(500),
  phaseOrder: z.union([z.literal(1), z.literal(2), z.literal(3)]).nullish(),
  xrayNote: z.string().trim().max(1000).nullish(),
});

const teethArraySchema = z
  .array(toothInputSchema)
  .min(1)
  .max(32)
  .refine(
    (items) => new Set(items.map((item) => item.toothNumber)).size === items.length,
    "Duplicate toothNumber in teeth payload"
  );

export const upsertTeethSchema = z.union([
  teethArraySchema,
  toothInputSchema.transform((item) => [item]),
  z.object({ teeth: teethArraySchema }).transform((val) => val.teeth),
]);

export const treatmentPhaseInputSchema = z.object({
  id: z.string().trim().min(1).max(100).optional(),
  order: z.number().int().min(1).max(3),
  priority: z.enum(["urgent", "restorative", "elective"]),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(2000),
  toothNumber: fdiToothNumberSchema.nullish(),
  serviceId: z.string().trim().min(1).max(100),
  durationMinutes: z.number().int().min(15).max(180).default(45),
  totalFeeEgp: z.number().int().min(0).max(1_000_000),
  outOfPocketEgp: z.number().int().min(0).max(1_000_000),
  insuranceScaffoldNote: z.string().trim().max(500).nullish(),
});

export const upsertTreatmentPlanSchema = z.object({
  phases: z.array(treatmentPhaseInputSchema).max(20),
});

export const prescriptionItemInputSchema = z.object({
  medication: z.string().trim().min(1).max(200),
  dosage: z.string().trim().min(1).max(120),
  frequency: z.string().trim().min(1).max(120),
  durationDays: z.number().int().min(1).max(365),
  instructions: z.string().trim().min(1).max(500),
});

export const createVisitCareSchema = z.object({
  appointmentId: z.string().trim().min(1).max(100),
  whatWasDone: z.string().trim().min(1).max(4000),
  postOpInstructions: z.array(z.string().trim().min(1).max(500)).max(30).default([]),
  prescriptions: z.array(prescriptionItemInputSchema).max(30).default([]),
});

export const invoiceLineItemInputSchema = z.object({
  treatmentPhaseId: z.string().trim().min(1).max(100).optional(),
  procedure: z.string().trim().min(1).max(200),
  tooth: z.string().trim().max(50).nullish(),
  feeEgp: z.number().int().min(0).max(1_000_000),
});

export const createInvoiceSchema = z.object({
  patientEmail: emailSchema,
  doctorId: z.string().trim().min(1).max(100).optional(),
  appointmentId: z.string().trim().min(1).max(100).optional(),
  issuedDate: isoDateSchema.optional(),
  nextInstallmentDate: z
    .union([isoDateSchema, z.literal("")])
    .nullish()
    .transform((v) => (v ? v : undefined)),
  items: z
    .array(invoiceLineItemInputSchema)
    .min(1)
    .max(50)
    .refine(
      (items) => items.reduce((sum, item) => sum + item.feeEgp, 0) > 0,
      "Invoice total must be greater than zero"
    ),
});

export const patchInvoiceSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("record_payment"),
    paymentMethod: deskPaymentMethodSchema,
  }),
  z.object({
    action: z.literal("void"),
  }),
]);

export const doctorOverviewQuerySchema = z.object({
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
});

export const receptionistPatientsQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
});

export const receptionistBillingQuerySchema = z.object({
  email: emailSchema.optional(),
  status: z.enum(INVOICE_STATUSES).optional(),
});

export const patientIntakeInputSchema = z.object({
  phone: z
    .string()
    .trim()
    .max(30)
    .refine((val) => !val || phoneSchema.safeParse(val).success, "Invalid phone number format")
    .optional()
    .default(""),
  emergencyContact: z.string().trim().max(120).optional().default(""),
  noChangesVerified: z.boolean().default(false),
  insuranceScaffold: z
    .object({
      enabled: z.boolean().default(false),
      providerPlaceholder: z.string().max(120).optional(),
      memberIdPlaceholder: z.string().max(120).optional(),
      provider: z.string().max(120).optional(),
      memberId: z.string().max(120).optional(),
    })
    .optional(),
  insuranceEnabled: z.boolean().optional(),
  insuranceProvider: z.string().max(120).optional(),
  insuranceMemberId: z.string().max(120).optional(),
  conditions: stringArraySchema.optional().default([]),
  allergies: stringArraySchema.optional().default([]),
  medications: z.string().max(1000).optional().default(""),
  consentSigned: z.boolean().default(false),
  signatureDataUrl: signatureDataUrlSchema.optional(),
  signedByName: nameSchema.optional(),
});

export const receptionistIntakeInputSchema = z
  .object({
    patientId: z.string().trim().min(1).max(128).optional(),
    appointmentId: z.string().trim().min(1).max(128).optional(),
    phone: z.string().trim().max(30).optional(),
    emergencyContact: z.string().trim().max(120).optional(),
    noChangesVerified: z.boolean().optional().default(false),
    insuranceEnabled: z.boolean().optional(),
    insuranceProvider: z.string().trim().max(120).optional(),
    insuranceMemberId: z.string().trim().max(120).optional(),
    conditions: stringArraySchema.optional().default([]),
    allergies: stringArraySchema.optional().default([]),
    medications: z.string().max(1000).optional().default(""),
    receptionistNotes: z.string().max(2000).optional().default(""),
    confirmStatus: z.enum(["pending", "confirmed"]),
  })
  .refine((data) => Boolean(data.patientId || data.appointmentId), {
    message: "patientId or appointmentId is required",
  });

export const approveTreatmentPlanSchema = z.object({
  action: z.literal("approve"),
  signatureDataUrl: signatureDataUrlSchema,
  signedByName: nameSchema,
});

export const payInvoiceSchema = z.object({
  invoiceId: idParamSchema,
  paymentMethod: patientOnlinePaymentMethodSchema.default("card"),
});

export const calendarSyncSchema = z.object({
  appointmentId: z.string().max(100).optional(),
  title: z.string().max(200).optional(),
  description: z.string().max(2000).optional(),
  date: isoDateSchema.optional(),
  time: hhmmSchema.optional(),
  durationMinutes: z.number().int().min(5).max(360).optional(),
  doctorName: z.string().max(120).optional(),
  location: z.string().max(300).optional(),
  startDateTime: z.string().optional(),
});

export const availabilityQuerySchema = z.object({
  serviceId: z.string().min(1).max(100),
  doctorId: z.string().min(1).max(100),
  date: isoDateSchema.optional(),
  extended: z.enum(["1", "true"]).optional(),
});

export const visitInfoSchema = z.object({
  locationTitle: z.string().trim().min(1).max(200),
  locationAddress: z.string().trim().min(1).max(400),
  mapQuery: z.string().trim().min(1).max(500),
  phonePrimary: z.string().trim().min(1).max(100),
  phoneWhatsapp: z.string().trim().min(1).max(100),
  hoursPrimary: z.string().trim().min(1).max(200),
  hoursSecondary: z.string().trim().min(1).max(200),
  hoursNote: z.string().trim().min(1).max(200),
  email: emailSchema,
  emergencyPhone: z.string().trim().min(1).max(120),
});

export const clinicSettingsSchema = z
  .object({
    attendanceConfirmWindowHours: z.number().int().min(0).max(168).optional(),
    insuranceSectionEnabled: z.boolean().optional(),
    visitInfo: visitInfoSchema.optional(),
  })
  .refine(
    (data) =>
      data.attendanceConfirmWindowHours !== undefined ||
      data.insuranceSectionEnabled !== undefined ||
      data.visitInfo !== undefined,
    { message: "At least one clinic setting field is required" }
  );

export const uploadMetaSchema = z.object({
  category: z.enum(PATIENT_FILE_CATEGORIES).default("medical_history"),
  notes: z.string().trim().max(500).optional(),
});

export const uploadFieldsSchema = z.object({
  folder: z.enum(UPLOAD_FOLDERS).default("doctors"),
  fileSize: z.number().int().positive().max(MAX_COMPRESSED_UPLOAD_BYTES),
});

export const deleteImageSchema = z.object({
  url: z.string().trim().min(1).max(1000),
});

export const demoLoginSchema = z.object({
  role: z.enum(ROLES),
});
