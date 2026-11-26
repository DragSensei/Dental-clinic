export const TEST_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

export const TEST_PNG_DATA_URL = `data:image/png;base64,${TEST_PNG_BASE64}`;

export const TEST_PNG_BYTES = Uint8Array.from(
  Buffer.from(TEST_PNG_BASE64, "base64")
);

export const TEST_PDF_BYTES = new TextEncoder().encode("%PDF-1.7\n1 0 obj\n");
