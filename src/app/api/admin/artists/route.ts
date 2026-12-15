import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { revokeAllSessions } from "@/lib/auth";
import { jsonError, parseBody, requireAdmin } from "@/lib/api";
import { csvResponse, diffFields, logAdminAction, readPaging, toCsv } from "@/lib/audit";

/** Real logins only: support views opened by an admin are not the artist's devices. */
const ownLogins = { impersonatedBy: null } satisfies Prisma.SessionWhereInput;

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
  const statusParam = url.searchParams.get("status");
  const status = statusParam === "ACTIVE" || statusParam === "SUSPENDED" ? statusParam : undefined;
  const asCsv = url.searchParams.get("format") === "csv";
  const { page, pageSize, skip } = readPaging(url);

  const where: Prisma.UserWhereInput = {
    role: "ARTIST",
    ...(status ? { status } : {}),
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
      createdAt: true,
      sessions: { where: ownLogins, orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
      _count: { select: { sessions: { where: { ...ownLogins, revokedAt: null, expiresAt: { gt: now } } } } },
      artistProfile: {
        select: {
          username: true,
          city: true,
          isPublished: true,
          _count: { select: { bookings: true, clients: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    skip: asCsv ? 0 : skip,
    take: asCsv ? 5000 : pageSize,
  });

  const artists = rows.map(({ sessions, _count, ...a }) => ({
    ...a,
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

  const [matching, total, active, suspended, published] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.count({ where: { role: "ARTIST" } }),
    prisma.user.count({ where: { role: "ARTIST", status: "ACTIVE" } }),
    prisma.user.count({ where: { role: "ARTIST", status: "SUSPENDED" } }),
    prisma.artistProfile.count({ where: { isPublished: true, user: { role: "ARTIST" } } }),
  ]);

  return NextResponse.json({
    artists,
    stats: { total, active, suspended, published },
    paging: { page, pageSize, total: matching },
  });
}

const patchSchema = z.object({
  userId: z.string().min(1),
  status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
  fullName: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().max(200).optional(),
  phone: z.string().trim().min(6).max(20).optional(),
  city: z.string().trim().max(100).optional(),
  isPublished: z.boolean().optional(),
  newPassword: z.string().min(6).max(100).optional(),
});

export async function PATCH(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, patchSchema);
  if (!body.ok) return body.res;

  const { userId, status, fullName, email, phone, city, isPublished, newPassword } = body.data;

  const before = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, email: true, phone: true, fullName: true, status: true, artistProfile: { select: { city: true, isPublished: true } } },
  });
  if (!before || before.role !== "ARTIST") return jsonError("Artist not found", 404);
  if ((city !== undefined || isPublished !== undefined) && !before.artistProfile) {
    return jsonError("This artist hasn't set up a profile yet, so city and publishing can't be changed", 400);
  }

  // Give a clear message instead of a 500 when the new email/phone belongs to someone else.
  if (email || phone) {
    const clash = await prisma.user.findFirst({
      where: {
        id: { not: userId },
        OR: [
          ...(email ? [{ email: { equals: email, mode: "insensitive" as const } }] : []),
          ...(phone ? [{ phone }] : []),
        ],
      },
      select: { email: true },
    });
    if (clash) {
      return jsonError(
        clash.email.toLowerCase() === email?.toLowerCase()
          ? "That email is already used by another account"
          : "That phone number is already used by another account",
        409,
      );
    }
  }

  const passwordHash = newPassword ? await bcrypt.hash(newPassword, 12) : undefined;

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(status !== undefined ? { status } : {}),
      ...(fullName !== undefined ? { fullName } : {}),
      ...(email !== undefined ? { email } : {}),
      ...(phone !== undefined ? { phone } : {}),
      ...(passwordHash ? { passwordHash } : {}),
      ...(city !== undefined || isPublished !== undefined
        ? {
            artistProfile: {
              update: {
                ...(city !== undefined ? { city: city || null } : {}),
                ...(isPublished !== undefined ? { isPublished } : {}),
              },
            },
          }
        : {}),
    },
    select: { id: true, email: true, phone: true, fullName: true, role: true, status: true },
  });
  // Suspension and password resets take effect immediately in every tab.
  if (status === "SUSPENDED" || passwordHash) await revokeAllSessions(updated.id);

  const changes = diffFields(
    { fullName: before.fullName, email: before.email, phone: before.phone, status: before.status, city: before.artistProfile?.city ?? "", isPublished: before.artistProfile?.isPublished },
    { fullName, email, phone, status, city, isPublished },
  );
  if (passwordHash) changes.password = { from: "(hidden)", to: "(reset by admin)" };
  if (Object.keys(changes).length) {
    await logAdminAction(auth.session, {
      action: status === "SUSPENDED" && before.status !== "SUSPENDED" ? "artist.suspend" : passwordHash ? "artist.reset_password" : "artist.update",
      targetType: "artist",
      targetId: userId,
      summary: `Edited ${updated.fullName} (${updated.email}): ${Object.keys(changes).join(", ")}`,
      details: changes as Prisma.InputJsonValue,
    });
  }

  return NextResponse.json({ user: updated });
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
