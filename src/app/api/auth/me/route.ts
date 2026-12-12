import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireArtist } from "@/lib/api";

export async function GET(req: Request) {
  const auth = await requireArtist(req);
  if (!auth.ok) return auth.res;

  const profile = await prisma.artistProfile.findUnique({
    where: { id: auth.session.artistId },
    include: {
      user: { select: { email: true, phone: true, fullName: true, role: true, status: true } },
      bookingLinks: { where: { isActive: true }, take: 1 },
    },
  });
  if (!profile) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  return NextResponse.json({ profile });
}
