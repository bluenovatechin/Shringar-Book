import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { publicArtistWhere } from "@/lib/artistAccess";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() || "";
  const city = searchParams.get("city")?.trim() || "";

  const artists = await prisma.artistProfile.findMany({
    where: {
      ...publicArtistWhere,
      AND: [
        q
          ? {
              OR: [
                { displayName: { contains: q, mode: "insensitive" } },
                { username: { contains: q, mode: "insensitive" } },
                { bio: { contains: q, mode: "insensitive" } },
              ],
            }
          : {},
        city ? { city: { contains: city, mode: "insensitive" } } : {},
      ],
    },
    select: {
      id: true,
      username: true,
      displayName: true,
      bio: true,
      city: true,
      state: true,
      experienceYears: true,
      profileImage: true,
      services: {
        where: { isActive: true },
        select: { id: true, name: true, price: true, pricingUnit: true },
        take: 4,
      },
    },
    // Artists the admin featured come first.
    orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
    take: 40,
  });

  // Public list: let the CDN serve it for a minute (browsers always re-check).
  return NextResponse.json(
    { artists },
    { headers: { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300" } }
  );
}
