import { NextResponse } from "next/server";
import { jsonError, requireArtist } from "@/lib/api";

// File upload — object storage is not configured yet.
// Returns a placeholder response until an S3-compatible bucket is connected.

export async function GET() {
  return NextResponse.json({ ok: true, buckets: [], message: "Storage not configured" });
}

const MAX_BYTES = 10 * 1024 * 1024;

export async function POST(req: Request) {
  const auth = await requireArtist(req);
  if (!auth.ok) return auth.res;

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) return jsonError("No file provided", 400);
    if (file.size > MAX_BYTES) return jsonError("File is larger than 10 MB", 413);

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100);
    const key = `artists/${auth.session.artistId}/${Date.now()}-${safeName}`;
    return NextResponse.json(
      { ok: true, key, url: null, message: "Storage not configured — file not saved" },
      { status: 201 }
    );
  } catch (err) {
    console.error("Upload error:", err);
    return jsonError("Upload failed", 500);
  }
}
