import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError, parseBody, requireAdmin } from "@/lib/api";
import { diffFields, logAdminAction } from "@/lib/audit";
import type { Prisma } from "@prisma/client";

/** Current admin's own account info & active sessions. */
export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;

  const [admin, sessions] = await Promise.all([
    prisma.user.findUnique({
      where: { id: auth.session.userId },
      select: { id: true, fullName: true, email: true, phone: true, role: true, status: true, createdAt: true },
    }),
    prisma.session.findMany({
      where: { userId: auth.session.userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, userAgent: true, createdAt: true, expiresAt: true },
    }),
  ]);
  if (!admin) return jsonError("Account not found", 404);

  return NextResponse.json({
    admin,
    currentSessionId: auth.session.sessionId,
    sessions,
  });
}

const patchSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().max(200).optional(),
  phone: z.string().trim().min(6).max(20).optional(),
});

/** Update the logged-in admin's own profile (name, email, phone). */
export async function PATCH(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, patchSchema);
  if (!body.ok) return body.res;

  const { fullName, email, phone } = body.data;
  const before = await prisma.user.findUnique({
    where: { id: auth.session.userId },
    select: { fullName: true, email: true, phone: true },
  });
  if (!before) return jsonError("Account not found", 404);

  if (email || phone) {
    const clash = await prisma.user.findFirst({
      where: {
        id: { not: auth.session.userId },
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

  const updated = await prisma.user.update({
    where: { id: auth.session.userId },
    data: {
      ...(fullName !== undefined ? { fullName } : {}),
      ...(email !== undefined ? { email: email.toLowerCase() } : {}),
      ...(phone !== undefined ? { phone } : {}),
    },
    select: { id: true, fullName: true, email: true, phone: true, role: true, status: true },
  });

  const changes = diffFields(before, { fullName, email: email?.toLowerCase(), phone });
  if (Object.keys(changes).length) {
    await logAdminAction(auth.session, {
      action: "admin.update_self",
      targetType: "admin",
      targetId: updated.id,
      summary: `Updated own admin profile: ${Object.keys(changes).join(", ")}`,
      details: changes as Prisma.InputJsonValue,
    });
  }

  return NextResponse.json({ admin: updated });
}
