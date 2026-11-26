import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/http";
import { isValidUploadKey, mimeFromUploadKey } from "@/lib/upload-validation";
import { getImageFromR2 } from "@/server/r2";

export const PUBLIC_ROUTE =
  "serves public uploaded clinic and clinician images by validated UUID key when R2_PUBLIC_URL is not configured";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ key: string[] }> }
) {
  try {
    const { key: segments } = await params;
    const key = Array.isArray(segments) ? segments.join("/") : "";

    if (!isValidUploadKey(key)) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    const expectedMime = mimeFromUploadKey(key);
    if (!expectedMime) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    const obj = await getImageFromR2(key);
    if (!obj) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    return new NextResponse(obj.body, {
      status: 200,
      headers: {
        "Content-Type": expectedMime,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
