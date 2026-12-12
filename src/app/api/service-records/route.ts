import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError, parseBody, requireArtist } from "@/lib/api";
import { notifyArtist } from "@/lib/notify";

/**
 * "People & services": who was made ready, with which service, at which event.
 *
 * - Main artist: sees and manages every row on their events (their own rows
 *   are approved automatically; helper rows wait for approval).
 * - Helper (accepted invitation): adds rows for the people they made ready.
 *   A helper only sees their own rows.
 *
 * `actualAmount` is the rate per unit; row total = quantity × actualAmount.
 */

const recordInclude = {
  artist: { select: { id: true, displayName: true, username: true } },
  event: { select: { id: true, title: true, eventDate: true, bookingId: true } },
};

export async function GET(req: Request) {
  const auth = await requireArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;
  const { searchParams } = new URL(req.url);
  const bookingId = searchParams.get("bookingId");
  const eventId = searchParams.get("eventId");

  if (bookingId) {
    // Main artist view of a whole booking: every person, every artist.
    const booking = await prisma.booking.findFirst({ where: { id: bookingId, artistId }, select: { id: true } });
    if (!booking) return jsonError("Booking not found", 404);
    const records = await prisma.serviceExecutionRecord.findMany({
      where: { event: { bookingId } },
      include: recordInclude,
      orderBy: [{ createdAt: "asc" }],
    });
    return NextResponse.json({ records });
  }

  if (eventId) {
    const event = await prisma.event.findFirst({
      where: {
        id: eventId,
        OR: [
          { mainArtistId: artistId },
          { helperInvitations: { some: { helperId: artistId, status: { in: ["ACCEPTED", "COMPLETED"] } } } },
        ],
      },
      select: { id: true, mainArtistId: true },
    });
    if (!event) return jsonError("Event not found or access denied", 404);
    const isMain = event.mainArtistId === artistId;
    const records = await prisma.serviceExecutionRecord.findMany({
      where: { eventId, ...(isMain ? {} : { artistId }) },
      include: recordInclude,
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json({ records });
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
  serviceName: z.string().trim().min(1, "Choose a service").max(150),
  quantity: z.number().int().min(1).max(1000).default(1),
  actualAmount: z.number().int().min(0).max(10_000_000).default(0),
  notes: z.string().trim().max(1000).optional().nullable(),
});

const createSchema = z.object({
  eventId: z.string().min(1),
  rows: z.array(rowSchema).min(1).max(100),
});

export async function POST(req: Request) {
  const auth = await requireArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId, username } = auth.session;
  const body = await parseBody(req, createSchema);
  if (!body.ok) return body.res;
  const { eventId, rows } = body.data;

  const event = await prisma.event.findFirst({
    where: {
      id: eventId,
      OR: [
        { mainArtistId: artistId },
        { helperInvitations: { some: { helperId: artistId, status: { in: ["ACCEPTED", "COMPLETED"] } } } },
      ],
    },
    include: { booking: { select: { clientName: true } } },
  });
  if (!event) return jsonError("Event not found, or you have not accepted this job", 404);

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
      `@${username} added ${rows.length} ${rows.length === 1 ? "person/service" : "people/services"} for ${event.booking.clientName} · ${event.title}. Please review.`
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
    serviceName: z.string().trim().min(1).max(150).optional(),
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
