import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError, parseBody, requireActiveArtist } from "@/lib/api";
import { dateOnlySchema, parseDateOnly } from "@/lib/dates";
import { findSameDayCommitments } from "@/lib/conflicts";
import { ensureBillQuietly } from "@/lib/invoices";
import { notifyArtist } from "@/lib/notify";

export async function GET(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;

  const bookingId = new URL(req.url).searchParams.get("bookingId") || undefined;
  const events = await prisma.event.findMany({
    where: { mainArtistId: artistId, ...(bookingId ? { bookingId } : {}) },
    include: {
      helperInvitations: { include: { helper: { select: { displayName: true, username: true } } } },
      serviceRecords: true,
      booking: { select: { clientName: true, clientPhone: true, occasion: true, status: true } },
    },
    orderBy: { eventDate: "asc" },
    take: 1000,
  });
  return NextResponse.json({ events });
}

const createSchema = z.object({
  bookingId: z.string().min(1),
  titlePrefix: z.string().trim().min(2, "Enter the event name").max(120),
  dates: z.array(dateOnlySchema).min(1, "Select at least one date").max(30),
  venue: z.string().trim().max(300).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

export async function POST(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;
  const body = await parseBody(req, createSchema);
  if (!body.ok) return body.res;
  const { bookingId, titlePrefix, venue, notes } = body.data;

  // The main artist, or a helper who accepted work on this booking, may add an
  // event (e.g. "Mehndi" that wasn't in the original enquiry). The event always
  // belongs to the main artist's booking, so the whole team sees the same list.
  const booking = await prisma.booking.findFirst({
    where: {
      id: bookingId,
      OR: [
        { artistId },
        { events: { some: { helperInvitations: { some: { helperId: artistId, status: { in: ["ACCEPTED", "COMPLETED"] } } } } } },
      ],
    },
  });
  if (!booking) return jsonError("Booking not found", 404);
  const isMain = booking.artistId === artistId;
  if (!isMain && (booking.status === "CANCELLED" || booking.status === "REJECTED")) {
    return jsonError("This booking was cancelled", 409);
  }

  const dates = [...new Set(body.data.dates.map((d) => d.slice(0, 10)))]
    .sort()
    .map((d) => parseDateOnly(d)!);
  const total = dates.length;

  const created = await prisma.$transaction(
    dates.map((date, idx) =>
      prisma.event.create({
        data: {
          bookingId,
          mainArtistId: booking.artistId,
          title: total > 1 ? `${titlePrefix} (Day ${idx + 1}/${total})` : titlePrefix,
          eventDate: date,
          startTime: "00:00",
          endTime: "23:59",
          venue: venue || null,
          notes: notes || null,
        },
      })
    )
  );

  // For an already-confirmed booking, tell the artist what else is on those days
  // (information only — nothing is blocked).
  if (!isMain) {
    await notifyArtist(
      booking.artistId,
      "Helper added an event",
      `@${auth.session.username} added "${titlePrefix}" to ${booking.clientName}'s booking.`
    );
    return NextResponse.json({ events: created, sameDay: [] }, { status: 201 });
  }

  const sameDay =
    booking.status === "CONFIRMED"
      ? await findSameDayCommitments(artistId, dates, { excludeBookingId: booking.id })
      : [];

  return NextResponse.json({ events: created, sameDay }, { status: 201 });
}

const patchSchema = z.object({
  eventId: z.string().min(1),
  title: z.string().trim().min(2).max(120).optional(),
  eventDate: dateOnlySchema.optional(),
  venue: z.string().trim().max(300).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

export async function PATCH(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;
  const body = await parseBody(req, patchSchema);
  if (!body.ok) return body.res;
  const { eventId, title, eventDate, venue, notes } = body.data;

  // The main artist, or a helper who accepted work on this booking (they may be
  // the one at the client's place and fix a name or date on the spot).
  const event = await prisma.event.findFirst({
    where: {
      id: eventId,
      OR: [
        { mainArtistId: artistId },
        { booking: { events: { some: { helperInvitations: { some: { helperId: artistId, status: { in: ["ACCEPTED", "COMPLETED"] } } } } } } },
      ],
    },
    include: {
      booking: { select: { id: true, status: true, clientName: true } },
      helperInvitations: { where: { status: { in: ["PENDING", "ACCEPTED"] } }, select: { helperId: true } },
    },
  });
  if (!event) return jsonError("Event not found", 404);
  const isMain = event.mainArtistId === artistId;
  if (!isMain && (event.booking.status === "CANCELLED" || event.booking.status === "REJECTED")) {
    return jsonError("This booking was cancelled", 409);
  }

  const newDate = eventDate ? parseDateOnly(eventDate)! : undefined;
  const updated = await prisma.event.update({
    where: { id: event.id },
    data: {
      ...(title !== undefined ? { title } : {}),
      ...(newDate ? { eventDate: newDate } : {}),
      ...(venue !== undefined ? { venue: venue || null } : {}),
      ...(notes !== undefined ? { notes: notes || null } : {}),
    },
  });

  const dateChanged = newDate && newDate.getTime() !== event.eventDate.getTime();
  if (dateChanged) {
    for (const inv of event.helperInvitations) {
      if (inv.helperId === artistId) continue;
      await notifyArtist(inv.helperId, "Event date changed", `@${auth.session.username} moved "${updated.title}" to ${eventDate}.`);
    }
  }
  if (!isMain) {
    await notifyArtist(
      event.mainArtistId,
      "Helper changed an event",
      `@${auth.session.username} changed "${event.title}" for ${event.booking.clientName}${dateChanged ? ` (new date ${eventDate})` : ""}.`
    );
  }
  const sameDay =
    isMain && dateChanged && event.booking.status === "CONFIRMED"
      ? await findSameDayCommitments(artistId, [newDate], { excludeBookingId: event.booking.id })
      : [];

  if (event.booking.status === "CONFIRMED") await ensureBillQuietly(event.booking.id);
  return NextResponse.json({ event: updated, sameDay });
}

const deleteSchema = z.object({ eventId: z.string().min(1) });

export async function DELETE(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;
  const body = await parseBody(req, deleteSchema);
  if (!body.ok) return body.res;

  const event = await prisma.event.findFirst({
    where: { id: body.data.eventId, mainArtistId: artistId },
    include: { helperInvitations: { where: { status: { in: ["PENDING", "ACCEPTED"] } }, select: { helperId: true } } },
  });
  if (!event) return jsonError("Event not found", 404);

  await prisma.event.delete({ where: { id: event.id } });
  await ensureBillQuietly(event.bookingId);
  for (const inv of event.helperInvitations) {
    await notifyArtist(inv.helperId, "Event removed", `@${auth.session.username} removed "${event.title}" that you were helping with.`);
  }
  return NextResponse.json({ ok: true });
}
