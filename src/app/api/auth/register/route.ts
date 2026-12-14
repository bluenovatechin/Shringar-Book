import { after, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth";
import { escapeHtml, sendBrevoEmail } from "@/lib/brevo";
import { clientIp, configErrorResponse, isUniqueViolation, jsonError, parseBody } from "@/lib/api";
import { rateLimit } from "@/lib/rateLimit";
import { logServerError } from "@/lib/errorLog";

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(200),
  // Store the plain 10-digit mobile number so login works however it is typed.
  phone: z
    .string()
    .transform((v) => v.replace(/\D/g, "").replace(/^(?:91|0)(?=\d{10}$)/, ""))
    .pipe(z.string().regex(/^\d{10,13}$/, "Enter a valid mobile number")),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(24)
    .regex(/^[a-z0-9_-]+$/, "Username must be lowercase letters, numbers, - or _"),
  password: z.string().min(6).max(200),
  city: z.string().trim().max(100).optional(),
});

export async function POST(req: Request) {
  try {
    if (!(await rateLimit(`register:ip:${clientIp(req)}`, 10, 60 * 60))) {
      return jsonError("Too many sign-ups from this network. Please try again later.", 429);
    }

    const body = await parseBody(req, registerSchema);
    if (!body.ok) return body.res;
    const { fullName, email, phone, username, password, city } = body.data;

    const existingUser = await prisma.user.findFirst({ where: { OR: [{ email }, { phone }] } });
    if (existingUser) return jsonError("Email or mobile number is already registered", 409);

    const existingUsername = await prisma.artistProfile.findUnique({ where: { username } });
    if (existingUsername) return jsonError("Username is already taken", 409);

    const passwordHash = await bcrypt.hash(password, 10);

    let user;
    try {
      user = await prisma.user.create({
        data: {
          fullName,
          email,
          phone,
          passwordHash,
          artistProfile: {
            create: {
              username,
              displayName: fullName,
              city: city || null,
              bookingLinks: {
                create: { token: crypto.randomBytes(8).toString("hex"), label: "Default Booking Link" },
              },
            },
          },
        },
        include: { artistProfile: true },
      });
    } catch (err) {
      // Two sign-ups racing for the same email/phone/username.
      if (isUniqueViolation(err)) return jsonError("Email, mobile number or username is already taken", 409);
      throw err;
    }

    const token = await createSession(user.id, req.headers.get("user-agent"));

    // Sent after the response, so the visitor never waits for the email service.
    after(() => sendBrevoEmail({
      toEmail: user.email,
      toName: user.fullName,
      subject: "Welcome to Shringar Book!",
      htmlContent: `<p>Hi ${escapeHtml(user.fullName)},</p><p>Your artist account (<strong>@${escapeHtml(username)}</strong>) is ready! Complete your profile and share your booking link with clients.</p>`,
    }));

    return NextResponse.json(
      {
        token,
        user: { id: user.id, email: user.email, fullName: user.fullName, username: user.artistProfile!.username },
      },
      { status: 201 }
    );
  } catch (err) {
    await logServerError(err, req, "Register error");
    const config = configErrorResponse(err);
    if (config) return config;
    return jsonError("Registration failed", 500);
  }
}
