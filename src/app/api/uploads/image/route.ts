import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { HttpError, requireRole } from "@/lib/authz";
import { readJsonBody, toErrorResponse } from "@/lib/http";
import prisma from "@/lib/prisma";
import {
  detectImageType,
  MAX_COMPRESSED_UPLOAD_BYTES,
  UPLOAD_FOLDERS,
} from "@/lib/upload-validation";
import { deleteImageFromR2, extractConfiguredR2Key, uploadImageToR2 } from "@/server/r2";

const MAX_MULTIPART_OVERHEAD_BYTES = 64 * 1024;

const uploadFieldsSchema = z.object({
  folder: z.enum(UPLOAD_FOLDERS).default("doctors"),
  fileSize: z.number().int().positive().max(MAX_COMPRESSED_UPLOAD_BYTES),
});

const deleteImageSchema = z.object({
  url: z.string().trim().min(1).max(1000),
});

export async function POST(request: NextRequest) {
  try {
    await requireRole(request, ["admin"]);

    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader !== null) {
      const declared = Number(contentLengthHeader);
      if (
        Number.isFinite(declared) &&
        declared > MAX_COMPRESSED_UPLOAD_BYTES + MAX_MULTIPART_OVERHEAD_BYTES
      ) {
        throw new HttpError(413, "payload_too_large");
      }
    }

    const formData = await request.formData();
    const fileEntry = formData.get("file");
    const folderEntry = formData.get("folder");

    if (!(fileEntry instanceof File)) {
      throw new HttpError(400, "invalid_input");
    }
    if (fileEntry.size > MAX_COMPRESSED_UPLOAD_BYTES) {
      throw new HttpError(413, "payload_too_large");
    }

    const { folder } = uploadFieldsSchema.parse({
      folder: folderEntry == null ? undefined : folderEntry,
      fileSize: fileEntry.size,
    });

    const bytes = new Uint8Array(await fileEntry.arrayBuffer());
    if (bytes.byteLength <= 0) {
      throw new HttpError(400, "invalid_input");
    }
    if (bytes.byteLength > MAX_COMPRESSED_UPLOAD_BYTES) {
      throw new HttpError(413, "payload_too_large");
    }

    const detected = detectImageType(bytes);
    if (!detected) {
      throw new HttpError(400, "invalid_image_type");
    }

    const uploaded = await uploadImageToR2({
      bytes,
      contentType: detected.mime,
      ext: detected.ext,
      folder,
    });

    return NextResponse.json(
      {
        key: uploaded.key,
        url: uploaded.url,
        contentType: detected.mime,
        bytes: bytes.byteLength,
      },
      { status: 201 }
    );
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireRole(request, ["admin"]);
    const body = await readJsonBody(request);
    const { url } = deleteImageSchema.parse(body);

    const key = extractConfiguredR2Key(url);
    if (!key) {
      return NextResponse.json({ deleted: false });
    }

    const [doctorRefs, serviceRefs, userRefs] = await Promise.all([
      prisma.doctor.count({ where: { image: url } }),
      prisma.service.count({ where: { image: url } }),
      prisma.user.count({ where: { image: url } }),
    ]);

    if (doctorRefs + serviceRefs + userRefs > 0) {
      return NextResponse.json({ deleted: false, inUse: true });
    }

    const deleted = await deleteImageFromR2(key);
    return NextResponse.json({ deleted });
  } catch (err) {
    return toErrorResponse(err);
  }
}
