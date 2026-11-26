"use client";

export interface CropPixelArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CompressedImageResult {
  blob: Blob;
  mimeType: "image/webp" | "image/jpeg";
  width: number;
  height: number;
  bytes: number;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to decode selected image"));
    img.src = src;
  });
}

function encodeCanvasBlob(
  canvas: HTMLCanvasElement,
  mimeType: "image/webp" | "image/jpeg",
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function drawCropToCanvas(
  image: HTMLImageElement,
  crop: CropPixelArea,
  targetWidth: number,
  targetHeight: number
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(targetWidth));
  canvas.height = Math.max(1, Math.round(targetHeight));
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context is unavailable");
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    image,
    Math.max(0, crop.x),
    Math.max(0, crop.y),
    Math.max(1, crop.width),
    Math.max(1, crop.height),
    0,
    0,
    canvas.width,
    canvas.height
  );
  return canvas;
}

/**
 * Crops the selected pixel rectangle, scales to maxDimension, and compresses iteratively
 * to WebP (with JPEG fallback) until within maxBytes.
 */
export async function cropAndCompressImage(
  imageSrc: string,
  crop: CropPixelArea,
  options: {
    maxDimension?: number;
    maxBytes?: number;
    initialQuality?: number;
  } = {}
): Promise<CompressedImageResult> {
  const maxDimension = options.maxDimension ?? 800;
  const maxBytes = options.maxBytes ?? 250 * 1024;
  const initialQuality = options.initialQuality ?? 0.86;

  const image = await loadImageElement(imageSrc);
  const longest = Math.max(crop.width, crop.height, 1);
  const baseScale = longest > maxDimension ? maxDimension / longest : 1;

  let width = Math.max(1, Math.round(crop.width * baseScale));
  let height = Math.max(1, Math.round(crop.height * baseScale));

  const qualitySteps = [initialQuality, 0.78, 0.7, 0.6, 0.5];
  let bestBlob: Blob | null = null;
  let bestMime: "image/webp" | "image/jpeg" = "image/webp";

  for (let pass = 0; pass < 2; pass++) {
    const canvas = drawCropToCanvas(image, crop, width, height);
    for (const quality of qualitySteps) {
      let blob = await encodeCanvasBlob(canvas, "image/webp", quality);
      let mime: "image/webp" | "image/jpeg" = "image/webp";
      if (!blob || blob.type !== "image/webp") {
        blob = await encodeCanvasBlob(canvas, "image/jpeg", quality);
        mime = "image/jpeg";
      }
      if (!blob) continue;
      bestBlob = blob;
      bestMime = mime;
      if (blob.size <= maxBytes) {
        return {
          blob,
          mimeType: mime,
          width: canvas.width,
          height: canvas.height,
          bytes: blob.size,
        };
      }
    }
    width = Math.max(240, Math.round(width * 0.75));
    height = Math.max(240, Math.round(height * 0.75));
  }

  if (!bestBlob) {
    throw new Error("Could not compress image");
  }

  return {
    blob: bestBlob,
    mimeType: bestMime,
    width,
    height,
    bytes: bestBlob.size,
  };
}

/**
 * Generates a lightweight compressed preview data URL for the cropper's live preview panel.
 */
export async function renderCroppedPreviewDataUrl(
  imageSrc: string,
  crop: CropPixelArea,
  maxPreviewDimension = 260
): Promise<string> {
  const image = await loadImageElement(imageSrc);
  const longest = Math.max(crop.width, crop.height, 1);
  const scale = longest > maxPreviewDimension ? maxPreviewDimension / longest : 1;
  const canvas = drawCropToCanvas(
    image,
    crop,
    Math.max(1, Math.round(crop.width * scale)),
    Math.max(1, Math.round(crop.height * scale))
  );
  return canvas.toDataURL("image/jpeg", 0.82);
}
