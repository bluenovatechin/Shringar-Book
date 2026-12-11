import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";

// File upload — S3 storage not yet configured.
// Returns a placeholder response. Connect an S3-compatible bucket to enable real uploads.

export async function GET() {
  return NextResponse.json({ ok: true, buckets: [], message: "Storage not configured" });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) return NextResponse.json({ error: "No file provided" }, { status: 400 });

    // TODO: upload to S3-compatible storage when configured
    // For now return a placeholder key
    const key = `artists/${session.artistId}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    return NextResponse.json({ ok: true, key, url: null, message: "Storage not configured — file not saved" }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
