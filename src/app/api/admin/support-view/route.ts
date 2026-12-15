import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth";
import { jsonError, parseBody, requireAdmin } from "@/lib/api";
import { logAdminAction } from "@/lib/audit";

const SUPPORT_VIEW_TTL_MS = 30 * 60 * 1000;

const schema = z.object({ userId: z.string().min(1) });

/**
 * Open an artist's dashboard as a read-only support view (30 minutes).
 * The admin sees exactly what the artist sees; every change is refused
 * by the API guards, and the visit is recorded in the activity log.
 */
export async function POST(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, schema);
  if (!body.ok) return body.res;

  const user = await prisma.user.findUnique({
    where: { id: body.data.userId },
    select: { id: true, role: true, status: true, fullName: true, email: true, artistProfile: { select: { username: true } } },
  });
  if (!user || user.role !== "ARTIST") return jsonError("Artist not found", 404);
  if (!user.artistProfile) return jsonError("This artist hasn't set up a profile yet, so there is no dashboard to view", 400);
  if (user.status !== "ACTIVE") return jsonError("Reactivate this artist first. Suspended accounts can't be opened.", 400);

  const token = await createSession(user.id, `Support view by admin ${auth.session.userId}`, {
    adminId: auth.session.userId,
    ttlMs: SUPPORT_VIEW_TTL_MS,
  });
  await logAdminAction(auth.session, {
    action: "artist.support_view",
    targetType: "artist",
    targetId: user.id,
    summary: `Opened a read-only support view of ${user.fullName} (@${user.artistProfile.username})`,
  });
  return NextResponse.json({ token, expiresInMinutes: SUPPORT_VIEW_TTL_MS / 60000 });
}
