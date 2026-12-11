import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkArtistConflict } from "@/lib/conflicts";

const VALID_STATUSES = [
  "NEW_ENQUIRY", "UNDER_REVIEW", "AVAILABILITY_APPROVED", "QUOTATION_DRAFT",
  "QUOTATION_SENT", "NEGOTIATION", "AWAITING_CONFIRMATION", "CONFIRMED",
  "COMPLETED", "CANCELLED", "REJECTED",
];

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const clientId = searchParams.get("clientId");

  const bookings = await prisma.booking.findMany({
    where: {
      artistId: session.artistId,
      ...(status ? { status: status as "CONFIRMED" } : {}),
      ...(clientId ? { clientId } : {}),
    },
    include: {
      events: true,
      quotations: { orderBy: { version: "desc" }, take: 1 },
      invoices: { include: { payments: true }, take: 1 },
      client: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ bookings });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { clientName, clientPhone, clientEmail, occasion, city, eventAddress, requirements, notes, clientId } = body;

  if (!clientName || !clientPhone) {
    return NextResponse.json({ error: "Client name and phone are required" }, { status: 400 });
  }

  const booking = await prisma.booking.create({
    data: {
      artistId: session.artistId,
      clientId: clientId || null,
      clientName,
      clientPhone,
      clientEmail: clientEmail || null,
      occasion: occasion || null,
      city: city || null,
      eventAddress: eventAddress || null,
      requirements: requirements || null,
      notes: notes || null,
      status: "NEW_ENQUIRY",
    },
  });

  return NextResponse.json({ booking }, { status: 201 });
}

export async function PATCH(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { bookingId, status, forceOverride, notes, clientId } = await req.json();

  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, artistId: session.artistId },
    include: { events: true },
  });
  if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });

  if (status && !VALID_STATUSES.includes(status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  if (status === "CONFIRMED" && !forceOverride) {
    for (const ev of booking.events) {
      const conflict = await checkArtistConflict(
        session.artistId, ev.eventDate, ev.startTime, ev.endTime, ev.id
      );
      if (conflict.hasConflict) {
        return NextResponse.json(
          { error: `Schedule conflict: ${conflict.reason}`, conflict: true },
          { status: 409 }
        );
      }
    }
  }

  const updated = await prisma.booking.update({
    where: { id: booking.id },
    data: {
      ...(status ? { status } : {}),
      ...(notes !== undefined ? { notes } : {}),
      ...(clientId !== undefined ? { clientId } : {}),
    },
    include: {
      events: true,
      quotations: { orderBy: { version: "desc" }, take: 1 },
      invoices: { include: { payments: true }, take: 1 },
    },
  });

  return NextResponse.json({ booking: updated });
}

export async function DELETE(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { bookingId } = await req.json();
  if (!bookingId) return NextResponse.json({ error: "bookingId required" }, { status: 400 });

  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, artistId: session.artistId },
  });
  if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });

  if (booking.status === "CONFIRMED") {
    return NextResponse.json(
      { error: "Cannot delete a confirmed booking. Cancel it first from status actions." },
      { status: 400 }
    );
  }

  await prisma.booking.delete({ where: { id: bookingId } });
  return NextResponse.json({ ok: true });
}
