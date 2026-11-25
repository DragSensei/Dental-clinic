-- AlterTable
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "allowMedicalHistoryEdit" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "clinic_settings" ADD COLUMN IF NOT EXISTS "insuranceSectionEnabled" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "patient_intake_form"
  ADD COLUMN IF NOT EXISTS "receptionistNotes" TEXT,
  ADD COLUMN IF NOT EXISTS "receptionConfirmed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "receptionConfirmedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "receptionConfirmedByName" TEXT,
  ADD COLUMN IF NOT EXISTS "lastUpdatedByRole" TEXT,
  ADD COLUMN IF NOT EXISTS "lastUpdatedByName" TEXT;
