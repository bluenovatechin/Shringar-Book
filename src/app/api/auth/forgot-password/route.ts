import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { signResetToken } from "@/lib/auth";
import { escapeHtml, sendBrevoEmail } from "@/lib/brevo";
import { clientIp, jsonError, parseBody } from "@/lib/api";
import { rateLimit } from "@/lib/rateLimit";

const schema = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email") });
const GENERIC = { ok: true, message: "If an account exists with that email, a reset link has been sent." };

export async function POST(req: Request) {
  const body = await parseBody(req, schema);
  if (!body.ok) return body.res;
  const { email } = body.data;

  const [ipOk, emailOk] = await Promise.all([
    rateLimit(`forgot:ip:${clientIp(req)}`, 10, 60 * 60),
    rateLimit(`forgot:email:${email}`, 3, 60 * 60),
  ]);
  if (!ipOk) return jsonError("Too many requests. Please try again later.", 429);
  // Per-email limit: answer the same way so it can't be used to probe accounts.
  if (!emailOk) return NextResponse.json(GENERIC);

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return NextResponse.json(GENERIC);

  const resetToken = await signResetToken(user.id, user.passwordHash);
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(resetToken)}`;

  await sendBrevoEmail({
    toEmail: user.email,
    toName: user.fullName,
    subject: "Reset your Shringar Book password",
    htmlContent: `<p>Hi ${escapeHtml(user.fullName)},</p><p>Click the link below to reset your password (valid for 15 minutes, works once):</p><p><a href="${escapeHtml(resetUrl)}">Reset my password</a></p>`,
  });

  return NextResponse.json(GENERIC);
}
