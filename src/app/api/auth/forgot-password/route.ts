import { NextResponse } from "next/server";
import { SignJWT } from "jose";
import { prisma } from "@/lib/prisma";
import { sendBrevoEmail } from "@/lib/brevo";

const secret = new TextEncoder().encode(
  process.env.JWT_SECRET || "dev-secret-change-in-production-min-32-chars"
);

export async function POST(req: Request) {
  const { email } = await req.json();
  if (!email) return NextResponse.json({ error: "Email is required" }, { status: 400 });

  const user = await prisma.user.findUnique({ where: { email: String(email).trim() } });
  // Always return ok to prevent email enumeration
  if (!user) {
    return NextResponse.json({
      ok: true,
      message: "If an account exists with that email, a reset link has been sent.",
    });
  }

  const resetToken = await new SignJWT({ userId: user.id, purpose: "password-reset" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(secret);

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(resetToken)}`;

  await sendBrevoEmail({
    toEmail: user.email,
    toName: user.fullName,
    subject: "Reset your Shringar Book password",
    htmlContent: `<p>Hi ${user.fullName},</p><p>Click the link below to reset your password (valid for 15 minutes):</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
  });

  return NextResponse.json({
    ok: true,
    message: "If an account exists with that email, a reset link has been sent.",
  });
}
