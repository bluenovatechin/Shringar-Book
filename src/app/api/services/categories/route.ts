import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError, parseBody, requireArtist } from "@/lib/api";
import { CATEGORY_MAX, DEFAULT_CATEGORY, cleanCategory, sameCategory } from "@/lib/serviceGroups";

const name = z.string().max(CATEGORY_MAX * 2).transform(cleanCategory);

const schema = z.union([
  /** Rename a group: every service in it moves to the new name (joins that group if it exists). */
  z.object({ rename: z.object({ from: name, to: name.pipe(z.string().min(1, "Enter a group name")) }) }),
  /** The artist's order for their groups. */
  z.object({ order: z.array(name).max(100) }),
]);

export async function PATCH(req: Request) {
  const auth = await requireArtist(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, schema);
  if (!body.ok) return body.res;
  const { artistId } = auth.session;

  if ("order" in body.data) {
    // Drop blanks and repeats so the saved order stays clean.
    const seen = new Set<string>();
    const order = body.data.order.filter((c) => c && !seen.has(c.toLowerCase()) && seen.add(c.toLowerCase()));
    await prisma.artistProfile.update({ where: { id: artistId }, data: { serviceCategoryOrder: order } });
    return NextResponse.json({ ok: true, order });
  }

  const { from, to } = body.data.rename;
  if (from === to) return NextResponse.json({ ok: true, moved: 0 });
  const fromIsDefault = !from || sameCategory(from, DEFAULT_CATEGORY);

  // Services saved before groups existed (null) belong to "General" too.
  const { count } = await prisma.artistService.updateMany({
    where: {
      artistId,
      OR: [
        ...(from ? [{ category: { equals: from, mode: "insensitive" as const } }] : []),
        ...(fromIsDefault ? [{ category: null }, { category: "" }] : []),
      ],
    },
    data: { category: sameCategory(to, DEFAULT_CATEGORY) ? null : to },
  });
  if (count === 0) return jsonError("That group has no services", 404);

  // Keep the group in the same place in the artist's order.
  const profile = await prisma.artistProfile.findUnique({ where: { id: artistId }, select: { serviceCategoryOrder: true } });
  const current = profile?.serviceCategoryOrder ?? [];
  if (current.some((c) => sameCategory(c, from || DEFAULT_CATEGORY))) {
    const seen = new Set<string>();
    const order = current
      .map((c) => (sameCategory(c, from || DEFAULT_CATEGORY) ? to : c))
      .filter((c) => !seen.has(c.toLowerCase()) && seen.add(c.toLowerCase()));
    await prisma.artistProfile.update({ where: { id: artistId }, data: { serviceCategoryOrder: order } });
  }
  return NextResponse.json({ ok: true, moved: count });
}
