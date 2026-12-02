import type { AppointmentStatus } from "@/lib/appointment-transitions";

export type { AppointmentStatus };

export const ROLES = ["admin", "doctor", "receptionist", "patient"] as const;
export type Role = (typeof ROLES)[number];
/** @deprecated Use Role */
export type AccountRole = Role;

export const ACCOUNT_STATUSES = ["active", "inactive"] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const INVOICE_STATUSES = ["balance_due", "paid", "void"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const DESK_PAYMENT_METHODS = ["cash", "card", "other"] as const;
export type DeskPaymentMethod = (typeof DESK_PAYMENT_METHODS)[number];

export const PATIENT_ONLINE_PAYMENT_METHODS = ["card", "mobile_wallet"] as const;
export type PatientOnlinePaymentMethod = (typeof PATIENT_ONLINE_PAYMENT_METHODS)[number];

export const PAYMENT_METHODS = [
  "card",
  "cash",
  "other",
  "fawry",
  "insurance",
  "apple_pay",
  "google_pay",
  "mobile_wallet",
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const VISIT_REASON_CATEGORIES = [
  "new-exam",
  "emergency",
  "cleaning",
  "follow-up",
  "checkup",
] as const;
export type VisitReasonCategory = (typeof VISIT_REASON_CATEGORIES)[number];

export type ServiceLanguageMode = "bilingual" | "en" | "ar";

export type ServiceExtendedDetails = {
  overview: string;
  procedure: string;
  benefits: string;
  aftercare: string;
};

export type Service = {
  id: string;
  title: string;
  titleAr?: string;
  description: string;
  descriptionAr?: string;
  defaultLocale?: ServiceLanguageMode;
  durationMinutes: number;
  category: string;
  image: string;
  extendedDetails?: ServiceExtendedDetails;
  extendedDetailsAr?: ServiceExtendedDetails;
};

export const SERVICE_CATEGORIES = Object.freeze([
  Object.freeze({ value: "Preventive Care", en: "Preventive Care", ar: "رعاية وقائية" }),
  Object.freeze({ value: "Restorative Dentistry", en: "Restorative Dentistry", ar: "طب الأسنان الترميمي" }),
  Object.freeze({ value: "Cosmetic Dentistry", en: "Cosmetic Dentistry", ar: "طب الأسنان التجميلي" }),
  Object.freeze({ value: "Orthodontics", en: "Orthodontics", ar: "تقويم الأسنان" }),
  Object.freeze({ value: "Pediatric Dentistry", en: "Pediatric Dentistry", ar: "طب أسنان الأطفال" }),
  Object.freeze({ value: "Oral Surgery & Endodontics", en: "Oral Surgery & Endodontics", ar: "جراحة الفم وعلاج الجذور" }),
  Object.freeze({ value: "General Dental Care", en: "General Dental Care", ar: "رعاية الأسنان العامة" }),
]);

export type DoctorWorkingHour = {
  dayOfWeek: number;
  isOff: boolean;
  startTime?: string;
  endTime?: string;
};

export type Doctor = {
  id: string;
  userId?: string | null;
  name: string;
  specialty: string;
  bio: string;
  image?: string;
  credentials?: string;
  experienceBadge?: string;
  experienceSummary?: string;
  languages?: string;
  comfortFocus?: string;
  serviceIds: readonly string[];
  workingHours?: readonly DoctorWorkingHour[];
};

export type VisitReasonCategoryOption = {
  id: VisitReasonCategory;
  serviceId: string;
  durationMinutes: number;
  labelEn: string;
  labelAr: string;
  descEn: string;
  descAr: string;
};

export type PatientIntakeForm = {
  patientEmail: string;
  phone: string;
  emergencyContact: string;
  noChangesVerified: boolean;
  insuranceScaffold: {
    enabled: boolean;
    providerPlaceholder: string;
    memberIdPlaceholder: string;
    provider?: string;
    memberId?: string;
  };
  conditions: readonly string[];
  allergies: readonly string[];
  medications: string;
  receptionistNotes?: string;
  receptionConfirmed?: boolean;
  receptionConfirmedAt?: string;
  receptionConfirmedByName?: string;
  lastUpdatedByRole?: "patient" | "receptionist" | "admin";
  lastUpdatedByName?: string;
  consentSigned: boolean;
  signatureDataUrl?: string;
  signedByName?: string;
  updatedAt?: string;
};

export type ToothStatus = "healthy" | "urgent" | "restorative" | "elective" | "treated";

export type ToothRecord = {
  toothNumber: number; // FDI numbering e.g. 16, 11, 21, 26, 36, 46
  label: string;
  status: ToothStatus;
  condition: string;
  proposedTreatment: string;
  phaseOrder?: 1 | 2 | 3;
  xrayNote?: string;
};

export type TreatmentPhase = {
  id: string;
  order: 1 | 2 | 3;
  priority: "urgent" | "restorative" | "elective";
  title: string;
  description: string;
  toothNumber?: number;
  serviceId: string;
  durationMinutes: number;
  totalFeeEgp: number;
  insuranceScaffoldNote: string;
  outOfPocketEgp: number;
  scheduledAppointmentId?: string;
};

export type TreatmentPlan = {
  id: string;
  patientEmail: string;
  doctorId: string;
  createdAt: string;
  status: "proposed" | "approved";
  signatureDataUrl?: string;
  signedByName?: string;
  approvedAt?: string;
  teeth: readonly ToothRecord[];
  phases: readonly TreatmentPhase[];
};

export type PrescriptionItem = {
  id: string;
  medication: string;
  dosage: string;
  frequency: string;
  durationDays: number;
  instructions: string;
};

export type VisitCareSummary = {
  id: string;
  patientEmail: string;
  appointmentId?: string;
  visitDate: string;
  doctorId: string;
  serviceId: string;
  whatWasDone: string;
  postOpInstructions: readonly string[];
  prescriptions: readonly PrescriptionItem[];
};

export type InvoiceLineItem = {
  id: string;
  treatmentPhaseId?: string;
  procedure: string;
  tooth?: string;
  feeEgp: number;
};

export type PatientInvoice = {
  id: string;
  patientEmail: string;
  appointmentId?: string;
  issuedDate: string;
  doctorId: string;
  items: readonly InvoiceLineItem[];
  totalFeeEgp: number;
  paidAmountEgp: number;
  balanceEgp: number;
  status: InvoiceStatus;
  nextInstallmentDate?: string;
  paymentMethod?: PaymentMethod;
  receiptNumber?: string;
  paidAt?: string;
  voidedAt?: string;
};

export type Appointment = {
  id: string;
  serviceId: string;
  doctorId: string;
  date: string;
  time: string;
  durationMinutes?: number;
  patientName: string;
  email: string;
  phone: string;
  status: AppointmentStatus;
  note?: string;
  attendanceConfirmed?: boolean;
  checkedInAt?: string;
  startedAt?: string;
  completedAt?: string;
  calendarSynced?: boolean;
  googleEventId?: string;
  reasonCategory?: VisitReasonCategory;
};

export type BookingDetails = Omit<Appointment, "id" | "status">;

export type Account = {
  id: string;
  doctorId?: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  status: AccountStatus;
  allowMedicalHistoryEdit?: boolean;
  specialty?: string;
  bio?: string;
  image?: string;
  credentials?: string;
  experienceBadge?: string;
  experienceSummary?: string;
  languages?: string;
  comfortFocus?: string;
  serviceIds?: readonly string[];
  createdAt: string;
};

export type ClinicWorkingHoursDTO = {
  dayOfWeek: number;
  isClosed: boolean;
  startTime?: string;
  endTime?: string;
  slotIntervalMinutes?: number;
};

export type HistoryPageOptions = { limit?: number; cursor?: string };

export type HistoryPage<T> = { items: T[]; nextCursor: string | null };

export type DoctorChartHistoryOptions = {
  limit?: number;
  appointmentsCursor?: string;
  careSummariesCursor?: string;
};

export type DoctorChartHistoryCursors = {
  nextAppointmentsCursor: string | null;
  nextCareSummariesCursor: string | null;
};

// FDI 32-teeth catalog generator
export const fdiToothLabels: Record<number, string> = {
  18: "Upper Right 3rd Molar (Wisdom)",
  17: "Upper Right 2nd Molar",
  16: "Upper Right 1st Molar",
  15: "Upper Right 2nd Premolar",
  14: "Upper Right 1st Premolar",
  13: "Upper Right Canine",
  12: "Upper Right Lateral Incisor",
  11: "Upper Right Central Incisor",
  21: "Upper Left Central Incisor",
  22: "Upper Left Lateral Incisor",
  23: "Upper Left Canine",
  24: "Upper Left 1st Premolar",
  25: "Upper Left 2nd Premolar",
  26: "Upper Left 1st Molar",
  27: "Upper Left 2nd Molar",
  28: "Upper Left 3rd Molar (Wisdom)",
  38: "Lower Left 3rd Molar (Wisdom)",
  37: "Lower Left 2nd Molar",
  36: "Lower Left 1st Molar",
  35: "Lower Left 2nd Premolar",
  34: "Lower Left 1st Premolar",
  33: "Lower Left Canine",
  32: "Lower Left Lateral Incisor",
  31: "Lower Left Central Incisor",
  41: "Lower Right Central Incisor",
  42: "Lower Right Lateral Incisor",
  43: "Lower Right Canine",
  44: "Lower Right 1st Premolar",
  45: "Lower Right 2nd Premolar",
  46: "Lower Right 1st Molar",
  47: "Lower Right 2nd Molar",
  48: "Lower Right 3rd Molar (Wisdom)",
};

export const fdiToothNumbers: readonly number[] = Object.freeze([
  // Upper arch: 18 down to 11, then 21 up to 28
  18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28,
  // Lower arch: 48 down to 41, then 31 up to 38
  48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38,
]);

export const DEFAULT_SERVICE_IMAGE =
  "https://images.unsplash.com/photo-1629909613654-28e377c37b09?auto=format&fit=crop&w=800&q=80";

export const SERVICE_IMAGE_PRESETS = Object.freeze([
  Object.freeze({
    labelEn: "Consultation Suite",
    labelAr: "غرفة الفحص والاستشارة",
    url: "https://images.unsplash.com/photo-1629909613654-28e377c37b09?auto=format&fit=crop&w=800&q=80",
  }),
  Object.freeze({
    labelEn: "Restorative Studio",
    labelAr: "عيادة الترميم والزراعة",
    url: "https://images.unsplash.com/photo-1588776814546-1ffcf47267a5?auto=format&fit=crop&w=800&q=80",
  }),
  Object.freeze({
    labelEn: "Cosmetic & Smile Care",
    labelAr: "العناية التجميلية بالابتسامة",
    url: "https://images.unsplash.com/photo-1606811841689-23dfddce3e95?auto=format&fit=crop&w=800&q=80",
  }),
  Object.freeze({
    labelEn: "Orthodontic Precision",
    labelAr: "تقويم الأسنان الدقيق",
    url: "https://images.unsplash.com/photo-1598256989800-fe5f95da9787?auto=format&fit=crop&w=800&q=80",
  }),
  Object.freeze({
    labelEn: "Digital Diagnostics",
    labelAr: "التشخيص والأشعة الرقمية",
    url: "https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=800&q=80",
  }),
  Object.freeze({
    labelEn: "Hygiene & Gum Care",
    labelAr: "العناية باللثة والنظافة",
    url: "https://images.unsplash.com/photo-1609840114035-3c981b782dfe?auto=format&fit=crop&w=800&q=80",
  }),
]);

export const DOCTOR_IMAGE_PRESETS = Object.freeze([
  Object.freeze({
    labelEn: "Studio Portrait — Layla",
    labelAr: "صورة استوديو — ليلى",
    url: "/images/demo/doctor.jpg",
  }),
  Object.freeze({
    labelEn: "Studio Portrait — Omar",
    labelAr: "صورة استوديو — عمر",
    url: "/images/demo/doctor-omar.jpg",
  }),
  Object.freeze({
    labelEn: "Studio Portrait — Nour",
    labelAr: "صورة استوديو — نور",
    url: "/images/demo/doctor-nour.jpg",
  }),
  Object.freeze({
    labelEn: "Studio Portrait — Adam",
    labelAr: "صورة استوديو — آدم",
    url: "/images/demo/doctor-adam.jpg",
  }),
]);

export const visitReasonCategories: readonly VisitReasonCategoryOption[] = Object.freeze([
  Object.freeze({
    id: "new-exam" as const,
    serviceId: "service-1",
    durationMinutes: 30,
    labelEn: "New Patient Exam & Routine Check",
    labelAr: "فحص مريض جديد وكشف دوري",
    descEn: "Comprehensive oral examination, digital charting, and consultation.",
    descAr: "فحص شامل لصحة الفم والأسنان مع استشارة الخطة العلاجية.",
  }),
  Object.freeze({
    id: "emergency" as const,
    serviceId: "service-6",
    durationMinutes: 45,
    labelEn: "Toothache / Urgent Dental Issue",
    labelAr: "ألم أسنان / حالة طارئة عاجلة",
    descEn: "Immediate evaluation and pain-relief triage for acute discomfort.",
    descAr: "تقييم عاجل وتسكين فوري للآلام الحادة والالتهابات.",
  }),
  Object.freeze({
    id: "cleaning" as const,
    serviceId: "service-5",
    durationMinutes: 45,
    labelEn: "Routine Cleaning & Hygiene",
    labelAr: "تنظيف الأسنان والعناية باللثة",
    descEn: "Ultrasonic scaling, plaque removal, and preventive gum health.",
    descAr: "إزالة الجير بالموجات فوق الصوتية وتلميع الأسنان وحماية اللثة.",
  }),
  Object.freeze({
    id: "follow-up" as const,
    serviceId: "service-8",
    durationMinutes: 45,
    labelEn: "Follow-up & Restorative Check",
    labelAr: "متابعة علاجية وفحص حشوات",
    descEn: "Post-treatment review, healing progress, and filling checks.",
    descAr: "متابعة ما بعد العلاج والاطمئنان على التئام الأنسجة والحشوات.",
  }),
]);

export function buildFdiTeeth(overrides: Record<number, Partial<ToothRecord>> = {}): readonly ToothRecord[] {
  return Object.freeze(fdiToothNumbers.map((num) => {
    const defaultRecord: ToothRecord = {
      toothNumber: num,
      label: fdiToothLabels[num] || `Tooth #${num}`,
      status: "healthy",
      condition: "Sound natural enamel and healthy gingival margin",
      proposedTreatment: "Routine preventive hygiene & monitoring",
    };
    const custom = overrides[num];
    return Object.freeze(custom ? { ...defaultRecord, ...custom } : defaultRecord);
  }));
}
