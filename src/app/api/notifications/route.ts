import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError, parseBody, requireUser } from "@/lib/api";

export async function GET(req: Request) {
  const auth = await requireUser(req);
  if (!auth.ok) return auth.res;

  const notifications = await prisma.notification.findMany({
    where: { userId: auth.session.userId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return NextResponse.json({ notifications });
}

const schema = z.object({
  notificationId: z.string().optional(),
  markAllRead: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  const auth = await requireUser(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, schema);
  if (!body.ok) return body.res;
  const { notificationId, markAllRead } = body.data;
  const userId = auth.session.userId;

  if (markAllRead) {
    await prisma.notification.updateMany({ where: { userId, isRead: false }, data: { isRead: true } });
    return NextResponse.json({ ok: true });
  }
  if (notificationId) {
    await prisma.notification.updateMany({ where: { id: notificationId, userId }, data: { isRead: true } });
    return NextResponse.json({ ok: true });
  }
  return jsonError("Invalid request", 400);
}
