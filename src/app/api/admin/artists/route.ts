import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q") || "";
  const status = searchParams.get("status") || "";

  const artists = await prisma.user.findMany({
    where: {
      role: "ARTIST",
      ...(status ? { status: status as "ACTIVE" | "SUSPENDED" } : {}),
      ...(q ? {
        OR: [
          { fullName: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
          { artistProfile: { username: { contains: q, mode: "insensitive" } } },
        ],
      } : {}),
    },
    include: {
      artistProfile: {
        select: {
          username: true,
          city: true,
          isPublished: true,
          createdAt: true,
          _count: { select: { bookings: true, clients: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const total = await prisma.user.count({ where: { role: "ARTIST" } });
  const active = await prisma.user.count({ where: { role: "ARTIST", status: "ACTIVE" } });
  const suspended = await prisma.user.count({ where: { role: "ARTIST", status: "SUSPENDED" } });
  const published = await prisma.artistProfile.count({ where: { isPublished: true } });

  return NextResponse.json({ artists, stats: { total, active, suspended, published } });
}

export async function PATCH(req: Request) {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { userId, status } = await req.json();
  if (!userId || !["ACTIVE", "SUSPENDED"].includes(status)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: { status },
  });

  return NextResponse.json({ user: updated });
}
