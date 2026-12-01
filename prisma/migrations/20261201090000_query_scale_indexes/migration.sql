-- Support stable receptionist/account pagination and per-patient visit lookups.
CREATE INDEX "user_createdAt_id_sort_idx" ON "user" ("createdAt", "id");
CREATE INDEX "appointment_date_time_id_sort_idx" ON "appointment" ("date", "time", "id");
CREATE INDEX "patient_invoice_appointment_issued_created_idx"
  ON "patient_invoice" ("appointmentId", "issuedDate", "createdAt");

-- The raw directory and per-patient visit queries deduplicate case/space-normalized emails.
CREATE INDEX "appointment_email_normalized_date_time_id_idx"
  ON "appointment" (LOWER(BTRIM("email")), "date", "time", "id");
CREATE INDEX "appointment_email_normalized_latest_idx"
  ON "appointment" (LOWER(BTRIM("email")), "date" DESC, "time" DESC, "id" DESC);
CREATE INDEX "user_patient_email_normalized_created_idx"
  ON "user" (LOWER(BTRIM("email")), "createdAt" DESC, "id" DESC)
  WHERE "role" = 'patient';
