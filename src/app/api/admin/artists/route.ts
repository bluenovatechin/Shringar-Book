import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { revokeAllSessions } from "@/lib/auth";
import { jsonError, parseBody, requireAdmin } from "@/lib/api";
import { csvResponse, diffFields, logAdminAction, readPaging, toCsv } from "@/lib/audit";
import { notifyArtist } from "@/lib/notify";
import { changeUsername, UsernameChangeError } from "@/lib/usernameChange";
import { buildSubscriptionSummary } from "@/lib/subscription";

/** Real logins only: support views opened by an admin are not the artist's devices. */
const ownLogins = { impersonatedBy: null } satisfies Prisma.SessionWhereInput;

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
  // status: ACTIVE / SUSPENDED, or a view: PENDING (waiting for approval), CLOSED (booking form off), FEATURED.
  const statusParam = url.searchParams.get("status");
  const status = statusParam === "ACTIVE" || statusParam === "SUSPENDED" ? statusParam : undefined;
  const view: Prisma.ArtistProfileWhereInput | undefined =
    statusParam === "PENDING" ? { approval: "PENDING" }
    : statusParam === "CLOSED" ? { acceptingEnquiries: false }
    : statusParam === "FEATURED" ? { featured: true }
    : undefined;
  const asCsv = url.searchParams.get("format") === "csv";
  const { page, pageSize, skip } = readPaging(url);

  const where: Prisma.UserWhereInput = {
    role: "ARTIST",
    ...(status ? { status } : {}),
    ...(view ? { artistProfile: view } : {}),
    ...(q
      ? {
          OR: [
            { fullName: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
            { phone: { contains: q } },
            { artistProfile: { username: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const now = new Date();
  const rows = await prisma.user.findMany({
    where,
    select: {
      id: true,
      email: true,
      phone: true,
      fullName: true,
      status: true,
      suspendedReason: true,
      createdAt: true,
      sessions: { where: ownLogins, orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
      _count: { select: { sessions: { where: { ...ownLogins, revokedAt: null, expiresAt: { gt: now } } } } },
      artistProfile: {
        select: {
          id: true,
          username: true,
          city: true,
          isPublished: true,
          acceptingEnquiries: true,
          featured: true,
          approval: true,
          subscriptionPlan: true,
          subscriptionStatus: true,
          subscriptionStartAt: true,
          subscriptionEndsAt: true,
          subscriptionClosedReason: true,
          _count: { select: { bookings: true, clients: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    skip: asCsv ? 0 : skip,
    take: asCsv ? 5000 : pageSize,
  });

  const artists = rows.map(({ sessions, _count, artistProfile, ...a }) => ({
    ...a,
    artistProfile: artistProfile
      ? {
          ...artistProfile,
          subscription: buildSubscriptionSummary(artistProfile, now),
        }
      : null,
    lastLoginAt: sessions[0]?.createdAt ?? null,
    activeDevices: _count.sessions,
  }));

  if (asCsv) {
    return csvResponse(
      `artists-${now.toISOString().slice(0, 10)}.csv`,
      toCsv(
        ["Name", "Username", "Email", "Phone", "City", "Status", "Published", "Clients", "Bookings", "Joined", "Last login"],
        artists.map((a) => [
          a.fullName,
          a.artistProfile?.username,
          a.email,
          a.phone,
          a.artistProfile?.city,
          a.status,
          a.artistProfile?.isPublished ? "Yes" : "No",
          a.artistProfile?._count.clients ?? 0,
          a.artistProfile?._count.bookings ?? 0,
          a.createdAt.toISOString().slice(0, 10),
          a.lastLoginAt ? a.lastLoginAt.toISOString().slice(0, 16).replace("T", " ") : "",
        ]),
      ),
    );
  }

  const [matching, total, active, suspended, published, pending] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.count({ where: { role: "ARTIST" } }),
    prisma.user.count({ where: { role: "ARTIST", status: "ACTIVE" } }),
    prisma.user.count({ where: { role: "ARTIST", status: "SUSPENDED" } }),
    prisma.artistProfile.count({ where: { isPublished: true, user: { role: "ARTIST" } } }),
    prisma.artistProfile.count({ where: { approval: "PENDING", user: { role: "ARTIST" } } }),
  ]);

  return NextResponse.json({
    artists,
    stats: { total, active, suspended, published, pending },
    paging: { page, pageSize, total: matching },
  });
}

const patchSchema = z.object({
  userId: z.string().min(1),
  // Account (login) details
  status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
  suspendedReason: z.string().trim().max(300).nullable().optional(),
  fullName: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().max(200).optional(),
  phone: z.string().trim().min(6).max(20).optional(),
  newPassword: z.string().min(6).max(100).optional(),
  // Public profile
  username: z.string().trim().min(1).max(100).optional(),
  displayName: z.string().trim().min(2).max(120).optional(),
  bio: z.string().trim().max(2000).nullable().optional(),
  city: z.string().trim().max(100).optional(),
  isPublished: z.boolean().optional(),
  showPhonePublic: z.boolean().optional(),
  // Admin switches
  acceptingEnquiries: z.boolean().optional(),
  canInviteHelpers: z.boolean().optional(),
  canBeHelper: z.boolean().optional(),
  featured: z.boolean().optional(),
  approval: z.enum(["APPROVED", "PENDING", "REJECTED"]).optional(),
  adminNote: z.string().trim().max(2000).nullable().optional(),
  /** finish: mark first-run setup done. restart: send them through setup again. */
  setup: z.enum(["finish", "restart"]).optional(),
  replayTour: z.boolean().optional(),
});

const PROFILE_FIELDS = [
  "displayName", "bio", "city", "isPublished", "showPhonePublic",
  "acceptingEnquiries", "canInviteHelpers", "canBeHelper", "featured", "approval", "adminNote",
] as const;

export async function PATCH(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, patchSchema);
  if (!body.ok) return body.res;
  const d = body.data;

  const before = await prisma.user.findUnique({
    where: { id: d.userId },
    select: {
      role: true, email: true, phone: true, fullName: true, status: true, suspendedReason: true,
      artistProfile: {
        select: {
          id: true, username: true, displayName: true, bio: true, city: true, isPublished: true, showPhonePublic: true,
          acceptingEnquiries: true, canInviteHelpers: true, canBeHelper: true, featured: true, approval: true, adminNote: true,
        },
      },
    },
  });
  if (!before || before.role !== "ARTIST") return jsonError("Artist not found", 404);
  const profile = before.artistProfile;
  const touchesProfile = PROFILE_FIELDS.some((k) => d[k] !== undefined) || d.username !== undefined || d.setup || d.replayTour;
  if (touchesProfile && !profile) {
    return jsonError("This artist hasn't set up a profile yet, so profile settings can't be changed", 400);
  }

  // Give a clear message instead of a 500 when the new email/phone belongs to someone else.
  if (d.email || d.phone) {
    const clash = await prisma.user.findFirst({
      where: {
        id: { not: d.userId },
        OR: [
          ...(d.email ? [{ email: { equals: d.email, mode: "insensitive" as const } }] : []),
          ...(d.phone ? [{ phone: d.phone }] : []),
        ],
      },
      select: { email: true },
    });
    if (clash) {
      return jsonError(
        clash.email.toLowerCase() === d.email?.toLowerCase()
          ? "That email is already used by another account"
          : "That phone number is already used by another account",
        409,
      );
    }
  }

  // Username first: it can fail (taken, invalid), and then nothing else should change.
  let usernameChange: { username: string; previous: string } | null = null;
  if (d.username !== undefined && profile && d.username.toLowerCase() !== profile.username) {
    try {
      usernameChange = await changeUsername(profile.id, d.username, { enforceLimit: false });
    } catch (err) {
      if (err instanceof UsernameChangeError) return jsonError(err.message, err.status);
      throw err;
    }
  }

  const passwordHash = d.newPassword ? await bcrypt.hash(d.newPassword, 12) : undefined;
  const profileData: Prisma.ArtistProfileUpdateInput = {};
  for (const k of PROFILE_FIELDS) {
    const v = d[k];
    if (v !== undefined) (profileData as Record<string, unknown>)[k] = k === "city" || k === "bio" || k === "adminNote" ? (v || null) : v;
  }
  if (d.setup === "finish") Object.assign(profileData, { onboardedAt: new Date() });
  if (d.setup === "restart") Object.assign(profileData, { onboardedAt: null, onboardingStep: 0 });
  if (d.replayTour) Object.assign(profileData, { tourDoneAt: null });

  const updated = await prisma.user.update({
    where: { id: d.userId },
    data: {
      ...(d.status !== undefined ? { status: d.status } : {}),
      // Reactivating clears the reason; suspending keeps the one given (or none).
      ...(d.status === "ACTIVE" ? { suspendedReason: null } : d.suspendedReason !== undefined ? { suspendedReason: d.suspendedReason || null } : {}),
      ...(d.fullName !== undefined ? { fullName: d.fullName } : {}),
      ...(d.email !== undefined ? { email: d.email } : {}),
      ...(d.phone !== undefined ? { phone: d.phone } : {}),
      ...(passwordHash ? { passwordHash } : {}),
      ...(Object.keys(profileData).length ? { artistProfile: { update: profileData } } : {}),
    },
    select: { id: true, email: true, phone: true, fullName: true, role: true, status: true },
  });
  // Suspension and password resets take effect immediately in every tab.
  if (d.status === "SUSPENDED" || passwordHash) await revokeAllSessions(updated.id);

  // Tell the artist when an admin approves or rejects them.
  if (profile && d.approval && d.approval !== profile.approval && d.approval !== "PENDING") {
    await notifyArtist(
      profile.id,
      d.approval === "APPROVED" ? "Your account is approved" : "Your account wasn't approved",
      d.approval === "APPROVED"
        ? "Clients can now see your profile and use your booking form (once you turn on your public profile)."
        : "Clients can't see your profile or booking form. Please contact support.",
    );
  }

  const { artistProfile: beforeProfile, role: _role, ...beforeUser } = before;
  void _role;
  const changes = diffFields(
    { ...beforeUser, ...(beforeProfile ?? {}) } as Record<string, unknown>,
    {
      status: d.status, suspendedReason: d.suspendedReason, fullName: d.fullName, email: d.email, phone: d.phone,
      ...Object.fromEntries(PROFILE_FIELDS.map((k) => [k, d[k]])),
    },
  );
  if (usernameChange) changes.username = { from: usernameChange.previous, to: usernameChange.username };
  if (passwordHash) changes.password = { from: "(hidden)", to: "(reset by admin)" };
  if (d.setup) changes.setup = { from: null, to: d.setup === "finish" ? "marked finished" : "restarted" };
  if (d.replayTour) changes.tour = { from: null, to: "will replay" };
  if (Object.keys(changes).length) {
    await logAdminAction(auth.session, {
      action:
        d.status === "SUSPENDED" && before.status !== "SUSPENDED" ? "artist.suspend"
        : d.approval && d.approval !== profile?.approval ? `artist.${d.approval.toLowerCase()}`
        : passwordHash ? "artist.reset_password"
        : "artist.update",
      targetType: "artist",
      targetId: d.userId,
      summary: `Edited ${updated.fullName} (${updated.email}): ${Object.keys(changes).join(", ")}`,
      details: changes as Prisma.InputJsonValue,
    });
  }

  return NextResponse.json({ user: updated, username: usernameChange?.username });
}

const deleteSchema = z.object({
  userId: z.string().min(1),
  /** The artist's email, typed by the admin, so a mis-click can't delete an account. */
  confirmEmail: z.string().trim().min(3),
});

/** Permanently delete an artist account and everything in it (clients, bookings, invoices...). */
export async function DELETE(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, deleteSchema);
  if (!body.ok) return body.res;

  const user = await prisma.user.findUnique({
    where: { id: body.data.userId },
    select: {
      id: true, role: true, email: true, phone: true, fullName: true,
      artistProfile: { select: { username: true, _count: { select: { bookings: true, clients: true, invoices: true } } } },
    },
  });
  if (!user || user.role !== "ARTIST") return jsonError("Artist not found", 404);
  if (user.email.toLowerCase() !== body.data.confirmEmail.toLowerCase()) {
    return jsonError("The email you typed doesn't match this artist's email", 400);
  }

  await prisma.user.delete({ where: { id: user.id } });
  await logAdminAction(auth.session, {
    action: "artist.delete",
    targetType: "artist",
    targetId: user.id,
    summary: `Deleted artist ${user.fullName} (${user.email}, @${user.artistProfile?.username ?? "no profile"})`,
    details: { email: user.email, phone: user.phone, counts: user.artistProfile?._count ?? null },
  });
  return NextResponse.json({ ok: true });
}
