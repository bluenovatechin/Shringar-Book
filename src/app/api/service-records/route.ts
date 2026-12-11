import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const recordSchema = z.object({
  eventId: z.string(),
  serviceName: z.string().min(1),
  participant: z.string().optional(),
  quantity: z.number().int().min(1).default(1),
  actualAmount: z.number().int().min(0),
  notes: z.string().optional(),
});

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const eventId = searchParams.get("eventId");

  if (eventId) {
    // Check access: main artist OR helper with accepted invitation
    const event = await prisma.event.findFirst({
      where: {
        id: eventId,
        OR: [
          { mainArtistId: session.artistId },
          { helperInvitations: { some: { helperId: session.artistId, status: "ACCEPTED" } } },
        ],
      },
    });
    if (!event) return NextResponse.json({ error: "Event not found or access denied" }, { status: 404 });

    const records = await prisma.serviceExecutionRecord.findMany({
      where: { eventId },
      include: { artist: { select: { displayName: true, username: true } } },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ records });
  }

  // Return all records for current artist
  const records = await prisma.serviceExecutionRecord.findMany({
    where: { artistId: session.artistId },
    include: {
      event: {
        select: {
          title: true,
          eventDate: true,
          booking: { select: { clientName: true, occasion: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ records });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();

  // Handle approve/reject
  if (body.action === "APPROVE" || body.action === "REJECT") {
    const record = await prisma.serviceExecutionRecord.findFirst({
      where: {
        id: body.recordId,
        event: { mainArtistId: session.artistId },
      },
    });
    if (!record) return NextResponse.json({ error: "Record not found" }, { status: 404 });

    const updated = await prisma.serviceExecutionRecord.update({
      where: { id: body.recordId },
      data: {
        approvalStatus: body.action === "APPROVE" ? "APPROVED" : "REJECTED",
        execStatus: body.action === "APPROVE" ? "APPROVED" : "REJECTED",
        approvedBy: session.artistId,
        approvedAt: new Date(),
      },
    });
    return NextResponse.json({ record: updated });
  }

  const parsed = recordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input" }, { status: 400 });
  }

  const { eventId, serviceName, participant, quantity, actualAmount, notes } = parsed.data;

  // Verify access to this event
  const event = await prisma.event.findFirst({
    where: {
      id: eventId,
      OR: [
        { mainArtistId: session.artistId },
        { helperInvitations: { some: { helperId: session.artistId, status: "ACCEPTED" } } },
      ],
    },
  });
  if (!event) return NextResponse.json({ error: "Event not found or access denied" }, { status: 404 });

  // Main artist records are auto-approved
  const isMainArtist = event.mainArtistId === session.artistId;

  const record = await prisma.serviceExecutionRecord.create({
    data: {
      eventId,
      artistId: session.artistId,
      serviceName,
      participant: participant || null,
      quantity,
      agreedAmount: actualAmount,
      actualAmount,
      execStatus: isMainArtist ? "APPROVED" : "SUBMITTED",
      approvalStatus: isMainArtist ? "APPROVED" : "PENDING",
      approvedBy: isMainArtist ? session.artistId : null,
      approvedAt: isMainArtist ? new Date() : null,
      notes: notes || null,
    },
  });

  return NextResponse.json({ record }, { status: 201 });
}

export async function DELETE(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { recordId } = await req.json();

  const record = await prisma.serviceExecutionRecord.findFirst({
    where: { id: recordId, artistId: session.artistId },
  });
  if (!record) return NextResponse.json({ error: "Record not found" }, { status: 404 });

  await prisma.serviceExecutionRecord.delete({ where: { id: recordId } });
  return NextResponse.json({ ok: true });
}
