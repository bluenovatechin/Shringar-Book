import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { listStorageBuckets, uploadObject } from "@/lib/storage";

export async function GET() {
  try {
    const buckets = await listStorageBuckets();
    return NextResponse.json({ ok: true, buckets: buckets.map((b) => b.Name) });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String(err) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) return NextResponse.json({ error: "No file provided" }, { status: 400 });

    const buckets = await listStorageBuckets();
    const bucketName = buckets[0]?.Name;
    if (!bucketName) {
      return NextResponse.json({ error: "No storage bucket provisioned" }, { status: 500 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const key = `artists/${session.artistId}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    await uploadObject(bucketName, key, buffer, file.type || "application/octet-stream");

    return NextResponse.json({ ok: true, bucket: bucketName, key }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
