export { ClinicError, ClinicForbiddenError, type ClinicErrorCode } from "@/lib/clinic-errors";

export { minutes, type PatientAlertSummary } from "@/server/clinic-db/shared";

export {
  checkDatabaseHealth,
  getClinicWorkingHours,
  updateClinicWorkingHours,
  getClinicSettings,
  updateClinicSettings,
  getServices,
  createService,
  updateService,
  getDoctors,
  updateDoctor,
  getAccounts,
  updateAccount,
} from "@/server/clinic-db/catalog";

export {
  getAvailableDates,
  getAvailableSlots,
} from "@/server/clinic-db/availability";

export {
  bookAppointment,
  canCancelAppointment,
  cancelAppointment,
  rescheduleAppointment,
  confirmAppointmentAttendance,
  recordExpiredAttendance,
  getAppointments,
  transitionAppointmentStatus,
} from "@/server/clinic-db/appointments";

export {
  getPatientIntakeForm,
  getPatientIntakeAccess,
  markPatientIntakePendingOnFileUpload,
  upsertPatientIntakeForm,
  getTreatmentPlan,
  approveTreatmentPlan,
  getVisitCareSummaries,
  getPatientInvoices,
  payPatientInvoice,
} from "@/server/clinic-db/patient-portal";

export {
  getDoctorOverviewData,
  getDoctorPatientChart,
  upsertDoctorToothRecords,
  upsertDoctorTreatmentPlan,
  createDoctorVisitCare,
} from "@/server/clinic-db/doctor";

export {
  getReceptionistAppointments,
  getReceptionistAppointmentById,
  getReceptionistPatientIntake,
  upsertReceptionistPatientIntake,
  getReceptionistPatients,
  getReceptionistBillingData,
  getReceptionistInvoiceById,
  createReceptionistInvoice,
  updateReceptionistInvoice,
} from "@/server/clinic-db/receptionist";

export {
  listPatientFiles,
  getPatientFileById,
  createPatientFileRecord,
  deletePatientFileRecord,
  type PatientFileDTO,
} from "@/server/clinic-db/patient-files";
