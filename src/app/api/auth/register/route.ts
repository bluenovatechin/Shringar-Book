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
import { accountPhoneSchema } from "@/lib/phone";
import { usernameAvailability, usernameSchema } from "@/lib/username";
import { getSiteSettings } from "@/lib/siteSettings";
import { addDays, TRIAL_DAYS } from "@/lib/subscription";
import { isBotSubmission } from "@/lib/honeypot";

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(200),
  // Store the plain 10-digit mobile number so login works however it is typed.
  phone: accountPhoneSchema,
  username: usernameSchema,
  password: z.string().min(6).max(200),
  city: z.string().trim().max(100).optional(),
});

export async function POST(req: Request) {
  try {
    if (!(await rateLimit(`register:ip:${clientIp(req)}`, 10, 60 * 60))) {
      return jsonError("Too many sign-ups from this network. Please try again later.", 429);
    }

    const settings = await getSiteSettings();
    if (!settings.signupsOpen) return jsonError("New sign-ups are closed right now. Please try again later.", 403);

    // A bot filled the hidden field: no account is made.
    if (isBotSubmission(await req.clone().json().catch(() => null))) {
      return NextResponse.json({ ok: true }, { status: 200 });
    }

    const body = await parseBody(req, registerSchema);
    if (!body.ok) return body.res;
    const { fullName, email, phone, username, password, city } = body.data;

    const existingUser = await prisma.user.findFirst({ where: { OR: [{ email }, { phone }] } });
    if (existingUser) return jsonError("Email or mobile number is already registered", 409);

    // Also refuses another artist's old username, which still redirects to them.
    const free = await usernameAvailability(username, null);
    if (!free.available) return jsonError(free.reason === "That username is taken" ? "Username is already taken" : free.reason, 409);

    const passwordHash = await bcrypt.hash(password, 10);
    const now = new Date();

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
              // While approval is on, new artists stay hidden until an admin approves them.
              approval: settings.requireApproval ? "PENDING" : "APPROVED",
              subscriptionPlan: "TRIAL_30",
              subscriptionStatus: "TRIAL",
              subscriptionStartAt: now,
              subscriptionEndsAt: addDays(now, TRIAL_DAYS),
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
