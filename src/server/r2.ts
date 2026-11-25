import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { HttpError } from "@/lib/authz";
import {
  extractR2KeyFromUrl,
  isValidPatientFileKey,
  isValidUploadKey,
  type DetectedPatientFileType,
  type UploadFolder,
} from "@/lib/upload-validation";

type R2Config = {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  endpoint: string;
  publicUrl: string | null;
};

function readR2Config(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim() || "";
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim() || "";
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim() || "";
  const bucketName = process.env.R2_BUCKET_NAME?.trim() || "";
  const endpointOverride = process.env.R2_ENDPOINT?.trim() || "";
  const publicUrlRaw = process.env.R2_PUBLIC_URL?.trim() || "";

  if (!accessKeyId || !secretAccessKey || !bucketName || (!accountId && !endpointOverride)) {
    return null;
  }

  const endpoint = (
    endpointOverride || `https://${accountId}.r2.cloudflarestorage.com`
  ).replace(/\/+$/, "");

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    endpoint,
    publicUrl: publicUrlRaw ? publicUrlRaw.replace(/\/+$/, "") : null,
  };
}

export function isR2Configured(): boolean {
  return readR2Config() !== null;
}

function createR2Client(config: R2Config): S3Client {
  return new S3Client({
    region: "auto",
    endpoint: config.endpoint,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
}

export function resolvePublicImageUrl(key: string, publicUrl: string | null): string {
  if (publicUrl) {
    return `${publicUrl}/${key}`;
  }
  return `/api/uploads/image/${key}`;
}

export function extractConfiguredR2Key(url: string): string | null {
  const config = readR2Config();
  return extractR2KeyFromUrl(url, config?.publicUrl ?? null);
}

export async function deleteImageFromR2(keyOrUrl: string): Promise<boolean> {
  const key = isValidUploadKey(keyOrUrl) ? keyOrUrl : extractConfiguredR2Key(keyOrUrl);
  if (!key) return false;

  const config = readR2Config();
  if (!config) return false;

  const client = createR2Client(config);
  try {
    await client.send(
      new DeleteObjectCommand({
        Bucket: config.bucketName,
        Key: key,
      }),
      { abortSignal: AbortSignal.timeout(15_000) }
    );
    return true;
  } catch (err) {
    console.error("[R2] delete failed:", err);
    return false;
  }
}

export async function uploadImageToR2(input: {
  bytes: Uint8Array;
  contentType: "image/webp" | "image/jpeg" | "image/png";
  ext: "webp" | "jpg" | "png";
  folder: UploadFolder;
}): Promise<{ key: string; url: string }> {
  const config = readR2Config();
  if (!config) {
    throw new HttpError(503, "storage_not_configured");
  }

  const key = `${input.folder}/${crypto.randomUUID()}.${input.ext}`;
  const client = createR2Client(config);

  try {
    await client.send(
      new PutObjectCommand({
        Bucket: config.bucketName,
        Key: key,
        Body: input.bytes,
        ContentType: input.contentType,
        CacheControl: "public, max-age=31536000, immutable",
      }),
      { abortSignal: AbortSignal.timeout(15_000) }
    );
  } catch (err) {
    console.error("[R2] upload failed:", err);
    throw new HttpError(502, "upload_failed");
  }

  return {
    key,
    url: resolvePublicImageUrl(key, config.publicUrl),
  };
}

export async function getImageFromR2(
  key: string
): Promise<{ body: ReadableStream<Uint8Array>; contentType: string } | null> {
  if (!isValidUploadKey(key)) return null;
  const config = readR2Config();
  if (!config) return null;

  const client = createR2Client(config);
  try {
    const response = await client.send(
      new GetObjectCommand({
        Bucket: config.bucketName,
        Key: key,
      }),
      { abortSignal: AbortSignal.timeout(15_000) }
    );
    if (!response.Body) return null;
    const stream = response.Body.transformToWebStream();
    return {
      body: stream,
      contentType: response.ContentType || "application/octet-stream",
    };
  } catch (err: unknown) {
    const code = (err as { name?: string; $metadata?: { httpStatusCode?: number } })?.name;
    const status = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
    if (code === "NoSuchKey" || status === 404) return null;
    console.error("[R2] read failed:", err);
    throw new HttpError(502, "upload_failed");
  }
}

function localPatientUploadPath(key: string): string {
  if (!isValidPatientFileKey(key)) {
    throw new HttpError(400, "invalid_input");
  }
  const root = path.resolve(process.cwd(), ".local-uploads");
  const target = path.resolve(root, key);
  if (!target.startsWith(`${root}${path.sep}`)) {
    throw new HttpError(400, "invalid_input");
  }
  return target;
}

export async function uploadPatientFile(input: {
  bytes: Uint8Array;
  contentType: DetectedPatientFileType["mime"];
  ext: DetectedPatientFileType["ext"];
}): Promise<{ key: string }> {
  const key = `patient-files/${crypto.randomUUID()}.${input.ext}`;
  const config = readR2Config();

  if (!config) {
    if (process.env.NODE_ENV === "production") {
      throw new HttpError(503, "storage_not_configured");
    }
    const target = localPatientUploadPath(key);
    await fs.promises.mkdir(path.dirname(target), { recursive: true });
    await fs.promises.writeFile(target, input.bytes);
    return { key };
  }

  const client = createR2Client(config);
  try {
    await client.send(
      new PutObjectCommand({
        Bucket: config.bucketName,
        Key: key,
        Body: input.bytes,
        ContentType: input.contentType,
        CacheControl: "private, no-store",
      }),
      { abortSignal: AbortSignal.timeout(15_000) }
    );
  } catch (err) {
    console.error("[R2] patient file upload failed:", err);
    throw new HttpError(502, "upload_failed");
  }
  return { key };
}

export async function getPatientFile(
  key: string
): Promise<{ body: ReadableStream<Uint8Array>; contentType: string } | null> {
  if (!isValidPatientFileKey(key)) return null;
  const config = readR2Config();

  if (!config) {
    if (process.env.NODE_ENV === "production") {
      throw new HttpError(503, "storage_not_configured");
    }
    const target = localPatientUploadPath(key);
    try {
      const stat = await fs.promises.stat(target);
      if (!stat.isFile()) return null;
      const stream = Readable.toWeb(
        fs.createReadStream(target)
      ) as unknown as ReadableStream<Uint8Array>;
      return { body: stream, contentType: "application/octet-stream" };
    } catch {
      return null;
    }
  }

  const client = createR2Client(config);
  try {
    const response = await client.send(
      new GetObjectCommand({
        Bucket: config.bucketName,
        Key: key,
      }),
      { abortSignal: AbortSignal.timeout(15_000) }
    );
    if (!response.Body) return null;
    return {
      body: response.Body.transformToWebStream(),
      contentType: response.ContentType || "application/octet-stream",
    };
  } catch (err: unknown) {
    const code = (err as { name?: string; $metadata?: { httpStatusCode?: number } })?.name;
    const status = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
    if (code === "NoSuchKey" || status === 404) return null;
    console.error("[R2] patient file read failed:", err);
    throw new HttpError(502, "upload_failed");
  }
}

export async function deletePatientFile(key: string): Promise<boolean> {
  if (!isValidPatientFileKey(key)) return false;
  const config = readR2Config();

  if (!config) {
    if (process.env.NODE_ENV === "production") {
      return false;
    }
    const target = localPatientUploadPath(key);
    try {
      await fs.promises.unlink(target);
      return true;
    } catch {
      return false;
    }
  }

  const client = createR2Client(config);
  try {
    await client.send(
      new DeleteObjectCommand({
        Bucket: config.bucketName,
        Key: key,
      }),
      { abortSignal: AbortSignal.timeout(15_000) }
    );
    return true;
  } catch (err) {
    console.error("[R2] patient file delete failed:", err);
    return false;
  }
}
