import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ username: string }> }
) {
  const { username } = await params;
  const artist = await prisma.artistProfile.findUnique({
    where: { username: username.toLowerCase() },
    select: {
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
    { displayName: artist.displayName, services: artist.services },
    { headers: { "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=120" } }
  );
}
