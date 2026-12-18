import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { billTotals } from "@/lib/money";
import { jsonError, parseBody, requireActiveArtist } from "@/lib/api";
import { isOpenStatus } from "@/lib/bookingStatus";
import { lockKey } from "@/lib/notify";

const itemSchema = z.object({
  serviceName: z.string().trim().min(1, "Service name is required").max(150),
  participant: z.string().trim().max(100).optional().nullable(),
  quantity: z.number().int().min(1).max(1000).default(1),
  unitPrice: z.number().int().min(0).max(10_000_000),
});

const amounts = {
  items: z.array(itemSchema).min(1, "Add at least one service").max(200),
  discount: z.number().int().min(0).max(100_000_000).default(0),
  travelFee: z.number().int().min(0).max(100_000_000).default(0),
  advance: z.number().int().min(0).max(100_000_000).default(0),
  notes: z.string().trim().max(3000).optional().nullable(),
};

function totals(items: z.infer<typeof itemSchema>[], discount: number, travelFee: number) {
  const { subtotal, total } = billTotals(items, discount, travelFee);
  return { subtotal, totalAmount: total };
}

function itemRows(items: z.infer<typeof itemSchema>[]) {
  return items.map((i) => ({
    serviceName: i.serviceName,
    participant: i.participant || null,
    quantity: i.quantity,
    unitPrice: i.unitPrice,
    totalPrice: i.unitPrice * i.quantity,
  }));
}

export async function GET(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;
  const bookingId = new URL(req.url).searchParams.get("bookingId") || undefined;

  const quotations = await prisma.quotation.findMany({
    where: { artistId, ...(bookingId ? { bookingId } : {}) },
    include: {
      items: true,
      booking: { select: { clientName: true, clientPhone: true, occasion: true, city: true } },
    },
    orderBy: { version: "desc" },
    take: 500,
  });
  return NextResponse.json({ quotations });
}

const createSchema = z.object({ bookingId: z.string().min(1), ...amounts });
const statusSchema = z.object({
  action: z.literal("UPDATE_STATUS"),
  quotationId: z.string().min(1),
  status: z.enum(["SENT", "ACCEPTED", "REJECTED", "EXPIRED"]),
  clientNote: z.string().trim().max(2000).optional(),
});

/** Creates a new version, or (with action UPDATE_STATUS) marks sent/accepted/rejected. */
export async function POST(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;
  const body = await parseBody(req, z.union([statusSchema, createSchema]));
  if (!body.ok) return body.res;
  const data = body.data;

  if ("action" in data) {
    const q = await prisma.quotation.findFirst({
      where: { id: data.quotationId, artistId },
      include: { booking: { select: { status: true } } },
    });
    if (!q) return jsonError("Quotation not found", 404);
    if (q.status === "REVISED") return jsonError("This version was replaced by a newer one", 400);

    const updated = await prisma.$transaction(async (tx) => {
      const quotation = await tx.quotation.update({
        where: { id: q.id },
        data: { status: data.status, clientNote: data.clientNote ?? q.clientNote },
        include: { items: true },
      });
      // Move the booking forward only while it is still open.
      if (isOpenStatus(q.booking.status)) {
        const next =
          data.status === "SENT" ? "QUOTATION_SENT" : data.status === "ACCEPTED" ? "AWAITING_CONFIRMATION" : data.status === "REJECTED" ? "NEGOTIATION" : null;
        if (next) await tx.booking.update({ where: { id: q.bookingId }, data: { status: next } });
      }
      return quotation;
    });
    return NextResponse.json({ quotation: updated });
  }

  const booking = await prisma.booking.findFirst({ where: { id: data.bookingId, artistId } });
  if (!booking) return jsonError("Booking not found", 404);
  const { subtotal, totalAmount } = totals(data.items, data.discount, data.travelFee);
  if (totalAmount < 0) return jsonError("Discount can't be more than the total", 400);

  const quotation = await prisma.$transaction(async (tx) => {
    await lockKey(tx, `quote:${booking.id}`); // no two versions with the same number
    const last = await tx.quotation.findFirst({ where: { bookingId: booking.id }, orderBy: { version: "desc" } });
    if (last && (last.status === "SENT" || last.status === "DRAFT")) {
      await tx.quotation.update({ where: { id: last.id }, data: { status: "REVISED" } });
    }
    const created = await tx.quotation.create({
      data: {
        bookingId: booking.id,
        artistId,
        version: (last?.version ?? 0) + 1,
        subtotal,
        discount: data.discount,
        travelFee: data.travelFee,
        advance: data.advance,
        totalAmount,
        notes: data.notes || null,
        status: "DRAFT",
        items: { create: itemRows(data.items) },
      },
      include: { items: true },
    });
    if (isOpenStatus(booking.status)) {
      await tx.booking.update({ where: { id: booking.id }, data: { status: "QUOTATION_DRAFT" } });
    }
    return created;
  });

  return NextResponse.json({ quotation }, { status: 201 });
}

const editSchema = z.object({ quotationId: z.string().min(1), ...amounts });

/** Edit a DRAFT quotation in place (sent quotations are revised by creating a new version). */
export async function PATCH(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;
  const body = await parseBody(req, editSchema);
  if (!body.ok) return body.res;
  const data = body.data;

  const q = await prisma.quotation.findFirst({ where: { id: data.quotationId, artistId } });
  if (!q) return jsonError("Quotation not found", 404);
  if (q.status !== "DRAFT") {
    return jsonError("Only draft quotations can be edited. Create a new version instead.", 400);
  }
  const { subtotal, totalAmount } = totals(data.items, data.discount, data.travelFee);
  if (totalAmount < 0) return jsonError("Discount can't be more than the total", 400);

  const updated = await prisma.$transaction(async (tx) => {
    await tx.quotationItem.deleteMany({ where: { quotationId: q.id } });
    return tx.quotation.update({
      where: { id: q.id },
      data: {
        subtotal,
        totalAmount,
        discount: data.discount,
        travelFee: data.travelFee,
        advance: data.advance,
        notes: data.notes || null,
        items: { create: itemRows(data.items) },
      },
      include: { items: true },
    });
  });
  return NextResponse.json({ quotation: updated });
}
