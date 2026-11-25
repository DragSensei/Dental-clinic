import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  detectPatientFileType,
  isValidPatientFileKey,
  sanitizeFileName,
} from "../../src/lib/upload-validation";

describe("patient file magic-byte detection and key sanitization", () => {
  it("detects valid PDF, PNG, JPEG, and WebP headers", () => {
    const pdf = new TextEncoder().encode("%PDF-1.7\n1 0 obj");
    assert.deepEqual(detectPatientFileType(pdf), { mime: "application/pdf", ext: "pdf" });

    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    assert.deepEqual(detectPatientFileType(png), { mime: "image/png", ext: "png" });

    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    assert.deepEqual(detectPatientFileType(jpeg), { mime: "image/jpeg", ext: "jpg" });

    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);
    assert.deepEqual(detectPatientFileType(webp), { mime: "image/webp", ext: "webp" });
  });

  it("rejects spoofed HTML, PE executables, and empty/short buffers", () => {
    const html = new TextEncoder().encode("<svg onload=alert(1)>");
    assert.equal(detectPatientFileType(html), null);

    const exe = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]);
    assert.equal(detectPatientFileType(exe), null);

    assert.equal(detectPatientFileType(new Uint8Array([])), null);
    assert.equal(detectPatientFileType(new Uint8Array([0x25, 0x50, 0x44, 0x46])), null);
  });

  it("accepts only canonical UUID keys under patient-files/ and blocks traversal", () => {
    const uuid = "123e4567-e89b-12d3-a456-426614174000";
    assert.equal(isValidPatientFileKey(`patient-files/${uuid}.pdf`), true);
    assert.equal(isValidPatientFileKey(`patient-files/${uuid}.webp`), true);
    assert.equal(isValidPatientFileKey(`patient-files/${uuid}.jpg`), true);
    assert.equal(isValidPatientFileKey(`patient-files/${uuid}.png`), true);

    assert.equal(isValidPatientFileKey(`patient-files/../${uuid}.pdf`), false);
    assert.equal(isValidPatientFileKey(`doctors/${uuid}.png`), false);
    assert.equal(isValidPatientFileKey(`patient-files/${uuid}.svg`), false);
    assert.equal(isValidPatientFileKey(`patient-files/not-a-uuid.pdf`), false);
  });

  it("sanitizes path separators, control characters, empty strings, and excessive length", () => {
    assert.equal(sanitizeFileName("../../evil<script>.pdf"), ".._.._evilscript.pdf");
    assert.equal(sanitizeFileName("   \u0000\n  "), "document");
    assert.equal(sanitizeFileName("x".repeat(200)).length, 120);
  });
});
