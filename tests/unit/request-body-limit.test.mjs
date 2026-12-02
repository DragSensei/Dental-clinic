import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_MAX_BODY_BYTES,
  SIGNATURE_MAX_BODY_BYTES,
  readJsonBody,
  toErrorResponse,
} from "../../src/lib/http.ts";
import { approveTreatmentPlanSchema } from "../../src/lib/clinic-schemas.ts";

function makeJsonPayloadOfExactBytes(targetBytes) {
  const prefix = '{"data":"';
  const suffix = '"}';
  const fillLen = targetBytes - prefix.length - suffix.length;
  assert.ok(fillLen >= 0, "targetBytes too small for JSON wrapper");
  return `${prefix}${"a".repeat(fillLen)}${suffix}`;
}

function makeStreamRequest(text, headers = {}) {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(text);
  const stream = new ReadableStream({
    start(controller) {
      const mid = Math.floor(bytes.length / 2);
      if (mid > 0) controller.enqueue(bytes.subarray(0, mid));
      controller.enqueue(bytes.subarray(mid));
      controller.close();
    },
  });
  return new Request("http://localhost/api/test", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: stream,
    duplex: "half",
  });
}

async function expectErrorStatus(promise, expectedStatus) {
  let caught;
  try {
    await promise;
  } catch (err) {
    caught = err;
  }
  assert.ok(caught, `Expected error with status ${expectedStatus}`);
  const res = toErrorResponse(caught);
  assert.equal(res.status, expectedStatus);
}

test("readJsonBody parses normal JSON body", async () => {
  const req = new Request("http://localhost/api/test", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ hello: "world", count: 2 }),
  });
  const parsed = await readJsonBody(req);
  assert.deepEqual(parsed, { hello: "world", count: 2 });
});

test("readJsonBody accepts body at exact byte limit", async () => {
  const payload = makeJsonPayloadOfExactBytes(DEFAULT_MAX_BODY_BYTES);
  assert.equal(Buffer.byteLength(payload, "utf8"), DEFAULT_MAX_BODY_BYTES);
  const req = makeStreamRequest(payload, {
    "content-length": String(DEFAULT_MAX_BODY_BYTES),
  });
  const parsed = await readJsonBody(req);
  assert.equal(parsed.data.length, DEFAULT_MAX_BODY_BYTES - 11);
});

test("readJsonBody returns 413 when body is limit + 1 bytes", async () => {
  const payload = makeJsonPayloadOfExactBytes(DEFAULT_MAX_BODY_BYTES + 1);
  const req = makeStreamRequest(payload, {
    "content-length": String(DEFAULT_MAX_BODY_BYTES + 1),
  });
  await expectErrorStatus(readJsonBody(req), 413);
});

test("readJsonBody returns 413 for oversized body with no Content-Length header", async () => {
  const payload = makeJsonPayloadOfExactBytes(DEFAULT_MAX_BODY_BYTES + 1);
  const req = makeStreamRequest(payload);
  assert.equal(req.headers.get("content-length"), null);
  await expectErrorStatus(readJsonBody(req), 413);
});

test("readJsonBody returns 413 when Content-Length is small but actual body exceeds limit", async () => {
  const payload = makeJsonPayloadOfExactBytes(DEFAULT_MAX_BODY_BYTES + 50);
  const req = makeStreamRequest(payload, { "content-length": "10" });
  assert.equal(req.headers.get("content-length"), "10");
  await expectErrorStatus(readJsonBody(req), 413);
});

test("readJsonBody returns 400 on malformed JSON", async () => {
  const req = makeStreamRequest("{not-valid-json");
  await expectErrorStatus(readJsonBody(req), 400);
});

test("route-specific higher limit accepts legitimate maximum signature payload", async () => {
  const prefix = "data:image/png;base64,";
  const maxSignature = prefix + "A".repeat(300_000 - prefix.length);
  const payload = JSON.stringify({
    action: "approve",
    signatureDataUrl: maxSignature,
    signedByName: "Mariam Ahmed",
  });
  const req = makeStreamRequest(payload);
  const parsed = await readJsonBody(req, SIGNATURE_MAX_BODY_BYTES);
  const validated = approveTreatmentPlanSchema.parse(parsed);
  assert.equal(validated.signatureDataUrl.length, 300_000);
});

test("toErrorResponse rethrows Next.js prerender bailout errors without returning 500", () => {
  const bailout = Object.assign(
    new Error("Route /api/receptionist/patients needs to bail out of prerendering at this point because it used request.headers."),
    { digest: "NEXT_PRERENDER_INTERRUPTED" }
  );
  assert.throws(() => toErrorResponse(bailout), (thrown) => thrown === bailout);

  const unexpected = toErrorResponse(new Error("boom"));
  assert.equal(unexpected.status, 500);
});
