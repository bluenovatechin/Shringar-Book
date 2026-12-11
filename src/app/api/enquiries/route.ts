import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { sendBrevoEmail } from "@/lib/brevo";

const enquirySchema = z.object({
  username: z.string().min(1),
  token: z.string().optional(),
  clientName: z.string().min(2),
  clientPhone: z.string().min(10),
  clientEmail: z.string().email().optional().or(z.literal("")),
  eventAddress: z.string().optional(),
  city: z.string().optional(),
  occasion: z.string().min(2),
  eventDate: z.string().min(1),
  endDate: z.string().optional(),
  days: z.number().int().min(1).max(15).default(1),
  startTime: z.string().default("09:00"),
  endTime: z.string().default("13:00"),
  requirements: z.string().optional(),
  notes: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = enquirySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid enquiry data" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const artist = await prisma.artistProfile.findUnique({
      where: { username: data.username.toLowerCase() },
      include: { user: { select: { id: true, email: true, fullName: true } } },
    });

    if (!artist) {
      return NextResponse.json({ error: "Artist not found" }, { status: 404 });
    }

    // Upsert client for this artist (tenant-isolated by artistId + phone)
    const client = await prisma.client.upsert({
      where: {
        artistId_phone: { artistId: artist.id, phone: data.clientPhone },
      },
      update: {
        name: data.clientName,
        email: data.clientEmail || undefined,
        address: data.eventAddress || undefined,
        city: data.city || undefined,
      },
      create: {
        artistId: artist.id,
        name: data.clientName,
        phone: data.clientPhone,
        email: data.clientEmail || null,
        address: data.eventAddress || null,
        city: data.city || null,
      },
    });

    const numDays = Math.max(1, Math.min(15, data.days || 1));
    const start = new Date(data.eventDate);
    const eventCreates = Array.from({ length: numDays }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return {
        mainArtistId: artist.id,
        title: numDays > 1 ? `${data.occasion} (Day ${i + 1}/${numDays})` : data.occasion,
        eventDate: d,
        startTime: data.startTime,
        endTime: data.endTime,
        venue: data.eventAddress || data.city || null,
      };
    });

    const booking = await prisma.booking.create({
      data: {
        artistId: artist.id,
        clientId: client.id,
        clientName: data.clientName,
        clientPhone: data.clientPhone,
        clientEmail: data.clientEmail || null,
        eventAddress: data.eventAddress || null,
        city: data.city || null,
        occasion: data.occasion,
        requirements: data.requirements || null,
        notes: data.notes || null,
        status: "NEW_ENQUIRY",
        events: {
          create: eventCreates,
        },
      },
    });

    await prisma.notification.create({
      data: {
        userId: artist.user.id,
        title: "New Booking Enquiry",
        message: `${data.clientName} sent an enquiry for ${data.occasion} on ${data.eventDate}.`,
        link: "/dashboard/bookings",
      },
    });

    await sendBrevoEmail({
      toEmail: artist.user.email,
      toName: artist.user.fullName,
      subject: `New Booking Enquiry from ${data.clientName}`,
      htmlContent: `<p>Hi ${artist.displayName},</p><p>You received a new enquiry for <strong>${data.occasion}</strong> on <strong>${data.eventDate}</strong> from ${data.clientName} (${data.clientPhone}).</p>`,
    });

    return NextResponse.json({ bookingId: booking.id, status: booking.status }, { status: 201 });
  } catch (err) {
    console.error("Enquiry error:", err);
    return NextResponse.json({ error: "Failed to submit enquiry" }, { status: 500 });
  }
}
