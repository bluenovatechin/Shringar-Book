import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { revokeAllSessions } from "@/lib/auth";
import { parseBody, requireAdmin } from "@/lib/api";

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim().slice(0, 100);
  const statusParam = searchParams.get("status");
  const status = statusParam === "ACTIVE" || statusParam === "SUSPENDED" ? statusParam : undefined;

  const artists = await prisma.user.findMany({
    where: {
      role: "ARTIST",
      ...(status ? { status } : {}),
      ...(q
        ? {
            OR: [
              { fullName: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
              { artistProfile: { username: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      email: true,
      phone: true,
      fullName: true,
      status: true,
      createdAt: true,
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
    take: 200,
  });

  const [total, active, suspended, published] = await Promise.all([
    prisma.user.count({ where: { role: "ARTIST" } }),
    prisma.user.count({ where: { role: "ARTIST", status: "ACTIVE" } }),
    prisma.user.count({ where: { role: "ARTIST", status: "SUSPENDED" } }),
    prisma.artistProfile.count({ where: { isPublished: true } }),
  ]);

  return NextResponse.json({ artists, stats: { total, active, suspended, published } });
}

const patchSchema = z.object({
  userId: z.string().min(1),
  status: z.enum(["ACTIVE", "SUSPENDED"]),
});

export async function PATCH(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, patchSchema);
  if (!body.ok) return body.res;

  const updated = await prisma.user.update({
    where: { id: body.data.userId },
    data: { status: body.data.status },
    select: { id: true, email: true, fullName: true, role: true, status: true },
  });
  // Suspension takes effect immediately in every tab.
  if (body.data.status === "SUSPENDED") await revokeAllSessions(updated.id);

  return NextResponse.json({ user: updated });
}
