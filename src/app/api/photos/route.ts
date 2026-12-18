import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError, parseBody, requireActiveArtist } from "@/lib/api";
import { MAX_PHOTO_BYTES, MAX_PHOTOS, photoUrl, sniffImageType } from "@/lib/photos";

/** The artist's own profile photos (max 3). The main one is also the profile picture. */
export async function GET(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;
  const [photos, profile] = await Promise.all([
    prisma.portfolioImage.findMany({ where: { artistId }, select: { id: true, caption: true, createdAt: true }, orderBy: { createdAt: "asc" } }),
    prisma.artistProfile.findUnique({ where: { id: artistId }, select: { profileImage: true } }),
  ]);
  return NextResponse.json({
    photos: photos.map((p) => ({ ...p, url: photoUrl(p.id), isMain: profile?.profileImage === photoUrl(p.id) })),
    max: MAX_PHOTOS,
  });
}

/** Upload one photo (multipart field "file"). */
export async function POST(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;

  let file: FormDataEntryValue | null;
  try {
    file = (await req.formData()).get("file");
  } catch {
    return jsonError("Choose a photo to upload", 400);
  }
  if (!(file instanceof File)) return jsonError("Choose a photo to upload", 400);
  if (file.size > MAX_PHOTO_BYTES) return jsonError("Photo is larger than 3 MB", 413);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const mimeType = sniffImageType(bytes);
  if (!mimeType) return jsonError("Only JPG, PNG or WebP photos can be uploaded", 415);

  const limitMsg = `You can have up to ${MAX_PHOTOS} photos. Remove one first.`;
  if ((await prisma.portfolioImage.count({ where: { artistId } })) >= MAX_PHOTOS) return jsonError(limitMsg, 409);

  // No long transaction here: sending the bytes can be slow on a weak connection, and
  // nothing should stay locked meanwhile. The photo row and its bytes go in one insert.
  const id = randomBytes(12).toString("hex");
  const url = photoUrl(id);
  const created = await prisma.portfolioImage.create({
    data: { id, artistId, imageUrl: url, isPublic: true, photo: { create: { bytes, mimeType, size: bytes.length } } },
    select: { createdAt: true },
  });
  // Two uploads at the same moment could both pass the check above: keep the earliest
  // MAX_PHOTOS and remove this one if it came later.
  const earlier = await prisma.portfolioImage.count({
    where: { artistId, OR: [{ createdAt: { lt: created.createdAt } }, { createdAt: created.createdAt, id: { lt: id } }] },
  });
  if (earlier >= MAX_PHOTOS) {
    await prisma.portfolioImage.delete({ where: { id } }).catch(() => {});
    return jsonError(limitMsg, 409);
  }
  // The first photo becomes the profile picture automatically.
  await prisma.artistProfile.updateMany({
    where: { id: artistId, OR: [{ profileImage: null }, { profileImage: "" }] },
    data: { profileImage: url },
  });
  const result = { id, url };
  return NextResponse.json({ photo: result }, { status: 201 });
}

const patchSchema = z.object({ photoId: z.string().min(1), action: z.literal("MAIN") });

/** Make a photo the main (profile) picture. */
export async function PATCH(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, patchSchema);
  if (!body.ok) return body.res;
  const photo = await prisma.portfolioImage.findFirst({ where: { id: body.data.photoId, artistId: auth.session.artistId }, select: { id: true } });
  if (!photo) return jsonError("Photo not found", 404);
  await prisma.artistProfile.update({ where: { id: auth.session.artistId }, data: { profileImage: photoUrl(photo.id) } });
  return NextResponse.json({ ok: true });
}

const deleteSchema = z.object({ photoId: z.string().min(1) });

export async function DELETE(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;
  const body = await parseBody(req, deleteSchema);
  if (!body.ok) return body.res;

  const ok = await prisma.$transaction(async (tx) => {
    const photo = await tx.portfolioImage.findFirst({ where: { id: body.data.photoId, artistId }, select: { id: true } });
    if (!photo) return false;
    await tx.portfolioImage.delete({ where: { id: photo.id } }); // photo bytes go with it
    const profile = await tx.artistProfile.findUnique({ where: { id: artistId }, select: { profileImage: true } });
    if (profile?.profileImage === photoUrl(photo.id)) {
      // The main photo was removed: use the next one, if any.
      const next = await tx.portfolioImage.findFirst({ where: { artistId }, orderBy: { createdAt: "asc" }, select: { id: true } });
      await tx.artistProfile.update({ where: { id: artistId }, data: { profileImage: next ? photoUrl(next.id) : null } });
    }
    return true;
  }, { timeout: 20000, maxWait: 10000 });
  if (!ok) return jsonError("Photo not found", 404);
  return NextResponse.json({ ok: true });
}
