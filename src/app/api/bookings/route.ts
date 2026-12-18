import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError, parseBody, requireActiveArtist } from "@/lib/api";
import { findSameDayCommitments } from "@/lib/conflicts";
import { BOOKING_STATUSES, canTransition, isOpenStatus } from "@/lib/bookingStatus";
import { ensureBillQuietly } from "@/lib/invoices";
import { lockKey, notifyArtist } from "@/lib/notify";

const bookingInclude = {
  events: {
    orderBy: { eventDate: "asc" as const },
    include: { _count: { select: { serviceRecords: true } } },
  },
  quotations: { orderBy: { version: "desc" as const }, take: 1, include: { items: true } },
  invoices: { include: { payments: true }, orderBy: { createdAt: "desc" as const } },
  client: { select: { id: true, name: true, phone: true } },
};

export async function GET(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;

  const { searchParams } = new URL(req.url);
  const statusParam = searchParams.get("status");
  const status = (BOOKING_STATUSES as readonly string[]).includes(statusParam ?? "")
    ? (statusParam as (typeof BOOKING_STATUSES)[number])
    : undefined;
  const clientId = searchParams.get("clientId") || undefined;

  const bookings = await prisma.booking.findMany({
    where: { artistId, ...(status ? { status } : {}), ...(clientId ? { clientId } : {}) },
    include: bookingInclude,
    orderBy: { createdAt: "desc" },
    take: 500,
  });

  return NextResponse.json({ bookings });
}

const optText = (max: number) => z.string().trim().max(max).optional().nullable();
const phone = z.string().trim().min(10, "Enter a valid phone number").max(15).regex(/^\+?[0-9]+$/, "Phone number must contain only digits");
const budget = z.number().int().min(0).max(100_000_000).optional().nullable();

const createSchema = z.object({
  clientId: z.string().optional().nullable(),
  clientName: z.string().trim().min(2, "Client name is required").max(100),
  clientPhone: phone,
  clientEmail: z.string().trim().email().max(200).optional().nullable().or(z.literal("")),
  occasion: optText(100),
  city: optText(100),
  eventAddress: optText(300),
  requirements: optText(3000),
  notes: optText(3000),
  budget,
});

export async function POST(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;
  const body = await parseBody(req, createSchema);
  if (!body.ok) return body.res;
  const d = body.data;

  const booking = await prisma.$transaction(async (tx) => {
    // Every booking is linked to one of THIS artist's clients.
    let clientId: string;
    if (d.clientId) {
      const owned = await tx.client.findFirst({ where: { id: d.clientId, artistId }, select: { id: true } });
      if (!owned) return null;
      clientId = owned.id;
    } else {
      const client = await tx.client.upsert({
        where: { artistId_phone: { artistId, phone: d.clientPhone } },
        update: {},
        create: {
          artistId,
          name: d.clientName,
          phone: d.clientPhone,
          email: d.clientEmail || null,
          city: d.city || null,
          address: d.eventAddress || null,
        },
      });
      clientId = client.id;
    }

    return tx.booking.create({
      data: {
        artistId,
        clientId,
        clientName: d.clientName,
        clientPhone: d.clientPhone,
        clientEmail: d.clientEmail || null,
        occasion: d.occasion || null,
        city: d.city || null,
        eventAddress: d.eventAddress || null,
        requirements: d.requirements || null,
        notes: d.notes || null,
        budget: d.budget ?? null,
        status: "NEW_ENQUIRY",
      },
      include: bookingInclude,
    });
  });

  if (!booking) return jsonError("Client not found", 404);
  return NextResponse.json({ booking }, { status: 201 });
}

const patchSchema = z.object({
  bookingId: z.string().min(1),
  status: z.enum(BOOKING_STATUSES).optional(),
  /** Artist saw the same-day warning and chose to go ahead anyway. */
  forceOverride: z.boolean().optional(),
  clientId: z.string().optional(),
  clientName: z.string().trim().min(2).max(100).optional(),
  clientPhone: phone.optional(),
  clientEmail: z.string().trim().email().max(200).nullable().optional().or(z.literal("")),
  occasion: optText(100),
  city: optText(100),
  eventAddress: optText(300),
  requirements: optText(3000),
  notes: optText(3000),
  budget,
});

export async function PATCH(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;
  const body = await parseBody(req, patchSchema);
  if (!body.ok) return body.res;
  const { bookingId, status, forceOverride, clientId, ...details } = body.data;

  type Result =
    | { kind: "error"; message: string; code: number }
    | { kind: "sameDay"; items: Awaited<ReturnType<typeof findSameDayCommitments>> }
    | { kind: "ok"; booking: unknown; releasedHelpers: string[] };

  const result: Result = await prisma.$transaction(async (tx) => {
    // One status change per artist at a time, so two tabs confirming at the
    // same moment both see each other's booking in the same-day check.
    if (status === "CONFIRMED") await lockKey(tx, `artist:${artistId}`);

    const booking = await tx.booking.findFirst({
      where: { id: bookingId, artistId },
      include: { events: { select: { id: true, eventDate: true } } },
    });
    if (!booking) return { kind: "error", message: "Booking not found", code: 404 };

    if (status && status !== booking.status && !canTransition(booking.status, status)) {
      return { kind: "error", message: `Cannot change a ${booking.status.replace(/_/g, " ").toLowerCase()} booking to ${status.replace(/_/g, " ").toLowerCase()}`, code: 400 };
    }

    if (clientId !== undefined) {
      const owned = await tx.client.findFirst({ where: { id: clientId, artistId }, select: { id: true } });
      if (!owned) return { kind: "error", message: "Client not found", code: 404 };
    }

    // Double/triple bookings are allowed — the artist just has to confirm knowingly.
    if (status === "CONFIRMED" && booking.status !== "CONFIRMED" && !forceOverride) {
      const items = await findSameDayCommitments(artistId, booking.events.map((e) => e.eventDate), {
        excludeBookingId: booking.id,
      });
      if (items.length > 0) return { kind: "sameDay", items };
    }

    const updated = await tx.booking.update({
      where: { id: booking.id },
      data: {
        ...(status ? { status } : {}),
        ...(clientId !== undefined ? { clientId } : {}),
        ...(details.clientName !== undefined ? { clientName: details.clientName } : {}),
        ...(details.clientPhone !== undefined ? { clientPhone: details.clientPhone } : {}),
        ...(details.clientEmail !== undefined ? { clientEmail: details.clientEmail || null } : {}),
        ...(details.occasion !== undefined ? { occasion: details.occasion || null } : {}),
        ...(details.city !== undefined ? { city: details.city || null } : {}),
        ...(details.eventAddress !== undefined ? { eventAddress: details.eventAddress || null } : {}),
        ...(details.requirements !== undefined ? { requirements: details.requirements || null } : {}),
        ...(details.notes !== undefined ? { notes: details.notes || null } : {}),
        ...(details.budget !== undefined ? { budget: details.budget } : {}),
      },
      include: bookingInclude,
    });

    // Cancelling/rejecting a booking releases any helpers booked for it.
    let releasedHelpers: string[] = [];
    if (status === "CANCELLED" || status === "REJECTED") {
      const invites = await tx.helperInvitation.findMany({
        where: { event: { bookingId: booking.id }, status: { in: ["PENDING", "ACCEPTED"] } },
        select: { id: true, helperId: true },
      });
      if (invites.length) {
        await tx.helperInvitation.updateMany({
          where: { id: { in: invites.map((i) => i.id) } },
          data: { status: "CANCELLED", cancelledBy: "BOOKING" },
        });
        releasedHelpers = [...new Set(invites.map((i) => i.helperId))];
      }
    }
    return { kind: "ok", booking: updated, releasedHelpers };
  });

  if (result.kind === "error") return jsonError(result.message, result.code);
  if (result.kind === "sameDay") {
    return NextResponse.json(
      {
        error: "You already have work on this day. Confirm anyway?",
        needsConfirmation: true,
        sameDay: result.items,
      },
      { status: 409 }
    );
  }

  for (const helperId of result.releasedHelpers) {
    await notifyArtist(helperId, "Helper booking cancelled", `@${auth.session.username} cancelled a booking you were helping with.`);
  }
  // Confirmed: its bill is made automatically from the people made ready.
  if (status === "CONFIRMED") await ensureBillQuietly(bookingId);
  return NextResponse.json({ booking: result.booking });
}

const deleteSchema = z.object({ bookingId: z.string().min(1) });

export async function DELETE(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;
  const body = await parseBody(req, deleteSchema);
  if (!body.ok) return body.res;

  const booking = await prisma.booking.findFirst({
    where: { id: body.data.bookingId, artistId },
    include: { _count: { select: { invoices: true } } },
  });
  if (!booking) return jsonError("Booking not found", 404);

  // Never destroy billing history: deleting a booking would cascade to invoices & payments.
  if (booking._count.invoices > 0) {
    return jsonError("This booking has invoices, so it can't be deleted. Cancel it instead.", 400);
  }
  if (!isOpenStatus(booking.status) && booking.status !== "CANCELLED" && booking.status !== "REJECTED") {
    return jsonError("Confirmed or completed bookings can't be deleted. Cancel it first.", 400);
  }

  await prisma.booking.delete({ where: { id: booking.id } });
  return NextResponse.json({ ok: true });
}
