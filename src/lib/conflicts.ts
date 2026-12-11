import { prisma } from "./prisma";

function toMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function rangesOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  return toMinutes(startA) < toMinutes(endB) && toMinutes(startB) < toMinutes(endA);
}

export interface ConflictResult {
  hasConflict: boolean;
  reason?: string;
}

/**
 * Checks whether an artist has any overlapping confirmed events,
 * accepted helper assignments, or manual availability blocks on a given date & time range.
 */
export async function checkArtistConflict(
  artistId: string,
  eventDate: Date,
  startTime: string,
  endTime: string,
  excludeEventId?: string
): Promise<ConflictResult> {
  const dayStart = new Date(eventDate);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(eventDate);
  dayEnd.setHours(23, 59, 59, 999);

  // 1. Check manual availability blocks
  const blocks = await prisma.availabilityBlock.findMany({
    where: {
      artistId,
      blockDate: { gte: dayStart, lte: dayEnd },
    },
  });

  for (const block of blocks) {
    if (!block.startTime || !block.endTime) {
      return { hasConflict: true, reason: `Full day blocked: ${block.reason || "Unavailable"}` };
    }
    if (rangesOverlap(startTime, endTime, block.startTime, block.endTime)) {
      return {
        hasConflict: true,
        reason: `Blocked time (${block.startTime} - ${block.endTime}): ${block.reason || "Unavailable"}`,
      };
    }
  }

  // 2. Check confirmed Main Artist events
  const mainEvents = await prisma.event.findMany({
    where: {
      mainArtistId: artistId,
      eventDate: { gte: dayStart, lte: dayEnd },
      id: excludeEventId ? { not: excludeEventId } : undefined,
      booking: { status: "CONFIRMED" },
    },
    select: { title: true, startTime: true, endTime: true },
  });

  for (const ev of mainEvents) {
    if (rangesOverlap(startTime, endTime, ev.startTime, ev.endTime)) {
      return {
        hasConflict: true,
        reason: `Overlaps with confirmed event "${ev.title}" (${ev.startTime} - ${ev.endTime})`,
      };
    }
  }

  // 3. Check accepted Helper assignments
  const helperAssignments = await prisma.helperInvitation.findMany({
    where: {
      helperId: artistId,
      status: "ACCEPTED",
      event: {
        eventDate: { gte: dayStart, lte: dayEnd },
        id: excludeEventId ? { not: excludeEventId } : undefined,
      },
    },
    include: { event: { select: { title: true, startTime: true, endTime: true } } },
  });

  for (const inv of helperAssignments) {
    if (rangesOverlap(startTime, endTime, inv.event.startTime, inv.event.endTime)) {
      return {
        hasConflict: true,
        reason: `Overlaps with helper assignment "${inv.event.title}" (${inv.event.startTime} - ${inv.event.endTime})`,
      };
    }
  }

  return { hasConflict: false };
}
