import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { signSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";

const loginSchema = z.object({
  identifier: z.string().min(3), // email or phone
  password: z.string().min(1),
  // If set, the response includes the raw token so the client can store it
  // in localStorage for multi-account tab isolation (?account=<slot>)
  slot: z.string().max(10).optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid credentials" }, { status: 400 });
    }

    const { identifier, password, slot } = parsed.data;

    const user = await prisma.user.findFirst({
      where: { OR: [{ email: identifier }, { phone: identifier }] },
      include: { artistProfile: true },
    });

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return NextResponse.json({ error: "Invalid email/phone or password" }, { status: 401 });
    }

    if (user.status === "SUSPENDED") {
      return NextResponse.json(
        { error: "Your account has been suspended. Please contact support." },
        { status: 403 }
      );
    }

    const token = await signSessionToken({
      userId: user.id,
      artistId: user.artistProfile?.id || "",
      username: user.artistProfile?.username || "",
      role: user.role,
    });

    const responseBody: Record<string, unknown> = {
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        username: user.artistProfile?.username,
      },
    };

    // When a slot is requested, include the raw token in the response body
    // so the browser can store it in localStorage for tab isolation.
    // The cookie is still set for the default (no-slot) flow.
    if (slot) {
      responseBody.token = token;
      responseBody.slot = slot;
    }

    const res = NextResponse.json(responseBody);

    // Always set the cookie — it only "wins" when no Authorization header is sent
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return res;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Login failed" }, { status: 500 });
  }
}
