import { jsonError, requireArtist } from "@/lib/api";

// Photo upload is not switched on yet: no file storage (e.g. Vercel Blob) is
// connected. Answer honestly instead of pretending the file was saved.

export async function POST(req: Request) {
  const auth = await requireArtist(req);
  if (!auth.ok) return auth.res;
  return jsonError("Photo upload isn't available yet", 501);
}
