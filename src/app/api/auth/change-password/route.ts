import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { revokeAllSessions } from "@/lib/auth";
import { jsonError, parseBody, requireUser } from "@/lib/api";

const schema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6, "New password must be at least 6 characters").max(200),
});

export async function POST(req: Request) {
  const auth = await requireUser(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, schema);
  if (!body.ok) return body.res;

  const user = await prisma.user.findUnique({ where: { id: auth.session.userId } });
  if (!user || !(await bcrypt.compare(body.data.currentPassword, user.passwordHash))) {
    return jsonError("Current password is incorrect", 400);
  }

  const passwordHash = await bcrypt.hash(body.data.newPassword, 10);
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
  // Log out all other tabs/devices; keep this tab logged in.
  await revokeAllSessions(user.id, auth.session.sessionId);

  return NextResponse.json({ ok: true, message: "Password updated. Other devices have been logged out." });
}
