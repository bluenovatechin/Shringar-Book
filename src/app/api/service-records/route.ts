import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError, parseBody, requireArtist } from "@/lib/api";
import { notifyArtist } from "@/lib/notify";

/**
 * "People made ready": who was made ready, with which service (optional),
 * at which event of a client's booking.
 *
 * The main artist and every helper who accepted a day on the booking work on
 * the SAME list of events (same event names), so the team's work adds up in
 * one place:
 * - Main artist: sees every row, approves helpers' rows.
 * - Helper: can add rows to any event of a booking they accepted work on, and
 *   sees the whole team's list — but only their own rates.
 *
 * `actualAmount` is the rate per unit; row total = quantity × actualAmount.
 */

const recordInclude = {
  artist: { select: { id: true, displayName: true, username: true } },
  event: { select: { id: true, title: true, eventDate: true, bookingId: true } },
};

/** Events of a booking this artist may work on (as main artist or accepted helper). */
function teamEventWhere(artistId: string) {
  return {
    OR: [
      { mainArtistId: artistId },
      {
        booking: {
          events: {
            some: { helperInvitations: { some: { helperId: artistId, status: { in: ["ACCEPTED" as const, "COMPLETED" as const] } } } },
          },
        },
      },
    ],
  };
}

type RecordRow = Awaited<ReturnType<typeof loadBookingRecords>>[number];
function loadBookingRecords(bookingId: string) {
  return prisma.serviceExecutionRecord.findMany({
    where: { event: { bookingId } },
    include: recordInclude,
    orderBy: [{ createdAt: "asc" }],
  });
}

/** Helpers see the whole team's people, but not other artists' rates. */
function maskForHelper(records: RecordRow[], artistId: string) {
  return records.map((r) =>
    r.artistId === artistId ? r : { ...r, actualAmount: 0, agreedAmount: 0, amountHidden: true }
  );
}

export async function GET(req: Request) {
  const auth = await requireArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;
  const { searchParams } = new URL(req.url);
  const bookingId = searchParams.get("bookingId");
  const eventId = searchParams.get("eventId");

  if (bookingId) {
    // Whole team view of one client booking.
    const events = await prisma.event.findMany({
      where: { bookingId, ...teamEventWhere(artistId) },
      select: { id: true, title: true, eventDate: true, venue: true, mainArtistId: true },
      orderBy: [{ eventDate: "asc" }, { createdAt: "asc" }],
    });
    if (events.length === 0) {
      // Booking exists but has no events yet, and I am its main artist?
      const own = await prisma.booking.findFirst({ where: { id: bookingId, artistId }, select: { id: true } });
      if (!own) return jsonError("Booking not found", 404);
      return NextResponse.json({ records: [], events: [], isMain: true });
    }
    const isMain = events[0].mainArtistId === artistId;
    const records = await loadBookingRecords(bookingId);
    return NextResponse.json({
      records: isMain ? records : maskForHelper(records, artistId),
      events: events.map((e) => ({ id: e.id, title: e.title, eventDate: e.eventDate, venue: e.venue })),
      isMain,
    });
  }

  if (eventId) {
    const event = await prisma.event.findFirst({
      where: { id: eventId, ...teamEventWhere(artistId) },
      select: { id: true, mainArtistId: true },
    });
    if (!event) return jsonError("Event not found or access denied", 404);
    const isMain = event.mainArtistId === artistId;
    const records = await prisma.serviceExecutionRecord.findMany({
      where: { eventId },
      include: recordInclude,
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json({ records: isMain ? records : maskForHelper(records, artistId) });
  }

  // All rows this artist entered (own work + helper work).
  const records = await prisma.serviceExecutionRecord.findMany({
    where: { artistId },
    include: {
      ...recordInclude,
      event: { select: { id: true, title: true, eventDate: true, bookingId: true, booking: { select: { clientName: true, occasion: true } } } },
    },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  return NextResponse.json({ records });
}

const rowSchema = z.object({
  participant: z.string().trim().min(1, "Enter the person's name").max(100),
  // Service is optional: sometimes you only note WHO you made ready.
  serviceName: z.string().trim().max(150).optional().default(""),
  quantity: z.number().int().min(1).max(1000).default(1),
  actualAmount: z.number().int().min(0).max(10_000_000).default(0),
  notes: z.string().trim().max(1000).optional().nullable(),
});

const createSchema = z.object({
  eventId: z.string().min(1),
  rows: z.array(rowSchema).min(1).max(200),
});

export async function POST(req: Request) {
  const auth = await requireArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId, username } = auth.session;
  const body = await parseBody(req, createSchema);
  if (!body.ok) return body.res;
  const { eventId, rows } = body.data;

  const event = await prisma.event.findFirst({
    where: { id: eventId, ...teamEventWhere(artistId) },
    include: { booking: { select: { clientName: true } } },
  });
  if (!event) return jsonError("Event not found, or you have not accepted work for this client", 404);

  const isMain = event.mainArtistId === artistId;
  const now = new Date();
  const created = await prisma.$transaction(
    rows.map((r) =>
      prisma.serviceExecutionRecord.create({
        data: {
          eventId,
          artistId,
          participant: r.participant,
          serviceName: r.serviceName,
          quantity: r.quantity,
          agreedAmount: r.actualAmount,
          actualAmount: r.actualAmount,
          notes: r.notes || null,
          execStatus: isMain ? "APPROVED" : "SUBMITTED",
          approvalStatus: isMain ? "APPROVED" : "PENDING",
          approvedBy: isMain ? artistId : null,
          approvedAt: isMain ? now : null,
        },
        include: recordInclude,
      })
    )
  );

  if (!isMain) {
    await notifyArtist(
      event.mainArtistId,
      "Helper added people",
      `@${username} added ${new Set(rows.map((r) => r.participant.toLowerCase())).size} people for ${event.booking.clientName} · ${event.title}. Please review.`
    );
  }
  return NextResponse.json({ records: created }, { status: 201 });
}

const patchSchema = z.union([
  z.object({
    recordId: z.string().min(1),
    action: z.enum(["APPROVE", "REJECT"]),
  }),
  z.object({
    recordId: z.string().min(1),
    action: z.literal("EDIT"),
    participant: z.string().trim().min(1).max(100).optional(),
    serviceName: z.string().trim().max(150).optional(),
    quantity: z.number().int().min(1).max(1000).optional(),
    actualAmount: z.number().int().min(0).max(10_000_000).optional(),
    notes: z.string().trim().max(1000).optional().nullable(),
  }),
]);

export async function PATCH(req: Request) {
  const auth = await requireArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId, username } = auth.session;
  const body = await parseBody(req, patchSchema);
  if (!body.ok) return body.res;
  const data = body.data;

  const record = await prisma.serviceExecutionRecord.findUnique({
    where: { id: data.recordId },
    include: { event: { select: { mainArtistId: true, title: true } } },
  });
  if (!record) return jsonError("Record not found", 404);
  const isMainArtist = record.event.mainArtistId === artistId;
  const isOwner = record.artistId === artistId;

  if (data.action !== "EDIT") {
    if (!isMainArtist) return jsonError("Only the main artist can approve", 403);
    const approved = data.action === "APPROVE";
    const updated = await prisma.serviceExecutionRecord.update({
      where: { id: record.id },
      data: {
        approvalStatus: approved ? "APPROVED" : "REJECTED",
        execStatus: approved ? "APPROVED" : "REJECTED",
        approvedBy: artistId,
        approvedAt: new Date(),
      },
      include: recordInclude,
    });
    if (!isOwner) {
      await notifyArtist(
        record.artistId,
        approved ? "Work approved" : "Work not approved",
        `@${username} ${approved ? "approved" : "rejected"} ${record.serviceName} for ${record.participant ?? "a guest"} (${record.event.title}).`
      );
    }
    return NextResponse.json({ record: updated });
  }

  // EDIT: main artist can edit anything on their event; a helper can edit
  // their own rows until approved (editing sends it back for approval).
  if (!isMainArtist && !(isOwner && record.approvalStatus !== "APPROVED")) {
    return jsonError("This entry is already approved and can't be changed", 403);
  }
  const fields = {
    participant: data.participant,
    serviceName: data.serviceName,
    quantity: data.quantity,
    actualAmount: data.actualAmount,
    notes: data.notes,
  };
  const updated = await prisma.serviceExecutionRecord.update({
    where: { id: record.id },
    data: {
      ...fields,
      ...(fields.actualAmount !== undefined ? { agreedAmount: fields.actualAmount } : {}),
      ...(!isMainArtist ? { approvalStatus: "PENDING", execStatus: "SUBMITTED", approvedBy: null, approvedAt: null } : {}),
    },
    include: recordInclude,
  });
  return NextResponse.json({ record: updated });
}

const deleteSchema = z.object({ recordId: z.string().min(1) });

export async function DELETE(req: Request) {
  const auth = await requireArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;
  const body = await parseBody(req, deleteSchema);
  if (!body.ok) return body.res;

  const record = await prisma.serviceExecutionRecord.findUnique({
    where: { id: body.data.recordId },
    include: { event: { select: { mainArtistId: true } } },
  });
  if (!record) return jsonError("Record not found", 404);
  const isMainArtist = record.event.mainArtistId === artistId;
  const isOwner = record.artistId === artistId;
  if (!isMainArtist && !(isOwner && record.approvalStatus !== "APPROVED")) {
    return jsonError("Approved entries can only be removed by the main artist", 403);
  }

  await prisma.serviceExecutionRecord.delete({ where: { id: record.id } });
  return NextResponse.json({ ok: true });
}
