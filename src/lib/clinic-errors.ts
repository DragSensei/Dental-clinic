export type ClinicErrorCode =
  | "service_clinician_mismatch"
  | "invalid_contact"
  | "slot_unavailable"
  | "appointment_not_found"
  | "confirmed_not_found"
  | "time_unavailable"
  | "invalid_service"
  | "service_not_found"
  | "duration_overlap"
  | "invalid_doctor"
  | "doctor_not_found"
  | "doctor_service_blocked"
  | "cancellation_policy_locked"
  | "cancellation_window"
  | "confirmation_window_closed"
  | "invalid_transition"
  | "phase_invoiced"
  | "forbidden"
  | "already_paid"
  | "invoice_not_found"
  | "plan_not_found"
  | "not_found"
  | "already_approved"
  | "invalid_reference"
  | "medical_history_locked"
  | "cannot_deactivate_self"
  | "conflict"
  | "invalid_input"
  | "request_failed"
  | "rate_limited";

export class ClinicError extends Error {
  readonly code: ClinicErrorCode;

  constructor(code: ClinicErrorCode) {
    super(code);
    this.name = "ClinicError";
    this.code = code;
  }
}

export class ClinicForbiddenError extends Error {
  constructor(message = "forbidden") {
    super(message);
    this.name = "ClinicForbiddenError";
  }
}
