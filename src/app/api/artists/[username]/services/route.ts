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

  return NextResponse.json({
    displayName: artist.displayName,
    services: artist.services,
  });
}
