import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const eventSchema = z.object({
  bookingId: z.string(),
  title: z.string().min(2),
  eventDate: z.string(),
  startTime: z.string().optional().default("00:00"),
  endTime: z.string().optional().default("23:59"),
  venue: z.string().optional(),
  notes: z.string().optional(),
});

// Schema for creating multiple events at once
const multiEventSchema = z.object({
  bookingId: z.string(),
  titlePrefix: z.string().min(2),
  dates: z.array(z.string()).min(1).max(30),
  venue: z.string().optional(),
  notes: z.string().optional(),
});

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const bookingId = searchParams.get("bookingId");

  const where = bookingId
    ? { bookingId, mainArtistId: session.artistId }
    : { mainArtistId: session.artistId };

  const events = await prisma.event.findMany({
    where,
    include: {
      helperInvitations: {
        include: { helper: { select: { displayName: true, username: true } } },
      },
      serviceRecords: true,
      booking: { select: { clientName: true, clientPhone: true, occasion: true, status: true } },
    },
    orderBy: { eventDate: "asc" },
  });

  return NextResponse.json({ events });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();

  // Multi-date creation
  if (body.dates && Array.isArray(body.dates)) {
    const parsed = multiEventSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input" }, { status: 400 });
    }

    const { bookingId, titlePrefix, dates, venue, notes } = parsed.data;

    const booking = await prisma.booking.findFirst({
      where: { id: bookingId, artistId: session.artistId },
    });
    if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });

    const sortedDates = [...dates].sort();
    const total = sortedDates.length;

    const created = await prisma.$transaction(
      sortedDates.map((date, idx) =>
        prisma.event.create({
          data: {
            bookingId,
            mainArtistId: session.artistId,
            title: total > 1 ? `${titlePrefix} (Day ${idx + 1}/${total})` : titlePrefix,
            eventDate: new Date(date),
            startTime: "00:00",
            endTime: "23:59",
            venue: venue || null,
            notes: notes || null,
          },
        })
      )
    );

    return NextResponse.json({ events: created }, { status: 201 });
  }

  // Single event creation
  const parsed = eventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input" }, { status: 400 });
  }

  const { bookingId, title, eventDate, startTime, endTime, venue, notes } = parsed.data;

  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, artistId: session.artistId },
  });
  if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });

  const event = await prisma.event.create({
    data: {
      bookingId,
      mainArtistId: session.artistId,
      title,
      eventDate: new Date(eventDate),
      startTime: startTime || "00:00",
      endTime: endTime || "23:59",
      venue: venue || null,
      notes: notes || null,
    },
  });

  return NextResponse.json({ event }, { status: 201 });
}

export async function DELETE(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { eventId } = await req.json();

  const event = await prisma.event.findFirst({
    where: { id: eventId, mainArtistId: session.artistId },
  });
  if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });

  await prisma.event.delete({ where: { id: eventId } });
  return NextResponse.json({ ok: true });
}
