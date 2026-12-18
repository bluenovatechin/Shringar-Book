import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { billGrandTotal, billMessage, pickCurrentBill } from "@/lib/bill";
import { invoiceInclude, itemsFromRecords, nextInvoiceNumber, recompute } from "@/lib/invoices";
import { jsonError, parseBody, requireActiveArtist } from "@/lib/api";
import { lockKey } from "@/lib/notify";
import { dateOnlySchema, parseDateOnly } from "@/lib/dates";
import { buildWhatsAppShareUrl } from "@/lib/whatsapp";
import { logFinancialAudit } from "@/lib/financialAudit";

/**
 * The client's bill: one current bill per booking, built from the approved
 * "people made ready" rows (main artist's and helpers', priced by the main
 * artist), grouped by event date and event.
 *
 * - While the bill is open (not final), its items follow the approved rows
 *   (SYNC) and travel, discount and adjustment can change (UPDATE).
 * - Payments can be recorded at any time, with who received them.
 * - FINALIZE locks the bill as the final document; REOPEN unlocks it.
 * - Client-facing text never shows a due amount (see lib/bill).
 */


export async function GET(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;
  const bookingId = new URL(req.url).searchParams.get("bookingId") || undefined;

  const invoices = await prisma.invoice.findMany({
    where: { artistId, ...(bookingId ? { bookingId } : {}) },
    include: invoiceInclude,
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  return NextResponse.json({ invoices });
}

const createSchema = z.object({
  bookingId: z.string().min(1),
  discount: z.number().int().min(0).max(100_000_000).default(0),
  travelFee: z.number().int().min(0).max(100_000_000).default(0),
});

const paymentFields = {
  amount: z.coerce.number().int("Amount must be a whole number").min(1, "Amount must be more than 0").max(100_000_000),
  kind: z.enum(["ADVANCE", "PARTIAL", "FULL"]).default("PARTIAL"),
  method: z.enum(["CASH", "UPI", "BANK_TRANSFER", "OTHER"]).default("CASH"),
  reference: z.string().trim().max(100).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  receivedBy: z.string().trim().max(100).optional().nullable(),
  paymentDate: dateOnlySchema.optional().or(z.literal("")),
};

const paymentSchema = z.object({
  action: z.literal("RECORD_PAYMENT"),
  invoiceId: z.string().min(1),
  payment: z.object(paymentFields),
});

const editPaymentSchema = z.object({
  action: z.literal("EDIT_PAYMENT"),
  invoiceId: z.string().min(1),
  paymentId: z.string().min(1),
  payment: z.object(paymentFields),
});

const deletePaymentSchema = z.object({
  action: z.literal("DELETE_PAYMENT"),
  invoiceId: z.string().min(1),
  paymentId: z.string().min(1),
});

const updateSchema = z.object({
  action: z.literal("UPDATE"),
  invoiceId: z.string().min(1),
  discount: z.number().int().min(0).max(100_000_000).optional(),
  travelFee: z.number().int().min(0).max(100_000_000).optional(),
  adjustment: z.number().int().min(-100_000_000).max(100_000_000).optional(),
  adjustmentNote: z.string().trim().max(200).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  dueDate: dateOnlySchema.optional().nullable().or(z.literal("")),
});

const simpleAction = z.object({
  action: z.enum(["FINALIZE", "REOPEN", "SYNC", "WHATSAPP", "CANCEL"]),
  invoiceId: z.string().min(1),
});


/** Thrown inside a transaction so nothing is saved, then sent as a JSON error. */
class BillError extends Error {
  constructor(message: string, public code = 400) { super(message); }
}

async function billTx<T>(run: () => Promise<T>): Promise<T | Response> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof BillError) return jsonError(e.message, e.code);
    throw e;
  }
}

export async function POST(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId, userId } = auth.session;
  const body = await parseBody(req, z.union([paymentSchema, editPaymentSchema, deletePaymentSchema, updateSchema, simpleAction, createSchema]));
  if (!body.ok) return body.res;
  const data = body.data;

  if ("action" in data) {
    // WHATSAPP only reads.
    if (data.action === "WHATSAPP") {
      const invoice = await prisma.invoice.findFirst({
        where: { id: data.invoiceId, artistId },
        include: { ...invoiceInclude, artist: { select: { displayName: true, upiId: true, bankDetails: true } } },
      });
      if (!invoice) return jsonError("Bill not found", 404);
      const message = billMessage({
        clientName: invoice.booking.clientName,
        artistName: invoice.artist.displayName,
        invoiceNumber: invoice.invoiceNumber,
        occasion: invoice.booking.occasion,
        lines: invoice.items,
        amounts: invoice,
        paid: invoice.amountPaid,
        final: invoice.finalizedAt !== null,
        pay: invoice.artist,
      });
      return NextResponse.json({ message, url: buildWhatsAppShareUrl(invoice.booking.clientPhone, message) });
    }

    const result = await billTx(() => prisma.$transaction(async (tx) => {
      // One change at a time per bill, so totals never overwrite each other.
      await lockKey(tx, `invoice:${data.invoiceId}`);
      const invoice = await tx.invoice.findFirst({ where: { id: data.invoiceId, artistId } });
      if (!invoice) throw new BillError("Bill not found", 404);
      if (invoice.status === "CANCELLED") throw new BillError("This bill is cancelled", 400);
      const locked = invoice.finalizedAt !== null;

      switch (data.action) {
        case "RECORD_PAYMENT": {
          const p = data.payment;
          const createdPay = await tx.payment.create({
            data: {
              invoiceId: invoice.id,
              amount: p.amount,
              kind: p.kind,
              method: p.method,
              reference: p.reference || null,
              notes: p.notes || null,
              receivedBy: p.receivedBy || null,
              paymentDate: p.paymentDate ? parseDateOnly(p.paymentDate)! : new Date(),
            },
          });
          await logFinancialAudit({
            artistId,
            actorUserId: userId,
            entityType: "PAYMENT",
            entityId: createdPay.id,
            action: "RECORD_PAYMENT",
            summary: `Recorded ${p.kind} payment of ₹${p.amount} (${p.method}) on ${invoice.invoiceNumber}`,
          }, tx);
          break;
        }
        case "EDIT_PAYMENT": {
          if (locked) throw new BillError("This bill is final. Reopen it to edit payments.", 400);
          const existingPay = await tx.payment.findFirst({ where: { id: data.paymentId, invoiceId: invoice.id } });
          if (!existingPay) throw new BillError("Payment not found", 404);
          const p = data.payment;
          await tx.payment.update({
            where: { id: existingPay.id },
            data: {
              amount: p.amount,
              kind: p.kind,
              method: p.method,
              reference: p.reference || null,
              notes: p.notes || null,
              receivedBy: p.receivedBy || null,
              paymentDate: p.paymentDate ? parseDateOnly(p.paymentDate)! : existingPay.paymentDate,
            },
          });
          await logFinancialAudit({
            artistId,
            actorUserId: userId,
            entityType: "PAYMENT",
            entityId: existingPay.id,
            action: "EDIT_PAYMENT",
            summary: `Edited payment on ${invoice.invoiceNumber}: ₹${existingPay.amount} → ₹${p.amount} (${p.kind}, ${p.method})`,
          }, tx);
          break;
        }
        case "DELETE_PAYMENT": {
          if (locked) throw new BillError("This bill is final. Reopen it to change payments.", 400);
          const existingPay = await tx.payment.findFirst({ where: { id: data.paymentId, invoiceId: invoice.id } });
          if (!existingPay) throw new BillError("Payment not found", 404);
          await tx.payment.delete({ where: { id: existingPay.id } });
          await logFinancialAudit({
            artistId,
            actorUserId: userId,
            entityType: "PAYMENT",
            entityId: existingPay.id,
            action: "DELETE_PAYMENT",
            summary: `Deleted payment of ₹${existingPay.amount} on ${invoice.invoiceNumber}`,
          }, tx);
          break;
        }
        case "UPDATE": {
          if (locked) throw new BillError("This bill is final. Reopen it to make changes.", 400);
          await tx.invoice.update({
            where: { id: invoice.id },
            data: {
              ...(data.discount !== undefined ? { discount: data.discount } : {}),
              ...(data.travelFee !== undefined ? { travelFee: data.travelFee } : {}),
              ...(data.adjustment !== undefined ? { adjustment: data.adjustment } : {}),
              ...(data.adjustmentNote !== undefined ? { adjustmentNote: data.adjustmentNote || null } : {}),
              ...(data.notes !== undefined ? { notes: data.notes || null } : {}),
              ...(data.dueDate !== undefined ? { dueDate: data.dueDate ? parseDateOnly(data.dueDate) : null } : {}),
            },
          });
          await logFinancialAudit({
            artistId,
            actorUserId: userId,
            entityType: "INVOICE",
            entityId: invoice.id,
            action: "UPDATE",
            summary: `Updated charges/details on ${invoice.invoiceNumber}`,
          }, tx);
          break;
        }
        case "SYNC": {
          if (locked) throw new BillError("This bill is final. Reopen it to refresh the items.", 400);
          const items = await itemsFromRecords(tx, invoice.bookingId);
          await tx.invoiceItem.deleteMany({ where: { invoiceId: invoice.id } });
          if (items.length) await tx.invoiceItem.createMany({ data: items.map((i) => ({ ...i, invoiceId: invoice.id })) });
          break;
        }
        case "FINALIZE": {
          if (locked) throw new BillError("This bill is already final", 400);
          await tx.invoice.update({ where: { id: invoice.id }, data: { finalizedAt: new Date() } });
          await logFinancialAudit({
            artistId,
            actorUserId: userId,
            entityType: "INVOICE",
            entityId: invoice.id,
            action: "FINALIZE",
            summary: `Finalized ${invoice.invoiceNumber}`,
          }, tx);
          break;
        }
        case "REOPEN": {
          if (!locked) throw new BillError("This bill is already open", 400);
          await tx.invoice.update({ where: { id: invoice.id }, data: { finalizedAt: null } });
          await logFinancialAudit({
            artistId,
            actorUserId: userId,
            entityType: "INVOICE",
            entityId: invoice.id,
            action: "REOPEN",
            summary: `Reopened ${invoice.invoiceNumber}`,
          }, tx);
          break;
        }
        case "CANCEL": {
          // Bills are never deleted: they are cancelled and kept for records.
          const paid = await tx.payment.count({ where: { invoiceId: invoice.id } });
          if (paid > 0) throw new BillError("This bill has payments recorded, so it can't be cancelled", 400);
          await tx.invoice.update({ where: { id: invoice.id }, data: { status: "CANCELLED" } });
          await logFinancialAudit({
            artistId,
            actorUserId: userId,
            entityType: "INVOICE",
            entityId: invoice.id,
            action: "CANCEL",
            summary: `Cancelled ${invoice.invoiceNumber}`,
          }, tx);
          return { invoice: await tx.invoice.findUniqueOrThrow({ where: { id: invoice.id }, include: invoiceInclude }) } as const;
        }
      }
      const updated = await recompute(tx, invoice.id);
      if (updated.grandTotal < 0) throw new BillError("The discount or adjustment is more than the bill", 400);
      return { invoice: updated } as const;
    }));
    if (result instanceof Response) return result;
    return NextResponse.json({ invoice: result.invoice });
  }

  // ── Create the booking's bill ─────────────────────────────────────────────
  const booking = await prisma.booking.findFirst({ where: { id: data.bookingId, artistId }, select: { id: true } });
  if (!booking) return jsonError("Booking not found", 404);

  const result = await billTx(() => prisma.$transaction(async (tx) => {
    await lockKey(tx, `invoice-number:${artistId}`);
    // One current bill per booking: return it if it already exists.
    const existing = pickCurrentBill(await tx.invoice.findMany({
      where: { bookingId: booking.id, artistId, status: { not: "CANCELLED" } },
      include: invoiceInclude,
    }));
    if (existing) return { invoice: existing, created: false } as const;

    const items = await itemsFromRecords(tx, booking.id);
    if (items.length === 0) throw new BillError("Nothing to bill yet. Add people with services and prices, and approve helpers' entries.");

    const invoiceNumber = await nextInvoiceNumber(tx, artistId);
    const subtotal = items.reduce((s, i) => s + i.totalPrice, 0);
    const grandTotal = billGrandTotal(subtotal, data.discount, data.travelFee);
    if (grandTotal < 0) throw new BillError("Discount can't be more than the total");

    const invoice = await tx.invoice.create({
      data: {
        invoiceNumber,
        bookingId: booking.id,
        artistId,
        subtotal,
        discount: data.discount,
        travelFee: data.travelFee,
        grandTotal,
        amountPaid: 0,
        balanceDue: grandTotal,
        status: "DRAFT",
        items: { create: items },
      },
      include: invoiceInclude,
    });
    return { invoice, created: true } as const;
  }));
  if (result instanceof Response) return result;
  return NextResponse.json({ invoice: result.invoice }, { status: result.created ? 201 : 200 });
}
