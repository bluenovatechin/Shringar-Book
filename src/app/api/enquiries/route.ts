import { after, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { currentUsername } from "@/lib/username";
import { escapeHtml, sendBrevoEmail } from "@/lib/brevo";
import { clientIp, jsonError, parseBody } from "@/lib/api";
import { rateLimit } from "@/lib/rateLimit";
import { addDaysUTC, dateKey, dateOnlySchema, parseDateOnly } from "@/lib/dates";
import { logServerError } from "@/lib/errorLog";
import { bookingClosedReason } from "@/lib/artistAccess";
import { getSiteSettings } from "@/lib/siteSettings";
import { isBotSubmission } from "@/lib/honeypot";

const enquirySchema = z.object({
  username: z.string().trim().min(1).max(40),
  token: z.string().trim().max(64).optional(),
  clientName: z.string().trim().min(2, "Please enter your name").max(100),
  clientPhone: z.string().trim().min(10, "Please enter a valid phone number").max(15).regex(/^\+?[0-9]+$/, "Phone number must contain only digits"),
  clientEmail: z.string().trim().email().max(200).optional().or(z.literal("")),
  eventAddress: z.string().trim().max(300).optional(),
  city: z.string().trim().max(100).optional(),
  occasion: z.string().trim().min(2).max(100),
  eventDate: dateOnlySchema,
  days: z.number().int().min(1).max(15).default(1),
  events: z.array(z.object({ name: z.string().trim().min(1).max(100), date: dateOnlySchema })).max(15).optional(),
  requirements: z.string().trim().max(3000).optional(),
  notes: z.string().trim().max(2000).optional(),
});

export async function POST(req: Request) {
  try {
    if (!(await rateLimit(`enquiry:ip:${clientIp(req)}`, 10, 60 * 60))) {
      return jsonError("Too many enquiries from this network. Please try again later.", 429);
    }

    // A bot filled the hidden field: answer like a success, save nothing.
    if (isBotSubmission(await req.clone().json().catch(() => null))) {
      return NextResponse.json({ bookingId: "received", status: "NEW_ENQUIRY" }, { status: 201 });
    }

    const body = await parseBody(req, enquirySchema);
    if (!body.ok) return body.res;
    const data = body.data;

    const artist = await prisma.artistProfile.findUnique({
      where: { username: (await currentUsername(data.username)) ?? data.username.toLowerCase() },
      include: { user: { select: { id: true, email: true, fullName: true, status: true } } },
    });
    if (!artist) return jsonError("Artist not found", 404);
    const closed = bookingClosedReason(artist, await getSiteSettings());
    if (closed) return jsonError(closed, 403);

    // A specific booking link was used: it must belong to this artist and still be on.
    if (data.token) {
      const link = await prisma.bookingLink.findUnique({ where: { token: data.token } });
      if (!link || link.artistId !== artist.id || !link.isActive) {
        return jsonError("This booking link is no longer active. Please contact the artist directly.", 410);
      }
    }

    const start = parseDateOnly(data.eventDate)!;
    const today = parseDateOnly(new Date().toISOString())!;
    if (start.getTime() < addDaysUTC(today, -1).getTime()) {
      return jsonError("Please choose a date in the future", 400);
    }
    const dates = Array.from({ length: data.days }, (_, i) => addDaysUTC(start, i));

    // Days the artist explicitly marked unavailable can't be requested.
    const blocked = await prisma.availabilityBlock.findMany({
      where: { artistId: artist.id, blockDate: { gte: dates[0], lt: addDaysUTC(dates[dates.length - 1], 1) } },
      select: { blockDate: true },
    });
    if (blocked.length > 0) {
      const list = [...new Set(blocked.map((b) => dateKey(b.blockDate)))].join(", ");
      return jsonError(`The artist is not available on ${list}. Please choose another date.`, 409);
    }

    const booking = await prisma.$transaction(async (tx) => {
      const client = await tx.client.upsert({
        where: { artistId_phone: { artistId: artist.id, phone: data.clientPhone } },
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

      const created = await tx.booking.create({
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
            create: (data.events?.length
              ? data.events.map((ev) => ({
                  mainArtistId: artist.id,
                  title: ev.name,
                  eventDate: parseDateOnly(ev.date)!,
                  startTime: "00:00",
                  endTime: "23:59",
                  venue: data.eventAddress || data.city || null,
                }))
              : dates.map((d, i) => ({
                  mainArtistId: artist.id,
                  title: dates.length > 1 ? `${data.occasion} (Day ${i + 1}/${dates.length})` : data.occasion,
                  eventDate: d,
                  startTime: "00:00",
                  endTime: "23:59",
                  venue: data.eventAddress || data.city || null,
                }))),
          },
        },
      });

      await tx.notification.create({
        data: {
          userId: artist.user.id,
          title: "New Booking Enquiry",
          message: `${data.clientName} sent an enquiry for ${data.occasion} on ${data.eventDate}.`,
          link: "/dashboard",
        },
      });
      return created;
    });

    // Sent after the response, so the visitor never waits for the email service.
    after(() => sendBrevoEmail({
      toEmail: artist.user.email,
      toName: artist.user.fullName,
      subject: `New Booking Enquiry from ${data.clientName.slice(0, 60)}`,
      htmlContent: `<p>Hi ${escapeHtml(artist.displayName)},</p><p>You received a new enquiry for <strong>${escapeHtml(data.occasion)}</strong> on <strong>${escapeHtml(data.eventDate)}</strong> from ${escapeHtml(data.clientName)} (${escapeHtml(data.clientPhone)}).</p>`,
    }));

    return NextResponse.json({ bookingId: booking.id, status: booking.status }, { status: 201 });
  } catch (err) {
    await logServerError(err, req, "Enquiry error");
    return jsonError("Failed to submit enquiry", 500);
  }
}
