import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSession, LEGACY_SESSION_COOKIE } from "@/lib/auth";
import { clientIp, configErrorResponse, jsonError, parseBody } from "@/lib/api";
import { rateLimit } from "@/lib/rateLimit";
import { logServerError } from "@/lib/errorLog";

const loginSchema = z.object({
  identifier: z.string().trim().min(3).max(200), // email or phone
  password: z.string().min(1).max(200),
});

export async function POST(req: Request) {
  try {
    const body = await parseBody(req, loginSchema);
    if (!body.ok) return jsonError("Invalid credentials", 400);
    const { identifier, password } = body.data;

    // Brute-force protection: per IP and per account.
    const ip = clientIp(req);
    const [ipOk, idOk] = await Promise.all([
      rateLimit(`login:ip:${ip}`, 30, 15 * 60),
      rateLimit(`login:id:${identifier.toLowerCase()}`, 10, 15 * 60),
    ]);
    if (!ipOk || !idOk) {
      return jsonError("Too many login attempts. Please wait 15 minutes and try again.", 429);
    }

    // Accept "Name@Gmail.com", "+91 98765 43210", "098765-43210", etc.
    const digits = identifier.replace(/\D/g, "");
    const phoneVariants = [...new Set([identifier, digits, digits.slice(-10)].filter((p) => p.length >= 10))];
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: identifier, mode: "insensitive" } },
          ...(phoneVariants.length ? [{ phone: { in: phoneVariants } }] : []),
        ],
      },
      include: { artistProfile: { select: { username: true } } },
    });

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return jsonError("Invalid email/phone or password", 401);
    }
    if (user.status === "SUSPENDED") {
      return jsonError(
        user.suspendedReason
          ? `Your account has been suspended: ${user.suspendedReason}. Please contact support.`
          : "Your account has been suspended. Please contact support.",
        403,
      );
    }

    const token = await createSession(user.id, req.headers.get("user-agent"));

    // The token goes only to this tab (it stores it in its own slot).
    // No cookie is set: a cookie is shared by all tabs and would mix accounts.
    const res = NextResponse.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        username: user.artistProfile?.username ?? null,
      },
    });
    res.cookies.delete(LEGACY_SESSION_COOKIE);
    return res;
  } catch (err) {
    await logServerError(err, req, "Login error");
    const config = configErrorResponse(err);
    if (config) return config;
    return jsonError("Login failed", 500);
  }
}
