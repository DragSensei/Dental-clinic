import test from "node:test";
import assert from "node:assert/strict";
import { idParamSchema } from "../../src/lib/clinic-schemas.ts";
import {
  HttpError,
  resolveAuthorizedPatientEmail,
  resolvePatientEmail,
} from "../../src/lib/authz.ts";
import { ClinicError } from "../../src/lib/clinic-errors.ts";
import {
  CLINIC_STATUS,
  getSearchParams,
  readMultipartFile,
  toErrorResponse,
} from "../../src/lib/http.ts";
import { filterClinicalAlertItems } from "../../src/lib/intake-constants.ts";
import {
  buildDateFilter,
  generateReceiptNumber,
  recordInvoicePaymentTx,
} from "../../src/server/clinic-db/shared.ts";

test("CLINIC_STATUS aligns rate_limited, conflict, invalid_input, and request_failed in toErrorResponse", async () => {
  assert.equal(CLINIC_STATUS.rate_limited, 429);
  assert.equal(CLINIC_STATUS.conflict, 409);
  assert.equal(CLINIC_STATUS.invalid_input, 400);
  assert.equal(CLINIC_STATUS.request_failed, 500);

  const rateRes = toErrorResponse(new ClinicError("rate_limited"));
  assert.equal(rateRes.status, 429);
  assert.deepEqual(await rateRes.json(), { error: "rate_limited" });

  const conflictRes = toErrorResponse(new ClinicError("conflict"));
  assert.equal(conflictRes.status, 409);
  assert.deepEqual(await conflictRes.json(), { error: "conflict" });

  const zodErr = idParamSchema.safeParse("").error;
  const zodRes = toErrorResponse(zodErr);
  assert.equal(zodRes.status, 400);
  const zodBody = await zodRes.json();
  assert.equal(zodBody.error, "invalid_input");
  assert.ok(Array.isArray(zodBody.issues));
});

test("getSearchParams extracts searchParams from Request and NextRequest-like objects", () => {
  const stdReq = new Request("http://localhost:3000/api/appointments?doctorId=doc-1&scope=all");
  assert.equal(getSearchParams(stdReq).get("doctorId"), "doc-1");

  const nextLike = {
    url: "http://localhost:3000/api/appointments",
    nextUrl: { searchParams: new URLSearchParams("email=a%40b.com") },
  };
  assert.equal(getSearchParams(nextLike).get("email"), "a@b.com");
});

test("readMultipartFile validates content-length, presence, emptiness, and maxFileBytes", async () => {
  const validFd = new FormData();
  validFd.append("file", new File([new Uint8Array([1, 2, 3, 4])], "scan.png", { type: "image/png" }));
  const validReq = new Request("http://localhost:3000/api/uploads/image", {
    method: "POST",
    body: validFd,
  });
  const parsed = await readMultipartFile(validReq, { maxFileBytes: 1024 });
  assert.equal(parsed.bytes.byteLength, 4);
  assert.equal(parsed.file.name, "scan.png");

  const oversizedHeaderReq = new Request("http://localhost:3000/api/uploads/image", {
    method: "POST",
    headers: { "content-length": "50000" },
    body: "not-used",
  });
  await assert.rejects(
    () => readMultipartFile(oversizedHeaderReq, { maxFileBytes: 1024, overheadBytes: 100 }),
    (err) => err instanceof HttpError && err.status === 413 && err.code === "payload_too_large"
  );

  const oversizedFileFd = new FormData();
  oversizedFileFd.append("file", new File([new Uint8Array(20)], "big.png", { type: "image/png" }));
  const oversizedFileReq = new Request("http://localhost:3000/api/uploads/image", {
    method: "POST",
    body: oversizedFileFd,
  });
  await assert.rejects(
    () => readMultipartFile(oversizedFileReq, { maxFileBytes: 10 }),
    (err) => err instanceof HttpError && err.status === 413 && err.code === "payload_too_large"
  );

  const emptyFd = new FormData();
  emptyFd.append("file", new File([], "empty.png", { type: "image/png" }));
  const emptyReq = new Request("http://localhost:3000/api/uploads/image", {
    method: "POST",
    body: emptyFd,
  });
  await assert.rejects(
    () => readMultipartFile(emptyReq, { maxFileBytes: 1024 }),
    (err) => err instanceof HttpError && err.status === 400 && err.code === "invalid_input"
  );
});

test("filterClinicalAlertItems strips benign placeholders and keeps clinical alerts", () => {
  assert.deepEqual(
    filterClinicalAlertItems([
      "None",
      "None reported",
      "None currently",
      "No known allergies",
      "Penicillin: No known allergy",
      "n/a",
      "  Diabetes ",
      "Latex",
    ]),
    ["Diabetes", "Latex"]
  );
});

test("resolveAuthorizedPatientEmail enforces patient ownership and denies doctor on billing", async () => {
  const patient = {
    id: "p1",
    email: "mariam@example.com",
    role: "patient",
    name: "Mariam",
  };
  const doctor = {
    id: "d1",
    email: "doc@bluehaven.example",
    role: "doctor",
    name: "Dr. Layla",
  };
  const receptionist = {
    id: "r1",
    email: "rec@bluehaven.example",
    role: "receptionist",
    name: "Nadia",
  };

  assert.equal(resolvePatientEmail(patient, undefined), "mariam@example.com");
  assert.equal(await resolveAuthorizedPatientEmail(patient, undefined), "mariam@example.com");
  await assert.rejects(
    () => resolveAuthorizedPatientEmail(patient, "other@example.com"),
    (err) => err instanceof HttpError && err.status === 404 && err.code === "not_found"
  );

  await assert.rejects(
    () => resolveAuthorizedPatientEmail(doctor, "mariam@example.com", { allowDoctor: false }),
    (err) => err instanceof HttpError && err.status === 403 && err.code === "forbidden"
  );

  assert.equal(
    await resolveAuthorizedPatientEmail(receptionist, " Mariam@Example.com "),
    "mariam@example.com"
  );
  await assert.rejects(
    () => resolveAuthorizedPatientEmail(receptionist, null),
    (err) => err instanceof HttpError && err.status === 400 && err.code === "email_required"
  );
});

test("buildDateFilter and generateReceiptNumber produce canonical query filters and collision-safe receipts", () => {
  assert.equal(buildDateFilter(undefined), undefined);
  assert.equal(buildDateFilter({ date: "2026-11-25" }), "2026-11-25");
  assert.deepEqual(buildDateFilter({ fromDate: "2026-11-01", toDate: "2026-11-30" }), {
    gte: "2026-11-01",
    lte: "2026-11-30",
  });

  const fixedDate = new Date("2026-11-25T12:00:00.000Z");
  const r1 = generateReceiptNumber(fixedDate);
  const r2 = generateReceiptNumber(fixedDate);
  assert.match(r1, /^REC-20261125-[0-9A-F]{6}$/);
  assert.match(r2, /^REC-20261125-[0-9A-F]{6}$/);
  assert.notEqual(r1, r2);
});

test("recordInvoicePaymentTx settles balance_due atomically, hides cross-patient ownership, and guards races", async () => {
  const createMockTx = (row, updateCount = 1, latestStatusAfterZero) => {
    let calls = 0;
    let updatedData = null;
    return {
      patientInvoice: {
        findUnique: async () => {
          calls += 1;
          if (!row) return null;
          if (calls > 1 && latestStatusAfterZero) {
            return { ...row, status: latestStatusAfterZero };
          }
          if (calls > 1 && updatedData) {
            return { ...row, ...updatedData, doctor: {}, items: [] };
          }
          return row;
        },
        updateMany: async ({ data }) => {
          updatedData = data;
          return { count: updateCount };
        },
      },
    };
  };

  const settled = await recordInvoicePaymentTx(
    createMockTx({
      id: "inv-1",
      patientEmail: "mariam@example.com",
      status: "balance_due",
      totalFeeEgp: 1200,
    }),
    { invoiceId: "inv-1", paymentMethod: "card", ownerEmail: "Mariam@Example.com" }
  );
  assert.equal(settled.status, "paid");
  assert.equal(settled.paidAmountEgp, 1200);
  assert.equal(settled.balanceEgp, 0);
  assert.match(String(settled.receiptNumber), /^REC-\d{8}-[0-9A-F]{6}$/);

  await assert.rejects(
    () =>
      recordInvoicePaymentTx(
        createMockTx({
          id: "inv-1",
          patientEmail: "other@example.com",
          status: "balance_due",
          totalFeeEgp: 1200,
        }),
        { invoiceId: "inv-1", paymentMethod: "card", ownerEmail: "mariam@example.com" }
      ),
    (err) => err instanceof ClinicError && err.code === "invoice_not_found"
  );

  await assert.rejects(
    () =>
      recordInvoicePaymentTx(
        createMockTx(
          {
            id: "inv-1",
            patientEmail: "mariam@example.com",
            status: "balance_due",
            totalFeeEgp: 1200,
          },
          0,
          "paid"
        ),
        { invoiceId: "inv-1", paymentMethod: "card" }
      ),
    (err) => err instanceof ClinicError && err.code === "already_paid"
  );

  await assert.rejects(
    () =>
      recordInvoicePaymentTx(
        createMockTx({
          id: "inv-1",
          patientEmail: "mariam@example.com",
          status: "void",
          totalFeeEgp: 1200,
        }),
        { invoiceId: "inv-1", paymentMethod: "card" }
      ),
    (err) => err instanceof ClinicError && err.code === "invalid_transition"
  );
});
