import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { signSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { sendBrevoEmail } from "@/lib/brevo";

const registerSchema = z.object({
  fullName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(10).max(15),
  username: z
    .string()
    .min(3)
    .max(24)
    .regex(/^[a-z0-9_-]+$/, "Username must be lowercase letters, numbers, - or _"),
  password: z.string().min(6),
  city: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const { fullName, email, phone, username, password, city } = parsed.data;
    const normalizedUsername = username.toLowerCase();

    const existingUser = await prisma.user.findFirst({
      where: { OR: [{ email }, { phone }] },
    });
    if (existingUser) {
      return NextResponse.json(
        { error: "Email or mobile number is already registered" },
        { status: 409 }
      );
    }

    const existingUsername = await prisma.artistProfile.findUnique({
      where: { username: normalizedUsername },
    });
    if (existingUsername) {
      return NextResponse.json({ error: "Username is already taken" }, { status: 409 });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const defaultToken = crypto.randomBytes(6).toString("hex");

    const user = await prisma.user.create({
      data: {
        fullName,
        email,
        phone,
        passwordHash,
        artistProfile: {
          create: {
            username: normalizedUsername,
            displayName: fullName,
            city: city || null,
            bookingLinks: {
              create: {
                token: defaultToken,
                label: "Default Booking Link",
              },
            },
          },
        },
      },
      include: { artistProfile: true },
    });

    const token = await signSessionToken({
      userId: user.id,
      artistId: user.artistProfile!.id,
      username: user.artistProfile!.username,
      role: user.role,
    });

    await sendBrevoEmail({
      toEmail: user.email,
      toName: user.fullName,
      subject: "Welcome to Book My Artist!",
      htmlContent: `<p>Hi ${user.fullName},</p><p>Your artist account (<strong>@${normalizedUsername}</strong>) is ready! Complete your profile and share your booking link with clients.</p>`,
    });

    const res = NextResponse.json(
      {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          username: user.artistProfile!.username,
        },
        token, // returned so the client can store it in tab-local storage
      },
      { status: 201 }
    );

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return res;
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json({ error: "Registration failed" }, { status: 500 });
  }
}
