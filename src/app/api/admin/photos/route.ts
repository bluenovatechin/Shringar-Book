import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError, parseBody, requireAdmin } from "@/lib/api";
import { logAdminAction } from "@/lib/audit";
import { photoUrl } from "@/lib/photos";

const schema = z.object({ photoId: z.string().min(1).max(64) });

/** Remove an artist's photo (e.g. an unsuitable one). If it was their main photo, the next one takes over. */
export async function DELETE(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, schema);
  if (!body.ok) return body.res;

  const photo = await prisma.portfolioImage.findUnique({
    where: { id: body.data.photoId },
    select: { id: true, imageUrl: true, artistId: true, artist: { select: { username: true, profileImage: true, user: { select: { id: true } } } } },
  });
  if (!photo) return jsonError("Photo not found", 404);

  await prisma.$transaction(async (tx) => {
    await tx.portfolioImage.delete({ where: { id: photo.id } }); // the photo bytes go with it
    const wasMain = photo.artist.profileImage === photo.imageUrl || photo.artist.profileImage === photoUrl(photo.id);
    if (wasMain) {
      const next = await tx.portfolioImage.findFirst({ where: { artistId: photo.artistId }, orderBy: { createdAt: "asc" }, select: { id: true, imageUrl: true } });
      await tx.artistProfile.update({ where: { id: photo.artistId }, data: { profileImage: next ? next.imageUrl || photoUrl(next.id) : null } });
    }
  });

  await logAdminAction(auth.session, {
    action: "artist.photo_remove",
    targetType: "artist",
    targetId: photo.artist.user.id,
    summary: `Removed a photo of @${photo.artist.username}`,
  });
  return NextResponse.json({ ok: true });
}
