import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { HttpError, requireRole } from "@/lib/authz";
import { readJsonBody, readMultipartFile, toErrorResponse } from "@/lib/http";
import {
  detectImageType,
  MAX_COMPRESSED_UPLOAD_BYTES,
  UPLOAD_FOLDERS,
} from "@/lib/upload-validation";
import { countR2ImageReferences } from "@/server/clinic-db/shared";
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

    const { file: fileEntry, bytes, formData } = await readMultipartFile(request, {
      maxFileBytes: MAX_COMPRESSED_UPLOAD_BYTES,
      overheadBytes: MAX_MULTIPART_OVERHEAD_BYTES,
    });
    const folderEntry = formData.get("folder");

    const { folder } = uploadFieldsSchema.parse({
      folder: folderEntry == null ? undefined : folderEntry,
      fileSize: fileEntry.size,
    });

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

    if ((await countR2ImageReferences(url)) > 0) {
      return NextResponse.json({ deleted: false, inUse: true });
    }

    const deleted = await deleteImageFromR2(key);
    return NextResponse.json({ deleted });
  } catch (err) {
    return toErrorResponse(err);
  }
}
