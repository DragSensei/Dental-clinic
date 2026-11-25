import test from "node:test";
import assert from "node:assert/strict";
import {
  detectImageType,
  extractR2KeyFromUrl,
  formatBytesLabel,
  isValidUploadFolder,
  isValidUploadKey,
  mimeFromUploadKey,
} from "../../src/lib/upload-validation.ts";

test("detectImageType identifies WebP, JPEG, and PNG magic bytes and rejects spoofed payloads", () => {
  const webp = Uint8Array.from([
    0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
  ]);
  assert.deepEqual(detectImageType(webp), { mime: "image/webp", ext: "webp" });

  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  assert.deepEqual(detectImageType(jpeg), { mime: "image/jpeg", ext: "jpg" });

  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  assert.deepEqual(detectImageType(png), { mime: "image/png", ext: "png" });

  const svgBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  assert.equal(detectImageType(svgBytes), null);
  assert.equal(detectImageType(new Uint8Array([0x00, 0x01, 0x02])), null);
});

test("isValidUploadFolder and isValidUploadKey enforce strict allowlists and reject traversal", () => {
  assert.equal(isValidUploadFolder("doctors"), true);
  assert.equal(isValidUploadFolder("services"), true);
  assert.equal(isValidUploadFolder("avatars"), true);
  assert.equal(isValidUploadFolder("../etc"), false);
  assert.equal(isValidUploadFolder("admin"), false);

  const validKey = "doctors/123e4567-e89b-12d3-a456-426614174000.webp";
  assert.equal(isValidUploadKey(validKey), true);
  assert.equal(mimeFromUploadKey(validKey), "image/webp");

  assert.equal(isValidUploadKey("../doctors/123e4567-e89b-12d3-a456-426614174000.webp"), false);
  assert.equal(isValidUploadKey("doctors/not-a-uuid.webp"), false);
  assert.equal(isValidUploadKey("doctors/123e4567-e89b-12d3-a456-426614174000.svg"), false);
  assert.equal(mimeFromUploadKey("doctors/bad.svg"), null);
});

test("formatBytesLabel formats bytes, KB, and MB cleanly", () => {
  assert.equal(formatBytesLabel(0), "0 KB");
  assert.equal(formatBytesLabel(512), "512 B");
  assert.equal(formatBytesLabel(128 * 1024), "128 KB");
  assert.equal(formatBytesLabel(1.5 * 1024 * 1024), "1.5 MB");
});

test("extractR2KeyFromUrl extracts valid keys from proxy and public URLs and ignores presets", () => {
  const key = "doctors/123e4567-e89b-12d3-a456-426614174000.webp";
  assert.equal(extractR2KeyFromUrl(`/api/uploads/image/${key}`), key);
  assert.equal(
    extractR2KeyFromUrl(`https://cdn.example.com/${key}?v=1`, "https://cdn.example.com/"),
    key
  );
  const serviceKey = "services/123e4567-e89b-12d3-a456-426614174000.webp";
  assert.equal(extractR2KeyFromUrl(`/api/uploads/image/${serviceKey}`), serviceKey);
  assert.equal(
    extractR2KeyFromUrl(`https://cdn.example.com/${serviceKey}`, "https://cdn.example.com"),
    serviceKey
  );
  assert.equal(extractR2KeyFromUrl("/images/demo/doctor.jpg"), null);
  assert.equal(extractR2KeyFromUrl("https://images.unsplash.com/photo-123", "https://cdn.example.com"), null);
});
