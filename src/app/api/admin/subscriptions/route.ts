import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError, parseBody, requireAdmin } from "@/lib/api";
import { logAdminAction } from "@/lib/audit";
import { escapeHtml, sendBrevoEmail } from "@/lib/brevo";
import { notifyArtist } from "@/lib/notify";
import { getSiteSettings } from "@/lib/siteSettings";
import { addDays, buildSubscriptionSummary, planPrice, SUBSCRIPTION_PLANS, type SubPlan } from "@/lib/subscription";

/** Admin Subscription management: view all artist countdowns, approve/reject payments, grant plans, or close access. */
export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;

  const { searchParams } = new URL(req.url);
  const statusFilter = searchParams.get("status") || "";

  const [artists, payments, settings] = await Promise.all([
    prisma.artistProfile.findMany({
      where: { user: { role: "ARTIST" } },
      select: {
        id: true,
        userId: true,
        username: true,
        displayName: true,
        subscriptionPlan: true,
        subscriptionStatus: true,
        subscriptionStartAt: true,
        subscriptionEndsAt: true,
        subscriptionClosedReason: true,
        user: { select: { email: true, phone: true, fullName: true, status: true } },
      },
      orderBy: { subscriptionEndsAt: "asc" },
      take: 1000,
    }),
    prisma.subscriptionPayment.findMany({
      where: statusFilter && ["PENDING", "APPROVED", "REJECTED"].includes(statusFilter)
        ? { status: statusFilter as "PENDING" | "APPROVED" | "REJECTED" }
        : {},
      include: {
        artist: {
          select: {
            id: true,
            userId: true,
            username: true,
            displayName: true,
            user: { select: { email: true, phone: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
    getSiteSettings(),
  ]);

  const now = new Date();
  const artistRows = artists.map((a) => ({
    artistId: a.id,
    userId: a.userId,
    username: a.username,
    displayName: a.displayName,
    fullName: a.user.fullName,
    email: a.user.email,
    phone: a.user.phone,
    accountStatus: a.user.status,
    subscription: buildSubscriptionSummary(a, now),
  }));

  const counts = {
    pendingPayments: payments.filter((p) => p.status === "PENDING").length,
    trial: artistRows.filter((r) => r.subscription.status === "TRIAL").length,
    active: artistRows.filter((r) => r.subscription.status === "ACTIVE").length,
    expiringSoon: artistRows.filter((r) => r.subscription.isExpiringSoon).length,
    expiredOrClosed: artistRows.filter((r) => r.subscription.isBlocked).length,
  };

  return NextResponse.json({
    artists: artistRows,
    payments,
    counts,
    pricing: {
      monthlyPrice: settings.monthlyPrice,
      quarterlyPrice: settings.quarterlyPrice,
      yearlyPrice: settings.yearlyPrice,
    },
  });
}

const approveSchema = z.object({
  action: z.literal("APPROVE_PAYMENT"),
  paymentId: z.string().min(1),
  reviewNote: z.string().trim().max(300).optional().nullable(),
});

const rejectSchema = z.object({
  action: z.literal("REJECT_PAYMENT"),
  paymentId: z.string().min(1),
  reviewNote: z.string().trim().max(300).optional().nullable(),
});

const grantSchema = z.object({
  action: z.literal("GRANT_PLAN"),
  artistId: z.string().min(1),
  plan: z.enum(["TRIAL_30", "MONTHLY", "QUARTERLY_3M", "YEARLY"]),
  customDays: z.coerce.number().int().min(1).max(1095).optional(),
  amount: z.coerce.number().int().min(0).max(1_000_000).optional(),
  method: z.enum(["UPI", "CASH", "BANK_TRANSFER", "OTHER"]).default("UPI"),
  reference: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(300).optional().nullable(),
});

const closeSchema = z.object({
  action: z.literal("CLOSE_ACCESS"),
  artistId: z.string().min(1),
  reason: z.string().trim().max(300).optional().nullable(),
});

const reopenSchema = z.object({
  action: z.literal("REOPEN_ACCESS"),
  artistId: z.string().min(1),
  addDaysIfExpired: z.coerce.number().int().min(0).max(365).default(30),
});

export async function POST(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;

  const body = await parseBody(req, z.union([approveSchema, rejectSchema, grantSchema, closeSchema, reopenSchema]));
  if (!body.ok) return body.res;
  const d = body.data;
  const now = new Date();

  if (d.action === "APPROVE_PAYMENT") {
    const pay = await prisma.subscriptionPayment.findUnique({
      where: { id: d.paymentId },
      include: { artist: { include: { user: { select: { email: true, fullName: true } } } } },
    });
    if (!pay) return jsonError("Payment record not found", 404);
    if (pay.status !== "PENDING") return jsonError("This payment has already been reviewed", 400);

    const a = pay.artist;
    const periodStart = now;

    // Claim the payment first: if two admins (or a double tap) approve at once,
    // only one claim succeeds, so the days are never added twice.
    const periodEnd = await prisma.$transaction(async (tx) => {
      const claimed = await tx.subscriptionPayment.updateMany({
        where: { id: pay.id, status: "PENDING" },
        data: { status: "APPROVED", reviewedBy: auth.session.userId, reviewedAt: now, reviewNote: d.reviewNote || null },
      });
      if (claimed.count === 0) return null;

      // Read the plan inside the transaction so the end date builds on the latest value.
      const cur = await tx.artistProfile.findUniqueOrThrow({
        where: { id: a.id },
        select: { subscriptionStatus: true, subscriptionEndsAt: true },
      });
      const base =
        cur.subscriptionEndsAt && cur.subscriptionEndsAt > now && cur.subscriptionStatus !== "CLOSED" && cur.subscriptionStatus !== "EXPIRED"
          ? cur.subscriptionEndsAt
          : now;
      const end = addDays(base, pay.durationDays);

      await tx.subscriptionPayment.update({ where: { id: pay.id }, data: { periodStart, periodEnd: end } });
      await tx.artistProfile.update({
        where: { id: a.id },
        data: {
          subscriptionPlan: pay.plan,
          subscriptionStatus: "ACTIVE",
          subscriptionStartAt: periodStart,
          subscriptionEndsAt: end,
          subscriptionClosedReason: null,
          renewalReminderSentAt: null,
        },
      });
      return end;
    });
    if (!periodEnd) return jsonError("This payment has already been reviewed", 409);

    const expiryLabel = periodEnd.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
    await notifyArtist(
      a.id,
      "Subscription activated!",
      `Your ${SUBSCRIPTION_PLANS[pay.plan as SubPlan].label} (₹${pay.amount}) has been approved. Active until ${expiryLabel}.`,
    );
    void sendBrevoEmail({
      toEmail: a.user.email,
      toName: a.user.fullName,
      subject: "Your ShringarBook subscription is now active!",
      htmlContent: `<p>Hi ${escapeHtml(a.displayName)},</p><p>Your payment of <strong>₹${pay.amount}</strong> for <strong>${escapeHtml(SUBSCRIPTION_PLANS[pay.plan as SubPlan].label)}</strong> has been approved.</p><p>Your account is active until <strong>${escapeHtml(expiryLabel)}</strong>.</p>`,
    });

    await logAdminAction(auth.session, {
      action: "subscription.approve_payment",
      targetType: "artist",
      targetId: a.userId,
      summary: `Approved ₹${pay.amount} (${pay.plan}) for @${a.username}, active until ${expiryLabel}`,
    });

    return NextResponse.json({ ok: true, periodEnd: periodEnd.toISOString() });
  }

  if (d.action === "REJECT_PAYMENT") {
    const pay = await prisma.subscriptionPayment.findUnique({
      where: { id: d.paymentId },
      include: { artist: { select: { id: true, userId: true, username: true } } },
    });
    if (!pay) return jsonError("Payment record not found", 404);
    if (pay.status !== "PENDING") return jsonError("This payment has already been reviewed", 400);

    const claimed = await prisma.subscriptionPayment.updateMany({
      where: { id: pay.id, status: "PENDING" },
      data: {
        status: "REJECTED",
        reviewedBy: auth.session.userId,
        reviewedAt: now,
        reviewNote: d.reviewNote || null,
      },
    });
    if (claimed.count === 0) return jsonError("This payment has already been reviewed", 409);

    await notifyArtist(
      pay.artist.id,
      "Subscription payment not approved",
      d.reviewNote
        ? `Your payment request (₹${pay.amount}) was rejected: ${d.reviewNote}`
        : `Your payment request (₹${pay.amount}) could not be verified. Please check your UTR/reference and try again.`,
    );

    await logAdminAction(auth.session, {
      action: "subscription.reject_payment",
      targetType: "artist",
      targetId: pay.artist.userId,
      summary: `Rejected ₹${pay.amount} payment for @${pay.artist.username}`,
    });

    return NextResponse.json({ ok: true });
  }

  if (d.action === "GRANT_PLAN") {
    const artist = await prisma.artistProfile.findUnique({
      where: { id: d.artistId },
      select: { id: true, userId: true, username: true, displayName: true, subscriptionStatus: true, subscriptionEndsAt: true },
    });
    if (!artist) return jsonError("Artist not found", 404);

    const settings = await getSiteSettings();
    const durationDays = d.customDays ?? SUBSCRIPTION_PLANS[d.plan].durationDays;
    const isTrial = d.plan === "TRIAL_30";
    const amount = d.amount ?? (isTrial ? 0 : planPrice(d.plan, settings));

    const base =
      artist.subscriptionEndsAt && artist.subscriptionEndsAt > now && artist.subscriptionStatus !== "CLOSED" && artist.subscriptionStatus !== "EXPIRED"
        ? artist.subscriptionEndsAt
        : now;
    const periodEnd = addDays(base, durationDays);

    await prisma.$transaction(async (tx) => {
      await tx.artistProfile.update({
        where: { id: artist.id },
        data: {
          subscriptionPlan: d.plan,
          subscriptionStatus: isTrial ? "TRIAL" : "ACTIVE",
          subscriptionStartAt: now,
          subscriptionEndsAt: periodEnd,
          subscriptionClosedReason: null,
          renewalReminderSentAt: null,
        },
      });
      if (!isTrial || amount > 0) {
        await tx.subscriptionPayment.create({
          data: {
            artistId: artist.id,
            plan: d.plan,
            durationDays,
            amount,
            method: d.method,
            reference: d.reference || "Admin approved",
            notes: d.notes || null,
            status: "APPROVED",
            reviewedBy: auth.session.userId,
            reviewedAt: now,
            periodStart: now,
            periodEnd,
          },
        });
      }
    });

    const expiryLabel = periodEnd.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
    await notifyArtist(
      artist.id,
      isTrial ? "Free access updated" : "Subscription activated",
      `${SUBSCRIPTION_PLANS[d.plan].label} (${durationDays} days) is active until ${expiryLabel}.`,
    );
    await logAdminAction(auth.session, {
      action: "subscription.grant_plan",
      targetType: "artist",
      targetId: artist.userId,
      summary: `Activated ${d.plan} (${durationDays}d, ₹${amount}) for @${artist.username} until ${expiryLabel}`,
    });

    return NextResponse.json({ ok: true, periodEnd: periodEnd.toISOString() });
  }

  if (d.action === "CLOSE_ACCESS") {
    const artist = await prisma.artistProfile.findUnique({
      where: { id: d.artistId },
      select: { id: true, userId: true, username: true },
    });
    if (!artist) return jsonError("Artist not found", 404);

    await prisma.artistProfile.update({
      where: { id: artist.id },
      data: {
        subscriptionStatus: "CLOSED",
        subscriptionClosedReason: d.reason || "Closed by administrator. Please renew your plan to continue.",
      },
    });
    await logAdminAction(auth.session, {
      action: "subscription.close_access",
      targetType: "artist",
      targetId: artist.userId,
      summary: `Closed subscription access for @${artist.username}${d.reason ? `: ${d.reason}` : ""}`,
    });
    return NextResponse.json({ ok: true });
  }

  // REOPEN_ACCESS
  const artist = await prisma.artistProfile.findUnique({
    where: { id: d.artistId },
    select: { id: true, userId: true, username: true, subscriptionPlan: true, subscriptionEndsAt: true },
  });
  if (!artist) return jsonError("Artist not found", 404);

  const needsDays = !artist.subscriptionEndsAt || artist.subscriptionEndsAt <= now;
  const endsAt = needsDays ? addDays(now, d.addDaysIfExpired) : artist.subscriptionEndsAt!;
  const newStatus = artist.subscriptionPlan === "TRIAL_30" ? "TRIAL" : "ACTIVE";

  await prisma.artistProfile.update({
    where: { id: artist.id },
    data: {
      subscriptionStatus: newStatus,
      subscriptionEndsAt: endsAt,
      subscriptionClosedReason: null,
      renewalReminderSentAt: null,
    },
  });
  await notifyArtist(
    artist.id,
    "Account access restored",
    `Your ShringarBook access has been reopened until ${endsAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}.`,
  );
  await logAdminAction(auth.session, {
    action: "subscription.reopen_access",
    targetType: "artist",
    targetId: artist.userId,
    summary: `Reopened subscription access for @${artist.username}`,
  });

  return NextResponse.json({ ok: true });
}
