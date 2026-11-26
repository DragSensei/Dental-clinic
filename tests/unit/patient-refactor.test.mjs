import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

function readSrc(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function listRouteFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listRouteFiles(full));
    } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
      results.push(full);
    }
  }
  return results;
}

describe("Patient Phase 3 refactor contracts", () => {
  it("patient-portal.ts delegates payment, shares includes, and guards plan approval", () => {
    const src = readSrc("src/server/clinic-db/patient-portal.ts");
    assert.match(src, /recordInvoicePaymentTx\(/);
    assert.match(src, /TREATMENT_PLAN_INCLUDE/);
    assert.match(src, /INVOICE_WITH_ITEMS_INCLUDE/);
    assert.match(src, /prisma\.\$transaction\(async \(tx\) =>/);
    assert.match(src, /tx\.treatmentPlan\.updateMany\(/);
    assert.doesNotMatch(src, /REC-\$\{Date\.now\(\)/);
  });

  it("appointments/route.ts uses getOptionalSession, getSearchParams, and Cairo time helpers", () => {
    const src = readSrc("src/app/api/appointments/route.ts");
    assert.match(src, /getOptionalSession\(/);
    assert.match(src, /getSearchParams\(/);
    assert.match(src, /getCairoTodayIso\(/);
    assert.match(src, /addIsoDays\(/);
    assert.doesNotMatch(src, /auth\.api\.getSession/);
  });

  it("zero API route files under src/app/api import @/lib/prisma directly", () => {
    const apiFiles = listRouteFiles(path.join(ROOT, "src/app/api"));
    const offenders = apiFiles
      .filter((file) => /@\/lib\/prisma/.test(fs.readFileSync(file, "utf8")))
      .map((file) => path.relative(ROOT, file));
    assert.deepEqual(offenders, []);
  });

  it("patient API routes enforce getSearchParams, patientIdQuerySchema, and staff rejection on billing POST", () => {
    const billingSrc = readSrc("src/app/api/patient/billing/route.ts");
    assert.match(billingSrc, /getSearchParams\(/);
    assert.match(billingSrc, /if \(isStaff\(user\)\) \{[\s\S]*?throw new HttpError\(403, "forbidden"\)/);

    for (const rel of [
      "src/app/api/patient/care/route.ts",
      "src/app/api/patient/intake/route.ts",
      "src/app/api/patient/treatment-plan/route.ts",
      "src/app/api/patient-files/route.ts",
    ]) {
      assert.match(readSrc(rel), /getSearchParams\(/, `${rel} should use getSearchParams`);
    }

    assert.match(readSrc("src/app/api/patient/intake/route.ts"), /patientIdQuerySchema/);
    assert.match(readSrc("src/app/api/appointments/[id]/route.ts"), /idParamSchema/);
    assert.match(readSrc("src/app/api/uploads/image/route.ts"), /readMultipartFile\(/);
    assert.match(readSrc("src/app/api/patient-files/route.ts"), /readMultipartFile\(/);
  });

  it("patient UI modules adopt InvoiceLineItemsTable, CancelAppointmentDialog, formatEgp, and apiJson", () => {
    const invoiceCardSrc = readSrc("src/features/patient/patient-invoice-card.tsx");
    assert.match(invoiceCardSrc, /InvoiceLineItemsTable/);
    assert.match(invoiceCardSrc, /formatEgp\(/);

    const dialogsSrc = readSrc("src/features/patient/patient-appointment-dialogs.tsx");
    assert.match(dialogsSrc, /CancelAppointmentDialog/);

    const overviewSrc = readSrc("src/features/patient/patient-overview.tsx");
    assert.match(overviewSrc, /CancelAppointmentDialog/);
    assert.match(overviewSrc, /formatEgp\(/);
    assert.match(overviewSrc, /apiJson</);
    assert.doesNotMatch(overviewSrc, /fetch\(["']\/api\/google\/calendar["']/);

    const hookSrc = readSrc("src/features/patient/use-patient-appointments.ts");
    assert.match(hookSrc, /apiJson</);
    assert.doesNotMatch(hookSrc, /fetch\(["']\/api\/google\/calendar["']/);

    const intakeSrc = readSrc("src/features/patient/patient-intake-forms.tsx");
    assert.match(intakeSrc, /apiJson</);
    assert.doesNotMatch(intakeSrc, /fetch\(["']\/api\/patient\/intake["']/);
  });
});
