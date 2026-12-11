import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() || "";
  const city = searchParams.get("city")?.trim() || "";

  const artists = await prisma.artistProfile.findMany({
    where: {
      isPublished: true,
      user: { status: "ACTIVE" },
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
    orderBy: { createdAt: "desc" },
    take: 40,
  });

  return NextResponse.json({ artists });
}
