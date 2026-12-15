import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError, parseBody, requireAdmin } from "@/lib/api";
import { logAdminAction } from "@/lib/audit";

/** Every app error on the platform (server and browsers), newest first, with who hit it. */
export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;

  const source = new URL(req.url).searchParams.get("source");
  const errors = await prisma.errorLog.findMany({
    where: source === "server" || source === "client" ? { source } : undefined,
    orderBy: { lastSeenAt: "desc" },
    take: 300,
  });

  // Show a name instead of a bare user id where we can.
  const userIds = [...new Set(errors.map((e) => e.userId).filter((id): id is string => !!id))];
  const users = userIds.length
    ? await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, fullName: true, artistProfile: { select: { username: true } } },
      })
    : [];
  const names = new Map(users.map((u) => [u.id, u.artistProfile ? `${u.fullName} (@${u.artistProfile.username})` : u.fullName]));

  return NextResponse.json({ errors: errors.map((e) => ({ ...e, userName: e.userId ? names.get(e.userId) ?? null : null })) });
}

const deleteSchema = z.object({ id: z.string().min(1).optional(), all: z.literal(true).optional() });

/** Mark one error (or all) as dealt with. */
export async function DELETE(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, deleteSchema);
  if (!body.ok) return body.res;

  if (body.data.all) {
    const { count } = await prisma.errorLog.deleteMany({});
    await logAdminAction(auth.session, { action: "error.clear_all", targetType: "error", summary: `Cleared all ${count} app errors` });
  } else if (body.data.id) {
    const e = await prisma.errorLog.findUnique({ where: { id: body.data.id }, select: { message: true } });
    await prisma.errorLog.deleteMany({ where: { id: body.data.id } });
    if (e) {
      await logAdminAction(auth.session, {
        action: "error.resolve",
        targetType: "error",
        targetId: body.data.id,
        summary: `Marked error as fixed: ${e.message.slice(0, 150)}`,
      });
    }
  } else {
    return jsonError("Nothing to delete", 400);
  }
  return NextResponse.json({ ok: true });
}
