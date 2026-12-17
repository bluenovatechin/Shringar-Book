import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { revokeAllSessions } from "@/lib/auth";
import { jsonError, parseBody, requireAdmin } from "@/lib/api";
import { logAdminAction } from "@/lib/audit";
import { isOwnerAdmin, ownerAdminIds } from "@/lib/adminRoles";

const OWNER_ONLY = "Only the owner can add or change admin accounts.";

/** List all ADMIN accounts. */
export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;

  const admins = await prisma.user.findMany({
    where: { role: "ADMIN" },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      status: true,
      createdAt: true,
      _count: { select: { sessions: { where: { revokedAt: null, expiresAt: { gt: new Date() } } } } },
    },
  });

  const owners = await ownerAdminIds();
  return NextResponse.json({
    admins: admins.map((a) => ({ ...a, isOwner: owners.includes(a.id) })),
    currentUserId: auth.session.userId,
    canManage: owners.includes(auth.session.userId),
  });
}

const createSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(200),
  phone: z.string().trim().min(6).max(20),
  password: z.string().min(8, "Password must be at least 8 characters").max(100),
});

/** Create a new ADMIN account (owner only). */
export async function POST(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  if (!(await isOwnerAdmin(auth.session.userId))) return jsonError(OWNER_ONLY, 403);
  const body = await parseBody(req, createSchema);
  if (!body.ok) return body.res;

  const email = body.data.email.toLowerCase();
  const passwordHash = await bcrypt.hash(body.data.password, 12);

  const existing = await prisma.user.findFirst({
    where: { OR: [{ email: { equals: email, mode: "insensitive" } }, { phone: body.data.phone }] },
    select: { id: true, email: true, phone: true, role: true },
  });

  if (existing) {
    // Never turn an artist into an admin: they would lose their dashboard and bookings view.
    if (existing.role === "ADMIN") return jsonError("That person is already an admin", 409);
    return jsonError(
      existing.email.toLowerCase() === email
        ? "That email belongs to an artist account. Use a different email for the admin login."
        : "That phone number belongs to another account",
      409,
    );
  }

  const created = await prisma.user.create({
    data: {
      fullName: body.data.fullName,
      email,
      phone: body.data.phone,
      passwordHash,
      role: "ADMIN",
      status: "ACTIVE",
    },
    select: { id: true, fullName: true, email: true, phone: true, status: true },
  });

  await logAdminAction(auth.session, {
    action: "admin.create",
    targetType: "admin",
    targetId: created.id,
    summary: `Created new ADMIN ${created.fullName} (${created.email})`,
  });

  return NextResponse.json({ admin: created }, { status: 201 });
}

const patchSchema = z.object({
  userId: z.string().min(1),
  status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
  newPassword: z.string().min(8).max(100).optional(),
  forceLogout: z.boolean().optional(),
});

/** Manage another ADMIN account (suspend/activate, reset password, force logout). */
export async function PATCH(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, patchSchema);
  if (!body.ok) return body.res;

  const { userId, status, newPassword, forceLogout } = body.data;
  if (!(await isOwnerAdmin(auth.session.userId))) return jsonError(OWNER_ONLY, 403);
  if (userId === auth.session.userId && status === "SUSPENDED") {
    return jsonError("You cannot suspend your own account", 400);
  }
  if (status === "SUSPENDED" && (await ownerAdminIds()).includes(userId)) {
    return jsonError("The owner account can't be suspended", 400);
  }

  const target = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true, fullName: true, email: true } });
  if (!target || target.role !== "ADMIN") return jsonError("Admin account not found", 404);

  const passwordHash = newPassword ? await bcrypt.hash(newPassword, 12) : undefined;
  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(status !== undefined ? { status } : {}),
      ...(passwordHash ? { passwordHash } : {}),
    },
    select: { id: true, fullName: true, email: true, phone: true, status: true },
  });

  if (status === "SUSPENDED" || passwordHash || forceLogout) {
    await revokeAllSessions(updated.id, updated.id === auth.session.userId ? auth.session.sessionId : undefined);
  }

  await logAdminAction(auth.session, {
    action: "admin.manage",
    targetType: "admin",
    targetId: updated.id,
    summary: `Updated admin ${updated.fullName} (${updated.email}): ${[
      status ? (status === "SUSPENDED" ? "suspended" : "reactivated") : "",
      passwordHash ? "password reset" : "",
      forceLogout ? "signed out everywhere" : "",
    ].filter(Boolean).join(", ") || "no change"}`,
  });

  return NextResponse.json({ admin: updated });
}
