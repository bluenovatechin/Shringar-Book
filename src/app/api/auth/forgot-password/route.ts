import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { signResetToken } from "@/lib/auth";
import { escapeHtml, sendBrevoEmail } from "@/lib/brevo";
import { clientIp, jsonError, parseBody } from "@/lib/api";
import { rateLimit } from "@/lib/rateLimit";
import { currentUsername } from "@/lib/username";
import { SITE } from "@/lib/site";

const schema = z
  .object({
    identifier: z.string().trim().min(3).max(200).optional(),
    email: z.string().trim().min(3).max(200).optional(),
  })
  .refine((d) => Boolean(d.identifier || d.email), "Enter your email, mobile number, or username");

const GENERIC = {
  ok: true,
  message: "If a matching account exists, we have sent your username reminder and password reset link to the registered email.",
};

export async function POST(req: Request) {
  const body = await parseBody(req, schema);
  if (!body.ok) return body.res;
  const raw = (body.data.identifier ?? body.data.email ?? "").trim();

  const [ipOk, idOk] = await Promise.all([
    rateLimit(`forgot:ip:${clientIp(req)}`, 15, 60 * 60),
    rateLimit(`forgot:id:${raw.toLowerCase()}`, 4, 60 * 60),
  ]);
  if (!ipOk) return jsonError("Too many requests. Please try again later.", 429);
  if (!idOk) return NextResponse.json(GENERIC);

  // Match by email, 10-digit mobile number, or @username (including past username aliases).
  const digits = raw.replace(/\D/g, "");
  const phoneVariants = [...new Set([raw, digits, digits.slice(-10)].filter((p) => p.length >= 10))];
  const handleInput = raw.replace(/^@/, "").toLowerCase();
  const resolvedHandle = /^[a-z0-9_-]{3,24}$/.test(handleInput) ? await currentUsername(handleInput) : null;

  const user = await prisma.user.findFirst({
    where: {
      OR: [
        { email: { equals: raw, mode: "insensitive" } },
        ...(phoneVariants.length ? [{ phone: { in: phoneVariants } }] : []),
        ...(resolvedHandle ? [{ artistProfile: { username: resolvedHandle } }] : []),
      ],
    },
    include: { artistProfile: { select: { username: true } } },
  });
  if (!user) return NextResponse.json(GENERIC);

  const resetToken = await signResetToken(user.id, user.passwordHash);
  const resetUrl = `${SITE.url}/reset-password?token=${encodeURIComponent(resetToken)}`;
  const usernameLine = user.artistProfile?.username
    ? `<p>Your Shringar Book username is: <strong>@${escapeHtml(user.artistProfile.username)}</strong></p>`
    : "";

  await sendBrevoEmail({
    toEmail: user.email,
    toName: user.fullName,
    subject: "Reset your Shringar Book password & username reminder",
    htmlContent: `<p>Hi ${escapeHtml(user.fullName)},</p>${usernameLine}<p>Click the link below to reset your password (valid for 15 minutes, works once):</p><p><a href="${escapeHtml(resetUrl)}">Reset my password</a></p>`,
  });

  return NextResponse.json(GENERIC);
}
