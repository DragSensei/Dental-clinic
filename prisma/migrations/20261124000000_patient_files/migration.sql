-- CreateTable
CREATE TABLE IF NOT EXISTS "patient_file" (
    "id" TEXT NOT NULL,
    "patientEmail" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'medical_history',
    "notes" TEXT,
    "uploadedById" TEXT,
    "uploadedByRole" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "patient_file_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "patient_file_storageKey_key" ON "patient_file"("storageKey");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "patient_file_patientEmail_createdAt_idx" ON "patient_file"("patientEmail", "createdAt");
