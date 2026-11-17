-- AlterTable
ALTER TABLE "appointment" ADD COLUMN     "checkedInAt" TIMESTAMP(3),
ADD COLUMN     "completedAt" TIMESTAMP(3),
ADD COLUMN     "startedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "invoice_line_item" ADD COLUMN     "treatmentPhaseId" TEXT;

-- AlterTable
ALTER TABLE "patient_invoice" ADD COLUMN     "appointmentId" TEXT,
ADD COLUMN     "voidedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "visit_care_summary" ADD COLUMN     "appointmentId" TEXT;

-- CreateIndex
CREATE INDEX "invoice_line_item_treatmentPhaseId_idx" ON "invoice_line_item"("treatmentPhaseId");

-- CreateIndex
CREATE INDEX "patient_invoice_appointmentId_idx" ON "patient_invoice"("appointmentId");

-- CreateIndex
CREATE INDEX "visit_care_summary_appointmentId_idx" ON "visit_care_summary"("appointmentId");

-- AddForeignKey
ALTER TABLE "visit_care_summary" ADD CONSTRAINT "visit_care_summary_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "appointment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_invoice" ADD CONSTRAINT "patient_invoice_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "appointment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_line_item" ADD CONSTRAINT "invoice_line_item_treatmentPhaseId_fkey" FOREIGN KEY ("treatmentPhaseId") REFERENCES "treatment_phase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
