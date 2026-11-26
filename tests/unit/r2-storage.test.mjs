import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { HttpError } from "../../src/lib/authz.ts";
import {
  deleteImageFromR2,
  deletePatientFile,
  extractConfiguredR2Key,
  getImageFromR2,
  getPatientFile,
  isR2Configured,
  resolvePublicImageUrl,
  uploadImageToR2,
  uploadPatientFile,
} from "../../src/server/r2.ts";
import { TEST_PDF_BYTES, TEST_PNG_BYTES } from "../helpers/test-fixtures.mjs";

const R2_KEYS = [
  "NODE_ENV",
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
  "R2_ENDPOINT",
  "R2_PUBLIC_URL",
];

const savedEnv = Object.fromEntries(R2_KEYS.map((key) => [key, process.env[key]]));
const createdKeys = [];

function clearR2Env() {
  for (const key of R2_KEYS) {
    if (key !== "NODE_ENV") delete process.env[key];
  }
}

async function readAllBytes(stream) {
  const reader = stream.getReader();
  const chunks = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c)));
}

afterEach(async () => {
  for (const key of R2_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  const localRoot = path.resolve(process.cwd(), ".local-uploads");
  while (createdKeys.length > 0) {
    const key = createdKeys.pop();
    const target = path.resolve(localRoot, key);
    await fs.promises.rm(target, { force: true }).catch(() => {});
  }
});

describe("R2 storage adapter", () => {
  it("filters placeholders and reports unconfigured when required R2 credentials are absent", () => {
    clearR2Env();
    process.env.R2_ACCOUNT_ID = "your-account-id";
    process.env.R2_ACCESS_KEY_ID = "your-access-key-id";
    process.env.R2_SECRET_ACCESS_KEY = "your-secret-access-key";
    process.env.R2_BUCKET_NAME = "your-bucket-name";

    assert.equal(isR2Configured(), false);
    assert.equal(resolvePublicImageUrl("doctors/a.webp", null), "/api/uploads/image/doctors/a.webp");
    assert.equal(
      resolvePublicImageUrl("doctors/a.webp", "https://cdn.example.com"),
      "https://cdn.example.com/doctors/a.webp"
    );
  });

  it("uses .local-uploads fallback in non-production for both clinic images and patient files", async () => {
    clearR2Env();
    process.env.NODE_ENV = "test";

    const img = await uploadImageToR2({
      bytes: TEST_PNG_BYTES,
      contentType: "image/png",
      ext: "png",
      folder: "doctors",
    });
    createdKeys.push(img.key);

    assert.match(img.key, /^doctors\/[0-9a-f-]+\.png$/);
    assert.equal(img.url, `/api/uploads/image/${img.key}`);
    assert.equal(extractConfiguredR2Key(img.url), img.key);

    const readImg = await getImageFromR2(img.key);
    assert.ok(readImg);
    assert.equal(readImg.contentType, "image/png");
    assert.deepEqual(await readAllBytes(readImg.body), Buffer.from(TEST_PNG_BYTES));

    assert.equal(await deleteImageFromR2(img.url), true);
    assert.equal(await getImageFromR2(img.key), null);

    const file = await uploadPatientFile({
      bytes: TEST_PDF_BYTES,
      contentType: "application/pdf",
      ext: "pdf",
    });
    createdKeys.push(file.key);

    assert.match(file.key, /^patient-files\/[0-9a-f-]+\.pdf$/);
    const readFile = await getPatientFile(file.key);
    assert.ok(readFile);
    assert.deepEqual(await readAllBytes(readFile.body), Buffer.from(TEST_PDF_BYTES));

    assert.equal(await deletePatientFile(file.key), true);
    assert.equal(await getPatientFile(file.key), null);
  });

  it("fails closed with 503 storage_not_configured in production when R2 is unconfigured", async () => {
    clearR2Env();
    process.env.NODE_ENV = "production";

    await assert.rejects(
      () =>
        uploadImageToR2({
          bytes: TEST_PNG_BYTES,
          contentType: "image/png",
          ext: "png",
          folder: "services",
        }),
      (err) => err instanceof HttpError && err.status === 503 && err.code === "storage_not_configured"
    );

    await assert.rejects(
      () => getImageFromR2("doctors/123e4567-e89b-12d3-a456-426614174000.png"),
      (err) => err instanceof HttpError && err.status === 503 && err.code === "storage_not_configured"
    );

    await assert.rejects(
      () =>
        uploadPatientFile({
          bytes: TEST_PDF_BYTES,
          contentType: "application/pdf",
          ext: "pdf",
        }),
      (err) => err instanceof HttpError && err.status === 503 && err.code === "storage_not_configured"
    );

    await assert.rejects(
      () => getPatientFile("patient-files/123e4567-e89b-12d3-a456-426614174000.pdf"),
      (err) => err instanceof HttpError && err.status === 503 && err.code === "storage_not_configured"
    );

    assert.equal(
      await deleteImageFromR2("doctors/123e4567-e89b-12d3-a456-426614174000.png"),
      false
    );
    assert.equal(
      await deletePatientFile("patient-files/123e4567-e89b-12d3-a456-426614174000.pdf"),
      false
    );
  });
});
