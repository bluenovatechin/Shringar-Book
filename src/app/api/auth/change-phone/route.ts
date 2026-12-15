import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { isUniqueViolation, jsonError, parseBody, requireUser } from "@/lib/api";
import { accountPhoneSchema } from "@/lib/phone";
import { rateLimit } from "@/lib/rateLimit";

const schema = z.object({
  newPhone: accountPhoneSchema,
  currentPassword: z.string().min(1, "Enter your current password"),
});

/**
 * Change the phone number on the account. It is also a login ID, so the
 * current password is required, the same as for changing the password.
 */
export async function POST(req: Request) {
  const auth = await requireUser(req);
  if (!auth.ok) return auth.res;
  if (!(await rateLimit(`change-phone:${auth.session.userId}`, 10, 15 * 60))) {
    return jsonError("Too many attempts. Please wait 15 minutes and try again.", 429);
  }
  const body = await parseBody(req, schema);
  if (!body.ok) return body.res;
  const { newPhone, currentPassword } = body.data;

  const user = await prisma.user.findUnique({ where: { id: auth.session.userId }, select: { id: true, phone: true, passwordHash: true } });
  if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
    return jsonError("Current password is incorrect", 400);
  }
  if (user.phone === newPhone) return jsonError("That is already your phone number", 400);

  const taken = await prisma.user.findFirst({ where: { phone: newPhone, id: { not: user.id } }, select: { id: true } });
  if (taken) return jsonError("That phone number is already used by another account", 409);

  try {
    await prisma.user.update({ where: { id: user.id }, data: { phone: newPhone } });
  } catch (err) {
    if (isUniqueViolation(err)) return jsonError("That phone number is already used by another account", 409);
    throw err;
  }
  return NextResponse.json({ ok: true, phone: newPhone });
}
