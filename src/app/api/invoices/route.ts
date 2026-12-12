import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError, parseBody, requireArtist } from "@/lib/api";
import { lockKey } from "@/lib/notify";
import { dateOnlySchema, parseDateOnly } from "@/lib/dates";
import { formatWhatsAppBillMessage, buildWhatsAppShareUrl } from "@/lib/whatsapp";

const invoiceInclude = {
  booking: { select: { clientName: true, clientPhone: true, occasion: true, city: true } },
  items: true,
  payments: { orderBy: { paymentDate: "asc" as const } },
};

export async function GET(req: Request) {
  const auth = await requireArtist(req);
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

const itemSchema = z.object({
  serviceName: z.string().trim().min(1).max(150),
  artistName: z.string().trim().max(100).optional().nullable(),
  participant: z.string().trim().max(100).optional().nullable(),
  quantity: z.number().int().min(1).max(1000).default(1),
  unitPrice: z.number().int().min(0).max(10_000_000),
});

const createSchema = z.object({
  bookingId: z.string().min(1),
  /** Leave empty to build the invoice from the approved people & services. */
  items: z.array(itemSchema).max(300).optional(),
  discount: z.number().int().min(0).max(100_000_000).default(0),
  travelFee: z.number().int().min(0).max(100_000_000).default(0),
});

const paymentSchema = z.object({
  action: z.literal("RECORD_PAYMENT"),
  invoiceId: z.string().min(1),
  payment: z.object({
    amount: z.coerce.number().int("Amount must be a whole number").min(1, "Amount must be more than 0").max(100_000_000),
    method: z.enum(["CASH", "UPI", "BANK_TRANSFER", "OTHER"]).default("CASH"),
    reference: z.string().trim().max(100).optional().nullable(),
    notes: z.string().trim().max(500).optional().nullable(),
    paymentDate: dateOnlySchema.optional().or(z.literal("")),
  }),
});

const simpleAction = z.object({
  action: z.enum(["FINALIZE", "WHATSAPP", "CANCEL"]),
  invoiceId: z.string().min(1),
});

export async function POST(req: Request) {
  const auth = await requireArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;
  const body = await parseBody(req, z.union([paymentSchema, simpleAction, createSchema]));
  if (!body.ok) return body.res;
  const data = body.data;

  // ── Record a payment ──────────────────────────────────────────────────────
  if ("action" in data && data.action === "RECORD_PAYMENT") {
    const p = data.payment;
    const result = await prisma.$transaction(async (tx) => {
      // Lock this invoice so two payments saved at the same moment can't
      // overwrite each other's total.
      await lockKey(tx, `invoice:${data.invoiceId}`);
      const invoice = await tx.invoice.findFirst({ where: { id: data.invoiceId, artistId } });
      if (!invoice) return { error: "Invoice not found", code: 404 } as const;
      if (invoice.status === "CANCELLED") return { error: "This invoice is cancelled", code: 400 } as const;

      await tx.payment.create({
        data: {
          invoiceId: invoice.id,
          amount: p.amount,
          method: p.method,
          reference: p.reference || null,
          notes: p.notes || null,
          paymentDate: p.paymentDate ? parseDateOnly(p.paymentDate)! : new Date(),
        },
      });
      const agg = await tx.payment.aggregate({ where: { invoiceId: invoice.id }, _sum: { amount: true } });
      const totalPaid = agg._sum.amount ?? 0;
      const balanceDue = invoice.grandTotal - totalPaid;
      const status = balanceDue <= 0 ? "PAID" : "PARTIALLY_PAID";

      const updated = await tx.invoice.update({
        where: { id: invoice.id },
        data: { amountPaid: totalPaid, balanceDue: Math.max(0, balanceDue), status },
        include: invoiceInclude,
      });
      return { invoice: updated } as const;
    });
    if ("error" in result) return jsonError(result.error!, result.code!);
    return NextResponse.json({ invoice: result.invoice });
  }

  if ("action" in data) {
    const invoice = await prisma.invoice.findFirst({
      where: { id: data.invoiceId, artistId },
      include: { ...invoiceInclude, artist: { select: { displayName: true } } },
    });
    if (!invoice) return jsonError("Invoice not found", 404);

    if (data.action === "FINALIZE") {
      if (invoice.status !== "DRAFT") return jsonError("Only draft invoices can be finalized", 400);
      const updated = await prisma.invoice.update({
        where: { id: invoice.id },
        data: { status: "FINALIZED", finalizedAt: new Date() },
        include: invoiceInclude,
      });
      return NextResponse.json({ invoice: updated });
    }

    if (data.action === "CANCEL") {
      // Invoices are never deleted — they are cancelled and kept for records.
      if (invoice.payments.length > 0) {
        return jsonError("This invoice has payments recorded, so it can't be cancelled", 400);
      }
      const updated = await prisma.invoice.update({
        where: { id: invoice.id },
        data: { status: "CANCELLED" },
        include: invoiceInclude,
      });
      return NextResponse.json({ invoice: updated });
    }

    // WHATSAPP
    const message = formatWhatsAppBillMessage({
      clientName: invoice.booking.clientName,
      clientPhone: invoice.booking.clientPhone,
      eventDate: invoice.booking.occasion ?? "Event",
      eventLocation: invoice.booking.city ?? "Venue",
      artistName: invoice.artist.displayName,
      items: invoice.items.map((i) => ({ serviceName: i.serviceName, artistName: i.artistName, totalPrice: i.totalPrice })),
      grandTotal: invoice.grandTotal,
      amountPaid: invoice.amountPaid,
    });
    return NextResponse.json({ message, url: buildWhatsAppShareUrl(invoice.booking.clientPhone, message) });
  }

  // ── Create invoice ────────────────────────────────────────────────────────
  const booking = await prisma.booking.findFirst({ where: { id: data.bookingId, artistId } });
  if (!booking) return jsonError("Booking not found", 404);
  const artist = await prisma.artistProfile.findUnique({ where: { id: artistId }, select: { displayName: true } });

  let items = (data.items ?? []).filter((i) => i.unitPrice > 0);
  if (items.length === 0) {
    // Build from approved people & services (main artist + helpers).
    const records = await prisma.serviceExecutionRecord.findMany({
      where: { event: { bookingId: booking.id }, approvalStatus: "APPROVED" },
      include: { artist: { select: { displayName: true } } },
      orderBy: { createdAt: "asc" },
    });
    // Names recorded without a price are part of the head-count, not the bill.
    items = records.filter((r) => r.actualAmount > 0).map((r) => ({
      serviceName: r.serviceName || "Make-ready",
      artistName: r.artist.displayName,
      participant: r.participant,
      quantity: r.quantity,
      unitPrice: r.actualAmount,
    }));
  }
  if (items.length === 0) return jsonError("No items to invoice. Add services, or approve people & services first.", 400);

  const subtotal = items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  const grandTotal = subtotal - data.discount + data.travelFee;
  if (grandTotal < 0) return jsonError("Discount can't be more than the total", 400);

  const invoice = await prisma.$transaction(async (tx) => {
    // Sequential per-artist numbers: INV-2026-0001, INV-2026-0002, ...
    await lockKey(tx, `invoice-number:${artistId}`);
    const year = new Date().getUTCFullYear();
    const prefix = `INV-${year}-`;
    const count = await tx.invoice.count({ where: { artistId, invoiceNumber: { startsWith: prefix } } });
    const invoiceNumber = `${prefix}${String(count + 1).padStart(4, "0")}`;

    return tx.invoice.create({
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
        items: {
          create: items.map((i) => ({
            serviceName: i.serviceName,
            artistName: i.artistName || artist?.displayName || "Artist",
            participant: i.participant || null,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            totalPrice: i.unitPrice * i.quantity,
          })),
        },
      },
      include: invoiceInclude,
    });
  });

  return NextResponse.json({ invoice }, { status: 201 });
}
