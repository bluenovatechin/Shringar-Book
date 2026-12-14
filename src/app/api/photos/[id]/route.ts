import { prisma } from "@/lib/prisma";

/**
 * Serve a profile photo. Photos are public (they're shown on the artist's
 * public page). A photo's id never changes content — a new upload gets a new
 * id — so phones and the CDN may keep it for a year.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-z0-9]{10,40}$/i.test(id)) return new Response("Not found", { status: 404 });
  const photo = await prisma.photoData.findUnique({
    where: { id },
    select: { bytes: true, mimeType: true, image: { select: { isPublic: true } } },
  });
  if (!photo || !photo.image.isPublic) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(photo.bytes), {
    headers: {
      "Content-Type": photo.mimeType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
