import { prisma } from "./prisma";
import { addDaysUTC, dateKey } from "./dates";

/**
 * Same-day commitments for an artist.
 *
 * Artists often take 2–3 clients on the same day, so this NEVER blocks
 * anything. It only reports what else is already on those dates, and the
 * artist decides whether to go ahead. Comparison is by calendar date only —
 * times are not used anywhere in the product.
 */
export interface SameDayItem {
  date: string; // YYYY-MM-DD
  kind: "BOOKING" | "HELPER" | "BLOCKED";
  label: string;
  bookingId?: string;
}

export async function findSameDayCommitments(
  artistId: string,
  dates: Date[],
  /** includeOpen: also list your own bookings not confirmed yet (enquiries in talks). */
  opts: { excludeBookingId?: string; excludeEventIds?: string[]; includeOpen?: boolean } = {}
): Promise<SameDayItem[]> {
  if (dates.length === 0) return [];
  const keys = new Set(dates.map(dateKey));
  const sorted = [...dates].sort((a, b) => a.getTime() - b.getTime());
  const range = { gte: sorted[0], lt: addDaysUTC(sorted[sorted.length - 1], 1) };
  const excludeEventIds = opts.excludeEventIds ?? [];

  const [blocks, events, helperJobs] = await Promise.all([
    prisma.availabilityBlock.findMany({
      where: { artistId, blockDate: range },
      select: { blockDate: true, reason: true },
    }),
    prisma.event.findMany({
      where: {
        mainArtistId: artistId,
        eventDate: range,
        booking: {
          status: opts.includeOpen ? { notIn: ["CANCELLED", "REJECTED"] } : "CONFIRMED",
          ...(opts.excludeBookingId ? { id: { not: opts.excludeBookingId } } : {}),
        },
        ...(excludeEventIds.length ? { id: { notIn: excludeEventIds } } : {}),
      },
      select: {
        eventDate: true,
        title: true,
        venue: true,
        booking: { select: { id: true, clientName: true, status: true, city: true } },
      },
    }),
    prisma.helperInvitation.findMany({
      where: {
        helperId: artistId,
        status: "ACCEPTED",
        event: {
          eventDate: range,
          ...(excludeEventIds.length ? { id: { notIn: excludeEventIds } } : {}),
        },
      },
      select: {
        event: {
          select: {
            eventDate: true,
            title: true,
            venue: true,
            mainArtist: { select: { displayName: true } },
          },
        },
      },
    }),
  ]);

  const out: SameDayItem[] = [];
  for (const b of blocks) {
    const date = dateKey(b.blockDate);
    if (keys.has(date)) out.push({ date, kind: "BLOCKED", label: `You marked this day unavailable${b.reason ? ` (${b.reason})` : ""}` });
  }
  for (const e of events) {
    const date = dateKey(e.eventDate);
    if (keys.has(date)) {
      const place = e.venue || e.booking.city;
      const unconfirmed = e.booking.status !== "CONFIRMED" && e.booking.status !== "COMPLETED";
      out.push({
        date, kind: "BOOKING", bookingId: e.booking.id,
        label: `Your booking: ${e.booking.clientName} · ${e.title}${place ? ` at ${place}` : ""}${unconfirmed ? " (not confirmed yet)" : ""}`,
      });
    }
  }
  for (const h of helperJobs) {
    const date = dateKey(h.event.eventDate);
    if (keys.has(date)) {
      out.push({ date, kind: "HELPER", label: `Helping ${h.event.mainArtist.displayName} · ${h.event.title}${h.event.venue ? ` at ${h.event.venue}` : ""}` });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
