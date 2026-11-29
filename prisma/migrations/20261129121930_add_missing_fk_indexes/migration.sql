-- CreateIndex
CREATE INDEX "appointment_serviceId_idx" ON "appointment"("serviceId");

-- CreateIndex
CREATE INDEX "doctor_service_serviceId_idx" ON "doctor_service"("serviceId");

-- CreateIndex
CREATE INDEX "invoice_line_item_invoiceId_idx" ON "invoice_line_item"("invoiceId");

-- CreateIndex
CREATE INDEX "patient_invoice_doctorId_idx" ON "patient_invoice"("doctorId");

-- CreateIndex
CREATE INDEX "prescription_item_visitCareSummaryId_idx" ON "prescription_item"("visitCareSummaryId");

-- CreateIndex
CREATE INDEX "treatment_phase_treatmentPlanId_idx" ON "treatment_phase"("treatmentPlanId");

-- CreateIndex
CREATE INDEX "treatment_phase_serviceId_idx" ON "treatment_phase"("serviceId");

-- CreateIndex
CREATE INDEX "treatment_phase_scheduledAppointmentId_idx" ON "treatment_phase"("scheduledAppointmentId");

-- CreateIndex
CREATE INDEX "treatment_plan_doctorId_idx" ON "treatment_plan"("doctorId");

-- CreateIndex
CREATE INDEX "visit_care_summary_doctorId_idx" ON "visit_care_summary"("doctorId");

-- CreateIndex
CREATE INDEX "visit_care_summary_serviceId_idx" ON "visit_care_summary"("serviceId");
