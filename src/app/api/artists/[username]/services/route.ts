import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentUsername } from "@/lib/username";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ username: string }> }
) {
  const { username } = await params;
  // Old usernames still work: they resolve to the artist's current one.
  const current = await currentUsername(username);
  const artist = current && await prisma.artistProfile.findUnique({
    where: { username: current },
    select: {
      username: true,
      displayName: true,
      services: {
        where: { isActive: true },
        select: { id: true, name: true, price: true, pricingUnit: true },
        orderBy: { price: "asc" },
      },
    },
  });

  if (!artist) {
    return NextResponse.json({ services: [] }, { status: 404 });
  }

  // Public price list: CDN may serve it for 30s, so price edits show up quickly.
  return NextResponse.json(
    { username: artist.username, displayName: artist.displayName, services: artist.services },
    { headers: { "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=120" } }
  );
}
