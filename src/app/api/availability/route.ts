import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError, parseBody, requireActiveArtist } from "@/lib/api";
import { dateOnlySchema, parseDateOnly } from "@/lib/dates";

/** Calendar month: blocked days + events (own and helper jobs). All dates in UTC days. */
export async function GET(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;

  const { searchParams } = new URL(req.url);
  const now = new Date();
  const year = Number(searchParams.get("year")) || now.getUTCFullYear();
  const monthRaw = Number(searchParams.get("month")) || now.getUTCMonth() + 1;
  const month = Math.min(12, Math.max(1, monthRaw));
  const range = { gte: new Date(Date.UTC(year, month - 1, 1)), lt: new Date(Date.UTC(year, month, 1)) };

  const [blocks, events] = await Promise.all([
    prisma.availabilityBlock.findMany({
      where: { artistId, blockDate: range },
      orderBy: { blockDate: "asc" },
    }),
    prisma.event.findMany({
      where: {
        eventDate: range,
        OR: [
          { mainArtistId: artistId, booking: { status: { notIn: ["CANCELLED", "REJECTED"] } } },
          { helperInvitations: { some: { helperId: artistId, status: "ACCEPTED" } } },
        ],
      },
      select: {
        id: true,
        title: true,
        eventDate: true,
        venue: true,
        mainArtistId: true,
        mainArtist: { select: { displayName: true } },
        booking: { select: { id: true, clientName: true, occasion: true, status: true } },
        _count: { select: { serviceRecords: true } },
      },
      orderBy: { eventDate: "asc" },
    }),
  ]);

  return NextResponse.json({
    blocks,
    events: events.map((e) => ({
      ...e,
      role: e.mainArtistId === artistId ? "MAIN" : "HELPER",
    })),
  });
}

const blockSchema = z.object({
  blockDate: dateOnlySchema,
  reason: z.string().trim().max(200).optional().nullable(),
});

export async function POST(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;
  const body = await parseBody(req, blockSchema);
  if (!body.ok) return body.res;

  const blockDate = parseDateOnly(body.data.blockDate)!;
  const existing = await prisma.availabilityBlock.findFirst({ where: { artistId, blockDate } });
  if (existing) return jsonError("This day is already blocked", 409);

  // Whole-day blocks only (times are not used in the product).
  const block = await prisma.availabilityBlock.create({
    data: { artistId, blockDate, startTime: null, endTime: null, reason: body.data.reason || null },
  });
  return NextResponse.json({ block }, { status: 201 });
}

const deleteSchema = z.object({ blockId: z.string().min(1) });

export async function DELETE(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;
  const body = await parseBody(req, deleteSchema);
  if (!body.ok) return body.res;

  const result = await prisma.availabilityBlock.deleteMany({ where: { id: body.data.blockId, artistId } });
  if (result.count === 0) return jsonError("Block not found", 404);
  return NextResponse.json({ ok: true });
}
