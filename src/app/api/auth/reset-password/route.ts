import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { revokeAllSessions, verifyResetToken } from "@/lib/auth";
import { clientIp, jsonError, parseBody } from "@/lib/api";
import { rateLimit } from "@/lib/rateLimit";

const schema = z.object({
  token: z.string().min(10),
  newPassword: z.string().min(6, "Password must be at least 6 characters").max(200),
});

export async function POST(req: Request) {
  if (!(await rateLimit(`reset:ip:${clientIp(req)}`, 20, 60 * 60))) {
    return jsonError("Too many attempts. Please try again later.", 429);
  }
  const body = await parseBody(req, schema);
  if (!body.ok) return body.res;

  // Token is bound to the current password hash, so it stops working after one use.
  const userId = await verifyResetToken(body.data.token);
  if (!userId) return jsonError("Reset link expired or already used", 400);

  const passwordHash = await bcrypt.hash(body.data.newPassword, 10);
  await prisma.user.update({ where: { id: userId }, data: { passwordHash } });
  // Whoever had the old password is logged out of every tab/device.
  await revokeAllSessions(userId);

  return NextResponse.json({ ok: true, message: "Password has been reset. You can now log in." });
}
