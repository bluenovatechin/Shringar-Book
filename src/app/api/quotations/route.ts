import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const quotationItemSchema = z.object({
  serviceName: z.string().min(1),
  participant: z.string().optional(),
  quantity: z.number().int().min(1).default(1),
  unitPrice: z.number().int().min(0),
});

const createQuotationSchema = z.object({
  bookingId: z.string(),
  items: z.array(quotationItemSchema).min(1),
  discount: z.number().int().min(0).default(0),
  travelFee: z.number().int().min(0).default(0),
  advance: z.number().int().min(0).default(0),
  notes: z.string().optional(),
});

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const bookingId = searchParams.get("bookingId");

  const where = bookingId
    ? { bookingId, artistId: session.artistId }
    : { artistId: session.artistId };

  const quotations = await prisma.quotation.findMany({
    where,
    include: {
      items: true,
      booking: { select: { clientName: true, clientPhone: true, occasion: true, city: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ quotations });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();

  // Handle status update (send / accept / reject)
  if (body.action === "UPDATE_STATUS" && body.quotationId) {
    const q = await prisma.quotation.findFirst({
      where: { id: body.quotationId, artistId: session.artistId },
    });
    if (!q) return NextResponse.json({ error: "Quotation not found" }, { status: 404 });

    const updated = await prisma.quotation.update({
      where: { id: q.id },
      data: {
        status: body.status,
        clientNote: body.clientNote ?? q.clientNote,
      },
    });

    // Update booking status when quotation is sent
    if (body.status === "SENT") {
      await prisma.booking.update({
        where: { id: q.bookingId },
        data: { status: "QUOTATION_SENT" },
      });
    }

    return NextResponse.json({ quotation: updated });
  }

  const parsed = createQuotationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input" }, { status: 400 });
  }

  const { bookingId, items, discount, travelFee, advance, notes } = parsed.data;

  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, artistId: session.artistId },
  });
  if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });

  // Get latest version
  const lastQuote = await prisma.quotation.findFirst({
    where: { bookingId, artistId: session.artistId },
    orderBy: { version: "desc" },
  });
  const version = (lastQuote?.version ?? 0) + 1;

  // If previous quotation was SENT, mark it REVISED
  if (lastQuote && lastQuote.status === "SENT") {
    await prisma.quotation.update({
      where: { id: lastQuote.id },
      data: { status: "REVISED" },
    });
  }

  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const totalAmount = subtotal - discount + travelFee;

  const quotation = await prisma.quotation.create({
    data: {
      bookingId,
      artistId: session.artistId,
      version,
      subtotal,
      discount,
      travelFee,
      advance,
      totalAmount,
      notes: notes || null,
      status: "DRAFT",
      items: {
        create: items.map((item) => ({
          serviceName: item.serviceName,
          participant: item.participant || null,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          totalPrice: item.unitPrice * item.quantity,
        })),
      },
    },
    include: { items: true },
  });

  // Update booking status
  await prisma.booking.update({
    where: { id: bookingId },
    data: { status: "QUOTATION_DRAFT" },
  });

  return NextResponse.json({ quotation }, { status: 201 });
}
