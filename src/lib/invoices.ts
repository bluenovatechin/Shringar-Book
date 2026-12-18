import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { lockKey } from "./notify";
import { billGrandTotal, invoiceStatus, pickCurrentBill } from "./bill";

/**
 * Server side of the client's bill: building items from the people made ready,
 * totals, numbering, and keeping a confirmed booking's bill created and current.
 */

type Tx = Prisma.TransactionClient;

export const invoiceInclude = {
  booking: { select: { clientName: true, clientPhone: true, occasion: true, city: true } },
  items: { orderBy: [{ eventDate: "asc" as const }, { id: "asc" as const }] },
  payments: { orderBy: { paymentDate: "asc" as const } },
};

/** Sequential per-artist numbers: INV-2026-0001, INV-2026-0002, ... Call under the invoice-number lock. */
export async function nextInvoiceNumber(tx: Tx, artistId: string) {
  const prefix = `INV-${new Date().getUTCFullYear()}-`;
  const count = await tx.invoice.count({ where: { artistId, invoiceNumber: { startsWith: prefix } } });
  return `${prefix}${String(count + 1).padStart(4, "0")}`;
}

/** Approved, priced rows of a booking as bill items, in event order. */
export async function itemsFromRecords(tx: Tx, bookingId: string) {
  const records = await tx.serviceExecutionRecord.findMany({
    where: { event: { bookingId }, approvalStatus: "APPROVED", actualAmount: { gt: 0 } },
    include: {
      artist: { select: { displayName: true } },
      event: { select: { title: true, eventDate: true } },
    },
    orderBy: [{ event: { eventDate: "asc" } }, { event: { createdAt: "asc" } }, { createdAt: "asc" }],
  });
  return records.map((r) => ({
    serviceName: r.serviceName || "Make-ready",
    artistName: r.artist.displayName,
    participant: r.participant,
    quantity: r.quantity,
    unitPrice: r.actualAmount,
    totalPrice: r.actualAmount * r.quantity,
    eventTitle: r.event.title,
    eventDate: r.event.eventDate,
  }));
}

/** Recompute totals and status from the invoice's items and payments. */
export async function recompute(tx: Tx, invoiceId: string) {
  const inv = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
  const [items, paid] = await Promise.all([
    tx.invoiceItem.aggregate({ where: { invoiceId }, _sum: { totalPrice: true } }),
    tx.payment.aggregate({ where: { invoiceId }, _sum: { amount: true } }),
  ]);
  const subtotal = items._sum.totalPrice ?? 0;
  const amountPaid = paid._sum.amount ?? 0;
  const grandTotal = billGrandTotal(subtotal, inv.discount, inv.travelFee, inv.adjustment);
  return tx.invoice.update({
    where: { id: invoiceId },
    data: {
      subtotal,
      grandTotal,
      amountPaid,
      balanceDue: Math.max(0, grandTotal - amountPaid),
      status: inv.status === "CANCELLED" ? "CANCELLED" : invoiceStatus(grandTotal, amountPaid, inv.finalizedAt !== null, inv.dueDate),
    },
    include: invoiceInclude,
  });
}


/**
 * A confirmed booking always has a bill: create it once there is something to
 * bill, and keep an open (not final) bill in step with the approved people.
 * Final and cancelled bills are left alone.
 */
export async function ensureBill(bookingId: string) {
  const booking = await prisma.booking.findUnique({ where: { id: bookingId }, select: { id: true, artistId: true, status: true } });
  if (!booking || booking.status !== "CONFIRMED") return;
  await prisma.$transaction(async (tx) => {
    await lockKey(tx, `invoice-number:${booking.artistId}`);
    const current = pickCurrentBill(await tx.invoice.findMany({
      where: { bookingId, artistId: booking.artistId, status: { not: "CANCELLED" } },
    }));
    const items = await itemsFromRecords(tx, bookingId);
    if (!current) {
      if (items.length === 0) return;
      const subtotal = items.reduce((s, i) => s + i.totalPrice, 0);
      await tx.invoice.create({
        data: {
          invoiceNumber: await nextInvoiceNumber(tx, booking.artistId),
          bookingId, artistId: booking.artistId,
          subtotal, grandTotal: subtotal, amountPaid: 0, balanceDue: subtotal, status: "DRAFT",
          items: { create: items },
        },
      });
      return;
    }
    if (current.finalizedAt) return;
    await lockKey(tx, `invoice:${current.id}`);
    await tx.invoiceItem.deleteMany({ where: { invoiceId: current.id } });
    if (items.length) await tx.invoiceItem.createMany({ data: items.map((i) => ({ ...i, invoiceId: current.id })) });
    await recompute(tx, current.id);
  });
}

/** ensureBill that never fails the request it follows; problems are logged. */
export async function ensureBillQuietly(bookingId: string | null | undefined) {
  if (!bookingId) return;
  try {
    await ensureBill(bookingId);
  } catch (e) {
    console.error("ensureBill failed", bookingId, e);
  }
}
