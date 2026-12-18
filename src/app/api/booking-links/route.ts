import { NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError, parseBody, requireActiveArtist } from "@/lib/api";

export async function GET(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;

  const links = await prisma.bookingLink.findMany({
    where: { artistId: auth.session.artistId },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ links });
}

const createSchema = z.object({ label: z.string().trim().max(100).optional() });

export async function POST(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, createSchema);
  if (!body.ok) return body.res;

  const link = await prisma.bookingLink.create({
    data: {
      artistId: auth.session.artistId,
      token: crypto.randomBytes(8).toString("hex"),
      label: body.data.label || "Booking Link",
      isActive: true,
    },
  });
  return NextResponse.json({ link }, { status: 201 });
}

const patchSchema = z.object({
  linkId: z.string().min(1),
  isActive: z.boolean().optional(),
  label: z.string().trim().max(100).optional(),
});

export async function PATCH(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, patchSchema);
  if (!body.ok) return body.res;
  const { linkId, ...data } = body.data;

  const link = await prisma.bookingLink.findFirst({ where: { id: linkId, artistId: auth.session.artistId } });
  if (!link) return jsonError("Link not found", 404);

  const updated = await prisma.bookingLink.update({ where: { id: link.id }, data });
  return NextResponse.json({ link: updated });
}
