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
  mimeFromUploadKey,
  type DetectedPatientFileType,
  type UploadFolder,
} from "@/lib/upload-validation";
import { envValue } from "@/server/env";

type R2Config = {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  endpoint: string;
  publicUrl: string | null;
};

const R2_TIMEOUT_MS = 15_000;
let cachedR2Client: { cacheKey: string; client: S3Client } | null = null;

function readR2Config(): R2Config | null {
  const accountId = envValue("R2_ACCOUNT_ID", ["your-account-id", "<account-id>"]) ?? "";
  const accessKeyId = envValue("R2_ACCESS_KEY_ID", ["your-access-key-id"]) ?? "";
  const secretAccessKey = envValue("R2_SECRET_ACCESS_KEY", ["your-secret-access-key"]) ?? "";
  const bucketName = envValue("R2_BUCKET_NAME", ["your-bucket-name"]) ?? "";
  const endpointOverride =
    envValue("R2_ENDPOINT", ["https://<account-id>.r2.cloudflarestorage.com"]) ?? "";
  const publicUrlRaw = envValue("R2_PUBLIC_URL") ?? "";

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

function getR2Client(config: R2Config): S3Client {
  const cacheKey = `${config.endpoint}|${config.accessKeyId}|${config.secretAccessKey}`;
  if (cachedR2Client && cachedR2Client.cacheKey === cacheKey) {
    return cachedR2Client.client;
  }
  const client = new S3Client({
    region: "auto",
    endpoint: config.endpoint,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  cachedR2Client = { cacheKey, client };
  return client;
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

function localUploadPath(key: string, isValidKey: (candidate: string) => boolean): string {
  if (!isValidKey(key)) {
    throw new HttpError(400, "invalid_input");
  }
  const root = path.resolve(process.cwd(), ".local-uploads");
  const target = path.resolve(root, key);
  if (!target.startsWith(`${root}${path.sep}`)) {
    throw new HttpError(400, "invalid_input");
  }
  return target;
}

async function writeLocalUpload(
  key: string,
  bytes: Uint8Array,
  isValidKey: (candidate: string) => boolean
): Promise<void> {
  const target = localUploadPath(key, isValidKey);
  await fs.promises.mkdir(path.dirname(target), { recursive: true });
  await fs.promises.writeFile(target, bytes);
}

async function readLocalUpload(
  key: string,
  isValidKey: (candidate: string) => boolean,
  contentType: string
): Promise<{ body: ReadableStream<Uint8Array>; contentType: string } | null> {
  const target = localUploadPath(key, isValidKey);
  try {
    const stat = await fs.promises.stat(target);
    if (!stat.isFile()) return null;
    const stream = Readable.toWeb(
      fs.createReadStream(target)
    ) as unknown as ReadableStream<Uint8Array>;
    return { body: stream, contentType };
  } catch {
    return null;
  }
}

async function deleteLocalUpload(
  key: string,
  isValidKey: (candidate: string) => boolean
): Promise<boolean> {
  const target = localUploadPath(key, isValidKey);
  try {
    await fs.promises.unlink(target);
    return true;
  } catch {
    return false;
  }
}

async function putR2Object(
  config: R2Config,
  input: {
    key: string;
    bytes: Uint8Array;
    contentType: string;
    cacheControl: string;
    logLabel: string;
  }
): Promise<void> {
  const client = getR2Client(config);
  try {
    await client.send(
      new PutObjectCommand({
        Bucket: config.bucketName,
        Key: input.key,
        Body: input.bytes,
        ContentType: input.contentType,
        CacheControl: input.cacheControl,
      }),
      { abortSignal: AbortSignal.timeout(R2_TIMEOUT_MS) }
    );
  } catch (err) {
    console.error(`[R2] ${input.logLabel} failed:`, err);
    throw new HttpError(502, "upload_failed");
  }
}

async function getR2Object(
  config: R2Config,
  key: string,
  logLabel: string
): Promise<{ body: ReadableStream<Uint8Array>; contentType: string } | null> {
  const client = getR2Client(config);
  try {
    const response = await client.send(
      new GetObjectCommand({
        Bucket: config.bucketName,
        Key: key,
      }),
      { abortSignal: AbortSignal.timeout(R2_TIMEOUT_MS) }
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
    console.error(`[R2] ${logLabel} failed:`, err);
    throw new HttpError(502, "upload_failed");
  }
}

async function deleteR2Object(
  config: R2Config,
  key: string,
  logLabel: string
): Promise<boolean> {
  const client = getR2Client(config);
  try {
    await client.send(
      new DeleteObjectCommand({
        Bucket: config.bucketName,
        Key: key,
      }),
      { abortSignal: AbortSignal.timeout(R2_TIMEOUT_MS) }
    );
    return true;
  } catch (err) {
    console.error(`[R2] ${logLabel} failed:`, err);
    return false;
  }
}

export async function deleteImageFromR2(keyOrUrl: string): Promise<boolean> {
  const key = isValidUploadKey(keyOrUrl) ? keyOrUrl : extractConfiguredR2Key(keyOrUrl);
  if (!key) return false;

  const config = readR2Config();
  if (!config) {
    if (process.env.NODE_ENV === "production") {
      return false;
    }
    return deleteLocalUpload(key, isValidUploadKey);
  }

  return deleteR2Object(config, key, "delete");
}

export async function uploadImageToR2(input: {
  bytes: Uint8Array;
  contentType: "image/webp" | "image/jpeg" | "image/png";
  ext: "webp" | "jpg" | "png";
  folder: UploadFolder;
}): Promise<{ key: string; url: string }> {
  const key = `${input.folder}/${crypto.randomUUID()}.${input.ext}`;
  const config = readR2Config();

  if (!config) {
    if (process.env.NODE_ENV === "production") {
      throw new HttpError(503, "storage_not_configured");
    }
    await writeLocalUpload(key, input.bytes, isValidUploadKey);
    return {
      key,
      url: resolvePublicImageUrl(key, null),
    };
  }

  await putR2Object(config, {
    key,
    bytes: input.bytes,
    contentType: input.contentType,
    cacheControl: "public, max-age=31536000, immutable",
    logLabel: "upload",
  });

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

  if (!config) {
    if (process.env.NODE_ENV === "production") {
      throw new HttpError(503, "storage_not_configured");
    }
    return readLocalUpload(key, isValidUploadKey, mimeFromUploadKey(key) ?? "application/octet-stream");
  }

  return getR2Object(config, key, "read");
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
    await writeLocalUpload(key, input.bytes, isValidPatientFileKey);
    return { key };
  }

  await putR2Object(config, {
    key,
    bytes: input.bytes,
    contentType: input.contentType,
    cacheControl: "private, no-store",
    logLabel: "patient file upload",
  });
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
    return readLocalUpload(key, isValidPatientFileKey, "application/octet-stream");
  }

  return getR2Object(config, key, "patient file read");
}

export async function deletePatientFile(key: string): Promise<boolean> {
  if (!isValidPatientFileKey(key)) return false;
  const config = readR2Config();

  if (!config) {
    if (process.env.NODE_ENV === "production") {
      return false;
    }
    return deleteLocalUpload(key, isValidPatientFileKey);
  }

  return deleteR2Object(config, key, "patient file delete");
}
