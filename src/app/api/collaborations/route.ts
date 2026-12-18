import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { currentUsername } from "@/lib/username";
import { jsonError, parseBody, requireActiveArtist } from "@/lib/api";
import { findSameDayCommitments } from "@/lib/conflicts";
import { notifyArtist } from "@/lib/notify";

export async function GET(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;

  const [receivedInvites, sentInvites] = await Promise.all([
    prisma.helperInvitation.findMany({
      where: { helperId: artistId },
      include: {
        event: {
          select: {
            id: true,
            title: true,
            eventDate: true,
            venue: true,
            mainArtist: { select: { displayName: true, username: true } },
            booking: { select: { id: true, occasion: true, city: true, clientName: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 500,
    }),
    prisma.helperInvitation.findMany({
      where: { event: { mainArtistId: artistId } },
      include: {
        helper: { select: { displayName: true, username: true } },
        event: {
          select: {
            id: true,
            title: true,
            eventDate: true,
            venue: true,
            booking: { select: { id: true, clientName: true, occasion: true, city: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 500,
    }),
  ]);

  // For invitations still waiting, show the helper what else they have that day.
  const pending = receivedInvites.filter((i) => i.status === "PENDING");
  const sameDay = pending.length
    ? await findSameDayCommitments(artistId, pending.map((i) => i.event.eventDate), {
        excludeEventIds: pending.map((i) => i.event.id),
        includeOpen: true,
      })
    : [];

  return NextResponse.json({ receivedInvites, sentInvites, sameDay });
}

const respondSchema = z.object({
  action: z.literal("RESPOND"),
  invitationId: z.string().min(1),
  status: z.enum(["ACCEPTED", "REJECTED"]),
});
const withdrawSchema = z.object({ action: z.literal("WITHDRAW"), invitationId: z.string().min(1) });
const cancelSchema = z.object({ action: z.literal("CANCEL"), invitationId: z.string().min(1) });
const inviteSchema = z.object({
  eventId: z.string().min(1),
  helperUsername: z.string().trim().toLowerCase().min(3).max(40),
  assignedWork: z.string().trim().min(1, "Describe the work").max(300),
  agreedPay: z.number().int().min(0).max(10_000_000).default(0),
});

export async function POST(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId, username } = auth.session;
  const body = await parseBody(req, z.union([respondSchema, withdrawSchema, cancelSchema, inviteSchema]));
  if (!body.ok) return body.res;
  const data = body.data;

  // ── Helper accepts / declines ────────────────────────────────────────────
  if ("action" in data && data.action === "RESPOND") {
    const invite = await prisma.helperInvitation.findFirst({
      where: { id: data.invitationId, helperId: artistId },
      include: { event: { select: { title: true, mainArtistId: true } } },
    });
    if (!invite) return jsonError("Invitation not found", 404);
    if (invite.status !== "PENDING") return jsonError("You have already responded to this invitation", 400);
    if (data.status === "ACCEPTED") {
      const me = await prisma.artistProfile.findUnique({ where: { id: artistId }, select: { canBeHelper: true } });
      if (!me?.canBeHelper) return jsonError("Helper work is turned off for your account. Please contact support.", 403);
    }

    // The helper decides about same-day work; we never block acceptance.
    const updated = await prisma.helperInvitation.update({
      where: { id: invite.id },
      data: { status: data.status },
    });
    await notifyArtist(
      invite.event.mainArtistId,
      data.status === "ACCEPTED" ? "Helper accepted" : "Helper declined",
      `@${username} ${data.status === "ACCEPTED" ? "accepted" : "declined"} "${invite.event.title}".`
    );
    return NextResponse.json({ invitation: updated });
  }

  // ── Helper backs out of an accepted job ──────────────────────────────────
  if ("action" in data && data.action === "WITHDRAW") {
    const invite = await prisma.helperInvitation.findFirst({
      where: { id: data.invitationId, helperId: artistId },
      include: { event: { select: { title: true, mainArtistId: true } } },
    });
    if (!invite) return jsonError("Invitation not found", 404);
    if (invite.status !== "ACCEPTED") return jsonError("Only accepted jobs can be withdrawn", 400);
    const updated = await prisma.helperInvitation.update({ where: { id: invite.id }, data: { status: "CANCELLED", cancelledBy: "HELPER" } });
    await notifyArtist(invite.event.mainArtistId, "Helper withdrew", `@${username} can no longer help with "${invite.event.title}".`);
    return NextResponse.json({ invitation: updated });
  }

  // ── Main artist cancels an invitation ────────────────────────────────────
  if ("action" in data && data.action === "CANCEL") {
    const invite = await prisma.helperInvitation.findFirst({
      where: { id: data.invitationId, event: { mainArtistId: artistId } },
      include: { event: { select: { title: true } } },
    });
    if (!invite) return jsonError("Invitation not found", 404);
    if (invite.status === "CANCELLED") return NextResponse.json({ invitation: invite });
    const updated = await prisma.helperInvitation.update({ where: { id: invite.id }, data: { status: "CANCELLED", cancelledBy: "MAIN" } });
    await notifyArtist(invite.helperId, "Invitation cancelled", `@${username} cancelled your invitation for "${invite.event.title}".`);
    return NextResponse.json({ invitation: updated });
  }

  // ── Main artist sends a new invitation ───────────────────────────────────
  const invite = data as z.infer<typeof inviteSchema>;
  const event = await prisma.event.findFirst({
    where: { id: invite.eventId, mainArtistId: artistId },
    include: { booking: { select: { clientName: true } } },
  });
  if (!event) return jsonError("Event not found", 404);
  const me = await prisma.artistProfile.findUnique({ where: { id: artistId }, select: { canInviteHelpers: true } });
  if (!me?.canInviteHelpers) return jsonError("Inviting helpers is turned off for your account. Please contact support.", 403);

  const helper = await prisma.artistProfile.findUnique({
    where: { username: (await currentUsername(invite.helperUsername)) ?? invite.helperUsername.toLowerCase() },
    include: { user: { select: { status: true } } },
  });
  if (!helper || helper.user.status !== "ACTIVE") return jsonError("Helper artist not found", 404);
  if (helper.id === artistId) return jsonError("Cannot invite yourself", 400);
  if (!helper.canBeHelper) return jsonError(`@${helper.username} isn't taking helper work right now.`, 403);

  const existing = await prisma.helperInvitation.findUnique({
    where: { eventId_helperId: { eventId: event.id, helperId: helper.id } },
  });
  if (existing && existing.status !== "CANCELLED" && existing.status !== "REJECTED") {
    return NextResponse.json({ error: "already_invited", invitation: existing }, { status: 200 });
  }

  // Re-inviting after a cancel/decline reuses the row.
  const invitation = existing
    ? await prisma.helperInvitation.update({
        where: { id: existing.id },
        data: { status: "PENDING", assignedWork: invite.assignedWork, agreedPay: invite.agreedPay, cancelledBy: null },
      })
    : await prisma.helperInvitation.create({
        data: { eventId: event.id, helperId: helper.id, assignedWork: invite.assignedWork, agreedPay: invite.agreedPay },
      });

  await notifyArtist(
    helper.id,
    "New helper invitation",
    `@${username} invited you to help with ${event.booking.clientName} · ${event.title}: ${invite.assignedWork}.`
  );
  return NextResponse.json({ invitation }, { status: 201 });
}
