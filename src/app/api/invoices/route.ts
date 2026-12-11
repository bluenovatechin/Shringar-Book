import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatWhatsAppBillMessage, buildWhatsAppShareUrl } from "@/lib/whatsapp";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const bookingId = searchParams.get("bookingId");

  const where = bookingId
    ? { artistId: session.artistId, bookingId }
    : { artistId: session.artistId };

  const invoices = await prisma.invoice.findMany({
    where,
    include: {
      booking: { select: { clientName: true, clientPhone: true, occasion: true, city: true } },
      items: true,
      payments: true,
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ invoices });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();

  // Record a payment
  if (body.action === "RECORD_PAYMENT" && body.invoiceId && body.payment) {
    const invoice = await prisma.invoice.findFirst({
      where: { id: body.invoiceId, artistId: session.artistId },
      include: { payments: true },
    });
    if (!invoice) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });

    await prisma.payment.create({
      data: {
        invoiceId: invoice.id,
        amount: Number(body.payment.amount),
        method: body.payment.method || "CASH",
        reference: body.payment.reference || null,
        notes: body.payment.notes || null,
        paymentDate: body.payment.paymentDate ? new Date(body.payment.paymentDate) : new Date(),
      },
    });

    const allPayments = await prisma.payment.findMany({ where: { invoiceId: invoice.id } });
    const totalPaid = allPayments.reduce((s, p) => s + p.amount, 0);
    const balanceDue = invoice.grandTotal - totalPaid;
    const newStatus =
      balanceDue <= 0 ? "PAID" : totalPaid > 0 ? "PARTIALLY_PAID" : invoice.status;

    const updated = await prisma.invoice.update({
      where: { id: invoice.id },
      data: { amountPaid: totalPaid, balanceDue: Math.max(0, balanceDue), status: newStatus },
      include: { items: true, payments: true },
    });
    return NextResponse.json({ invoice: updated });
  }

  // Finalize invoice
  if (body.action === "FINALIZE" && body.invoiceId) {
    const invoice = await prisma.invoice.findFirst({
      where: { id: body.invoiceId, artistId: session.artistId },
    });
    if (!invoice) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });

    const updated = await prisma.invoice.update({
      where: { id: invoice.id },
      data: { status: "FINALIZED", finalizedAt: new Date() },
      include: { items: true, payments: true, booking: { select: { clientName: true, clientPhone: true, occasion: true, city: true } } },
    });
    return NextResponse.json({ invoice: updated });
  }

  // Generate WhatsApp message
  if (body.action === "WHATSAPP" && body.invoiceId) {
    const invoice = await prisma.invoice.findFirst({
      where: { id: body.invoiceId, artistId: session.artistId },
      include: {
        items: true,
        payments: true,
        booking: { select: { clientName: true, clientPhone: true, occasion: true, city: true } },
        artist: { select: { displayName: true } },
      },
    });
    if (!invoice) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });

    const message = formatWhatsAppBillMessage({
      clientName: invoice.booking.clientName,
      clientPhone: invoice.booking.clientPhone,
      eventDate: invoice.booking.occasion ?? "Event",
      eventLocation: invoice.booking.city ?? "Venue",
      artistName: invoice.artist.displayName,
      items: invoice.items.map((item) => ({
        serviceName: item.serviceName,
        artistName: item.artistName,
        totalPrice: item.totalPrice,
      })),
      grandTotal: invoice.grandTotal,
      amountPaid: invoice.amountPaid,
    });

    const url = buildWhatsAppShareUrl(invoice.booking.clientPhone, message);
    return NextResponse.json({ message, url });
  }

  // Create invoice from booking (from service records OR manual items)
  const { bookingId, items, discount = 0, travelFee = 0 } = body;
  if (!bookingId) return NextResponse.json({ error: "bookingId required" }, { status: 400 });

  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, artistId: session.artistId },
  });
  if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });

  const artist = await prisma.artistProfile.findUnique({
    where: { id: session.artistId },
    select: { displayName: true },
  });

  // If no items provided, build from approved service records
  let invoiceItems = items;
  if (!invoiceItems || invoiceItems.length === 0) {
    const events = await prisma.event.findMany({ where: { bookingId } });
    const eventIds = events.map((e) => e.id);
    const records = await prisma.serviceExecutionRecord.findMany({
      where: { eventId: { in: eventIds }, approvalStatus: "APPROVED" },
      include: { artist: { select: { displayName: true } } },
    });
    invoiceItems = records.map((r) => ({
      serviceName: r.serviceName,
      artistName: r.artist.displayName,
      participant: r.participant || null,
      quantity: r.quantity,
      unitPrice: r.actualAmount,
    }));
  }

  if (!invoiceItems || invoiceItems.length === 0) {
    return NextResponse.json({ error: "No items to invoice" }, { status: 400 });
  }

  const subtotal = invoiceItems.reduce(
    (sum: number, item: { unitPrice: number; quantity: number }) =>
      sum + item.unitPrice * (item.quantity ?? 1),
    0
  );
  const grandTotal = subtotal - discount + travelFee;
  const invoiceNumber = `INV-${Date.now()}`;

  const invoice = await prisma.invoice.create({
    data: {
      invoiceNumber,
      bookingId,
      artistId: session.artistId,
      subtotal,
      discount,
      travelFee,
      grandTotal,
      amountPaid: 0,
      balanceDue: grandTotal,
      status: "DRAFT",
      items: {
        create: invoiceItems.map((item: { serviceName: string; artistName?: string; participant?: string; quantity?: number; unitPrice: number }) => ({
          serviceName: item.serviceName,
          artistName: item.artistName || artist?.displayName || "Artist",
          participant: item.participant || null,
          quantity: item.quantity ?? 1,
          unitPrice: item.unitPrice,
          totalPrice: item.unitPrice * (item.quantity ?? 1),
        })),
      },
    },
    include: { items: true, payments: true },
  });

  return NextResponse.json({ invoice }, { status: 201 });
}
