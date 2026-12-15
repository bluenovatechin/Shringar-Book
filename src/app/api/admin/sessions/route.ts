import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { revokeAllSessions } from "@/lib/auth";
import { jsonError, parseBody, requireAdmin } from "@/lib/api";
import { logAdminAction } from "@/lib/audit";

/** An artist's recent logins (newest first), including support views opened by admins. */
export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  const userId = new URL(req.url).searchParams.get("userId");
  if (!userId) return jsonError("userId is required", 400);

  const sessions = await prisma.session.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 30,
    select: { id: true, userAgent: true, createdAt: true, expiresAt: true, revokedAt: true, impersonatedBy: true },
  });
  const now = Date.now();
  return NextResponse.json({
    sessions: sessions.map((s) => ({
      ...s,
      active: !s.revokedAt && s.expiresAt.getTime() > now,
      supportView: !!s.impersonatedBy,
    })),
  });
}

const revokeSchema = z.object({ userId: z.string().min(1) });

/** Sign the artist out on every device. */
export async function POST(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, revokeSchema);
  if (!body.ok) return body.res;

  const user = await prisma.user.findUnique({ where: { id: body.data.userId }, select: { id: true, role: true, fullName: true, email: true } });
  if (!user || user.role !== "ARTIST") return jsonError("Artist not found", 404);

  await revokeAllSessions(user.id);
  await logAdminAction(auth.session, {
    action: "artist.sign_out_all",
    targetType: "artist",
    targetId: user.id,
    summary: `Signed ${user.fullName} (${user.email}) out of every device`,
  });
  return NextResponse.json({ ok: true });
}
