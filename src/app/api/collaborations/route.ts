import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkArtistConflict } from "@/lib/conflicts";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Invitations received by me as a Helper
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

  // Invitations I sent as a Main Artist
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

  const { action, eventId, helperUsername, assignedWork, agreedPay, invitationId, status } =
    await req.json();

  if (action === "RESPOND" && invitationId) {
    const invite = await prisma.helperInvitation.findFirst({
      where: { id: invitationId, helperId: session.artistId },
      include: { event: true },
    });
    if (!invite) return NextResponse.json({ error: "Invitation not found" }, { status: 404 });

    if (status === "ACCEPTED") {
      const conflict = await checkArtistConflict(
        session.artistId,
        invite.event.eventDate,
        invite.event.startTime,
        invite.event.endTime,
        invite.event.id
      );
      if (conflict.hasConflict) {
        return NextResponse.json(
          { error: `Schedule conflict: ${conflict.reason}`, conflict: true },
          { status: 409 }
        );
      }
    }

    const updated = await prisma.helperInvitation.update({
      where: { id: invite.id },
      data: { status },
    });
    return NextResponse.json({ invitation: updated });
  }

  // Send new helper invitation — handle duplicate constraint gracefully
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

  // Check if invitation already exists for this event + helper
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
    return NextResponse.json({ invitation }, { status: 201 });
  } catch (err) {
    // Unique constraint — invitation was created by a concurrent request
    const existing2 = await prisma.helperInvitation.findUnique({
      where: { eventId_helperId: { eventId: event.id, helperId: helper.id } },
    });
    if (existing2) return NextResponse.json({ error: "already_invited", invitation: existing2 }, { status: 200 });
    console.error("Invitation create error:", err);
    return NextResponse.json({ error: "Could not create invitation" }, { status: 500 });
  }
}
