import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError, parseBody, requireActiveArtist } from "@/lib/api";
import { ensureBillQuietly } from "@/lib/invoices";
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
 *   sees the whole team's list. Helpers never price: they note the person and
 *   the service (picked from the main artist's service names). Only the main
 *   artist sets rates, and on approval a helper's row takes the main artist's
 *   price for that service name.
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

function loadBookingRecords(bookingId: string) {
  return prisma.serviceExecutionRecord.findMany({
    where: { event: { bookingId } },
    include: recordInclude,
    orderBy: [{ createdAt: "asc" }],
  });
}

/** Helpers see the whole team's people, but no prices: billing is the main artist's. */
function maskForHelper<T extends { actualAmount: number; agreedAmount: number }>(records: T[]) {
  return records.map((r) => ({ ...r, actualAmount: 0, agreedAmount: 0, amountHidden: true }));
}

/** The main artist's service names, for a helper's service picker. */
async function mainServiceNames(mainArtistId: string) {
  const rows = await prisma.artistService.findMany({
    where: { artistId: mainArtistId, isActive: true },
    select: { name: true },
    orderBy: [{ category: "asc" }, { name: "asc" }],
  });
  return [...new Set(rows.map((r) => r.name))];
}

/** The main artist's price for a service name (case-insensitive), or 0. */
async function mainPriceFor(mainArtistId: string, serviceName: string) {
  const name = serviceName.trim();
  if (!name) return 0;
  const svc = await prisma.artistService.findFirst({
    where: { artistId: mainArtistId, name: { equals: name, mode: "insensitive" } },
    select: { price: true },
    orderBy: { isActive: "desc" },
  });
  return svc?.price ?? 0;
}

export async function GET(req: Request) {
  const auth = await requireActiveArtist(req);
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
    const [records, mainServices] = await Promise.all([
      loadBookingRecords(bookingId),
      isMain ? Promise.resolve([] as string[]) : mainServiceNames(events[0].mainArtistId),
    ]);
    return NextResponse.json({
      records: isMain ? records : maskForHelper(records),
      events: events.map((e) => ({ id: e.id, title: e.title, eventDate: e.eventDate, venue: e.venue })),
      isMain,
      mainServices,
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
    return NextResponse.json({ records: isMain ? records : maskForHelper(records) });
  }

  // All rows this artist entered (own work + helper work).
  const records = await prisma.serviceExecutionRecord.findMany({
    where: { artistId },
    include: {
      ...recordInclude,
      event: { select: { id: true, title: true, eventDate: true, bookingId: true, mainArtistId: true, booking: { select: { clientName: true, occasion: true } } } },
    },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  // Rows on someone else's booking (helper work) carry no price for the helper.
  return NextResponse.json({
    records: records.map((r) => (r.event.mainArtistId === artistId ? r : maskForHelper([r])[0])),
  });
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
  const auth = await requireActiveArtist(req);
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
          // Helpers don't price; the main artist's rate is applied on approval.
          agreedAmount: isMain ? r.actualAmount : 0,
          actualAmount: isMain ? r.actualAmount : 0,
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
  await ensureBillQuietly(event.bookingId);
  return NextResponse.json({ records: isMain ? created : maskForHelper(created) }, { status: 201 });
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
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId, username } = auth.session;
  const body = await parseBody(req, patchSchema);
  if (!body.ok) return body.res;
  const data = body.data;

  const record = await prisma.serviceExecutionRecord.findUnique({
    where: { id: data.recordId },
    include: { event: { select: { mainArtistId: true, title: true, bookingId: true } } },
  });
  if (!record) return jsonError("Record not found", 404);
  const isMainArtist = record.event.mainArtistId === artistId;
  const isOwner = record.artistId === artistId;

  if (data.action !== "EDIT") {
    if (!isMainArtist) return jsonError("Only the main artist can approve", 403);
    const approved = data.action === "APPROVE";
    // A helper's row has no price yet: take the main artist's price for that service.
    const fillPrice = approved && record.actualAmount === 0 && !isOwner
      ? await mainPriceFor(artistId, record.serviceName)
      : 0;
    const updated = await prisma.serviceExecutionRecord.update({
      where: { id: record.id },
      data: {
        ...(fillPrice > 0 ? { actualAmount: fillPrice, agreedAmount: fillPrice } : {}),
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
    await ensureBillQuietly(record.event.bookingId);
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
    // Only the main artist sets prices.
    actualAmount: isMainArtist ? data.actualAmount : undefined,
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
  await ensureBillQuietly(record.event.bookingId);
  return NextResponse.json({ record: isMainArtist ? updated : maskForHelper([updated])[0] });
}

const deleteSchema = z.object({ recordId: z.string().min(1) });

export async function DELETE(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;
  const body = await parseBody(req, deleteSchema);
  if (!body.ok) return body.res;

  const record = await prisma.serviceExecutionRecord.findUnique({
    where: { id: body.data.recordId },
    include: { event: { select: { mainArtistId: true, bookingId: true } } },
  });
  if (!record) return jsonError("Record not found", 404);
  const isMainArtist = record.event.mainArtistId === artistId;
  const isOwner = record.artistId === artistId;
  if (!isMainArtist && !(isOwner && record.approvalStatus !== "APPROVED")) {
    return jsonError("Approved entries can only be removed by the main artist", 403);
  }

  await prisma.serviceExecutionRecord.delete({ where: { id: record.id } });
  await ensureBillQuietly(record.event.bookingId);
  return NextResponse.json({ ok: true });
}
