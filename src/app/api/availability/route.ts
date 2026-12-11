import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const blockSchema = z.object({
  blockDate: z.string(),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  reason: z.string().optional(),
});

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const year = parseInt(searchParams.get("year") ?? String(new Date().getFullYear()));
  const month = parseInt(searchParams.get("month") ?? String(new Date().getMonth() + 1));

  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 0, 23, 59, 59);

  const [blocks, events] = await Promise.all([
    prisma.availabilityBlock.findMany({
      where: {
        artistId: session.artistId,
        blockDate: { gte: start, lte: end },
      },
      orderBy: { blockDate: "asc" },
    }),
    prisma.event.findMany({
      where: {
        OR: [
          { mainArtistId: session.artistId },
          {
            helperInvitations: {
              some: { helperId: session.artistId, status: "ACCEPTED" },
            },
          },
        ],
        eventDate: { gte: start, lte: end },
      },
      include: {
        booking: { select: { clientName: true, occasion: true, status: true } },
        helperInvitations: {
          where: { helperId: session.artistId },
          select: { status: true },
        },
      },
      orderBy: { eventDate: "asc" },
    }),
  ]);

  return NextResponse.json({ blocks, events });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const parsed = blockSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input" }, { status: 400 });
  }

  const { blockDate, startTime, endTime, reason } = parsed.data;

  const block = await prisma.availabilityBlock.create({
    data: {
      artistId: session.artistId,
      blockDate: new Date(blockDate),
      startTime: startTime || null,
      endTime: endTime || null,
      reason: reason || null,
    },
  });

  return NextResponse.json({ block }, { status: 201 });
}

export async function DELETE(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { blockId } = await req.json();

  const block = await prisma.availabilityBlock.findFirst({
    where: { id: blockId, artistId: session.artistId },
  });
  if (!block) return NextResponse.json({ error: "Block not found" }, { status: 404 });

  await prisma.availabilityBlock.delete({ where: { id: blockId } });
  return NextResponse.json({ ok: true });
}
