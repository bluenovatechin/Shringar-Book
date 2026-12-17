import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { jsonError, parseBody, requireAdmin } from "@/lib/api";
import { logAdminAction, readPaging } from "@/lib/audit";
import { isOpenStatus } from "@/lib/bookingStatus";
import { ensureBillQuietly } from "@/lib/invoices";
import { notifyArtist } from "@/lib/notify";

/** All bookings, newest first. ?q= search, ?status= OPEN | CONFIRMED | CANCELLED, ?userId= one artist. */
export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
  const status = url.searchParams.get("status") || "";
  const userId = url.searchParams.get("userId") || "";
  const { page, pageSize, skip } = readPaging(url);

  const where: Prisma.BookingWhereInput = {
    ...(status === "CONFIRMED" ? { status: { in: ["CONFIRMED", "COMPLETED"] } } : {}),
    ...(status === "CANCELLED" ? { status: { in: ["CANCELLED", "REJECTED"] } } : {}),
    ...(status === "OPEN" ? { status: { notIn: ["CONFIRMED", "COMPLETED", "CANCELLED", "REJECTED"] } } : {}),
    ...(userId ? { artist: { userId } } : {}),
    ...(q
      ? {
          OR: [
            { clientName: { contains: q, mode: "insensitive" } },
            { clientPhone: { contains: q } },
            { occasion: { contains: q, mode: "insensitive" } },
            { artist: { displayName: { contains: q, mode: "insensitive" } } },
            { artist: { username: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const [bookings, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      select: {
        id: true,
        clientName: true,
        clientPhone: true,
        occasion: true,
        status: true,
        createdAt: true,
        events: { select: { eventDate: true }, orderBy: { eventDate: "asc" }, take: 1 },
        _count: { select: { invoices: true } },
        artist: { select: { displayName: true, username: true, userId: true } },
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: pageSize,
    }),
    prisma.booking.count({ where }),
  ]);

  return NextResponse.json({ bookings, paging: { page, pageSize, total } });
}

const patchSchema = z.object({
  bookingId: z.string().min(1),
  status: z.enum(["NEW_ENQUIRY", "CONFIRMED", "CANCELLED"]),
});

/**
 * Change a booking's status for the artist (e.g. they asked support to).
 * Same effects as the artist doing it: confirming makes the bill, cancelling releases helpers.
 */
export async function PATCH(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, patchSchema);
  if (!body.ok) return body.res;
  const { bookingId, status } = body.data;

  const before = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { status: true, clientName: true, occasion: true, artistId: true, artist: { select: { username: true, userId: true } } },
  });
  if (!before) return jsonError("Booking not found", 404);
  if (before.status === status) return NextResponse.json({ booking: { id: bookingId, status } });

  const released = await prisma.$transaction(async (tx) => {
    await tx.booking.update({ where: { id: bookingId }, data: { status } });
    if (status !== "CANCELLED") return [] as string[];
    const invites = await tx.helperInvitation.findMany({
      where: { event: { bookingId }, status: { in: ["PENDING", "ACCEPTED"] } },
      select: { id: true, helperId: true },
    });
    if (invites.length) {
      await tx.helperInvitation.updateMany({ where: { id: { in: invites.map((i) => i.id) } }, data: { status: "CANCELLED", cancelledBy: "BOOKING" } });
    }
    return [...new Set(invites.map((i) => i.helperId))];
  });

  for (const helperId of released) {
    await notifyArtist(helperId, "Helper booking cancelled", `A booking of @${before.artist.username} you were helping with was cancelled.`);
  }
  await notifyArtist(
    before.artistId,
    "Booking updated by support",
    `${before.clientName} · ${before.occasion} is now ${status === "NEW_ENQUIRY" ? "an enquiry" : status === "CONFIRMED" ? "confirmed" : "cancelled"}.`,
  );
  if (status === "CONFIRMED") await ensureBillQuietly(bookingId);

  await logAdminAction(auth.session, {
    action: "booking.status",
    targetType: "artist",
    targetId: before.artist.userId,
    summary: `Changed booking ${before.clientName} · ${before.occasion} (@${before.artist.username}) from ${before.status} to ${status}`,
  });
  return NextResponse.json({ booking: { id: bookingId, status } });
}

const deleteSchema = z.object({ bookingId: z.string().min(1) });

/** Delete a spam or test enquiry. Bookings with a bill, or confirmed ones, can only be cancelled. */
export async function DELETE(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, deleteSchema);
  if (!body.ok) return body.res;

  const booking = await prisma.booking.findUnique({
    where: { id: body.data.bookingId },
    select: {
      id: true, status: true, clientName: true, clientPhone: true, occasion: true,
      _count: { select: { invoices: true } },
      artist: { select: { username: true, userId: true } },
    },
  });
  if (!booking) return jsonError("Booking not found", 404);
  if (booking._count.invoices > 0) return jsonError("This booking has a bill, so it can't be deleted. Cancel it instead.", 400);
  if (!isOpenStatus(booking.status) && booking.status !== "CANCELLED" && booking.status !== "REJECTED") {
    return jsonError("Confirmed bookings can't be deleted. Cancel it instead.", 400);
  }

  await prisma.booking.delete({ where: { id: booking.id } });
  await logAdminAction(auth.session, {
    action: "booking.delete",
    targetType: "artist",
    targetId: booking.artist.userId,
    summary: `Deleted enquiry ${booking.clientName} (${booking.clientPhone}) · ${booking.occasion} of @${booking.artist.username}`,
  });
  return NextResponse.json({ ok: true });
}
