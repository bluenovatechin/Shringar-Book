import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkArtistConflict } from "@/lib/conflicts";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const receivedInvites = await prisma.helperInvitation.findMany({
    where: { helperId: session.artistId },
    include: {
      event: {
        include: {
          mainArtist: { select: { displayName: true, username: true } },
          booking: { select: { occasion: true, city: true, clientName: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const sentInvites = await prisma.helperInvitation.findMany({
    where: { event: { mainArtistId: session.artistId } },
    include: {
      helper: { select: { displayName: true, username: true } },
      event: {
        select: {
          title: true,
          eventDate: true,
          startTime: true,
          endTime: true,
          booking: { select: { clientName: true, occasion: true, city: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ receivedInvites, sentInvites });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { action, eventId, helperUsername, assignedWork, agreedPay, invitationId, status, forceAccept } =
    await req.json();

  // ── RESPOND to an invitation ────────────────────────────────────────────────
  if (action === "RESPOND" && invitationId) {
    const invite = await prisma.helperInvitation.findFirst({
      where: { id: invitationId, helperId: session.artistId },
      include: { event: true },
    });
    if (!invite) return NextResponse.json({ error: "Invitation not found" }, { status: 404 });

    // Never block acceptance due to schedule conflict — the helper decides.
    // We just accept unconditionally. The main artist and helper can coordinate.
    const updated = await prisma.helperInvitation.update({
      where: { id: invite.id },
      data: { status },
    });
    return NextResponse.json({ invitation: updated });
  }

  // ── SEND new invitation ─────────────────────────────────────────────────────
  const event = await prisma.event.findFirst({
    where: { id: eventId, mainArtistId: session.artistId },
  });
  if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });

  const helper = await prisma.artistProfile.findUnique({
    where: { username: String(helperUsername).toLowerCase() },
  });
  if (!helper) return NextResponse.json({ error: "Helper artist not found" }, { status: 404 });
  if (helper.id === session.artistId) {
    return NextResponse.json({ error: "Cannot invite yourself" }, { status: 400 });
  }

  // Check helper's own conflict — warn but still allow sending
  const helperConflict = await checkArtistConflict(
    helper.id,
    event.eventDate,
    event.startTime,
    event.endTime,
    event.id
  );

  const existing = await prisma.helperInvitation.findUnique({
    where: { eventId_helperId: { eventId: event.id, helperId: helper.id } },
  });
  if (existing) {
    return NextResponse.json(
      { error: "already_invited", invitation: existing },
      { status: 200 }
    );
  }

  try {
    const invitation = await prisma.helperInvitation.create({
      data: {
        eventId: event.id,
        helperId: helper.id,
        assignedWork: assignedWork || "Event Support",
        agreedPay: Number(agreedPay || 0),
      },
    });
    return NextResponse.json(
      {
        invitation,
        // Let the client know if there's a schedule conflict for the helper
        helperConflict: helperConflict.hasConflict ? helperConflict.reason : null,
      },
      { status: 201 }
    );
  } catch {
    const existing2 = await prisma.helperInvitation.findUnique({
      where: { eventId_helperId: { eventId: event.id, helperId: helper.id } },
    });
    if (existing2) return NextResponse.json({ error: "already_invited", invitation: existing2 }, { status: 200 });
    return NextResponse.json({ error: "Could not create invitation" }, { status: 500 });
  }
}
