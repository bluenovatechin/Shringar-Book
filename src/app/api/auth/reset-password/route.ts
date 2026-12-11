import { NextResponse } from "next/server";
import { jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";

const secret = new TextEncoder().encode(
  process.env.JWT_SECRET || "dev-secret-change-in-production-min-32-chars"
);

export async function POST(req: Request) {
  const { token, newPassword } = await req.json();
  if (!token || !newPassword || newPassword.length < 6) {
    return NextResponse.json(
      { error: "Valid token and a password of at least 6 characters are required" },
      { status: 400 }
    );
  }

  try {
    const { payload } = await jwtVerify(token, secret);
    if (payload.purpose !== "password-reset" || !payload.userId) {
      return NextResponse.json({ error: "Invalid reset token" }, { status: 400 });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: String(payload.userId) },
      data: { passwordHash },
    });

    return NextResponse.json({ ok: true, message: "Password has been reset. You can now log in." });
  } catch {
    return NextResponse.json({ error: "Reset link expired or invalid" }, { status: 400 });
  }
}
