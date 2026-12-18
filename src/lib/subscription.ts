import { prisma } from "./prisma";
import { escapeHtml, sendBrevoEmail } from "./brevo";
import { notifyArtist } from "./notify";
import type { SiteSettings } from "./siteSettings";

export const DAY_MS = 24 * 60 * 60 * 1000;
export const TRIAL_DAYS = 30;
export const RENEWAL_WARNING_DAYS = 5;

export type SubPlan = "TRIAL_30" | "MONTHLY" | "QUARTERLY_3M" | "YEARLY";
export type SubStatus = "TRIAL" | "ACTIVE" | "EXPIRED" | "CLOSED";

export const SUBSCRIPTION_PLANS: Record<
  SubPlan,
  { label: string; shortLabel: string; durationDays: number; badge: string; description: string }
> = {
  TRIAL_30: {
    label: "30-Day Free Trial",
    shortLabel: "30-Day Trial",
    durationDays: 30,
    badge: "Free Trial",
    description: "Full access to all ShringarBook CRM features for 30 days.",
  },
  MONTHLY: {
    label: "Monthly Plan",
    shortLabel: "1 Month",
    durationDays: 30,
    badge: "30 Days",
    description: "All features included — 30 days of uninterrupted access.",
  },
  QUARTERLY_3M: {
    label: "3 Months Plan",
    shortLabel: "3 Months",
    durationDays: 90,
    badge: "90 Days",
    description: "All features included — 3 months (90 days) access.",
  },
  YEARLY: {
    label: "Yearly Plan",
    shortLabel: "1 Year",
    durationDays: 365,
    badge: "365 Days",
    description: "All features included — full year (365 days) access.",
  },
};

export function planPrice(plan: SubPlan, settings: Pick<SiteSettings, "monthlyPrice" | "quarterlyPrice" | "yearlyPrice">): number {
  if (plan === "MONTHLY") return settings.monthlyPrice;
  if (plan === "QUARTERLY_3M") return settings.quarterlyPrice;
  if (plan === "YEARLY") return settings.yearlyPrice;
  return 0;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

export function daysLeftUntil(endsAt: Date | null | undefined, now = new Date()): number {
  if (!endsAt) return 0;
  const diff = endsAt.getTime() - now.getTime();
  if (diff <= 0) return 0;
  return Math.ceil(diff / DAY_MS);
}

export interface SubscriptionSummary {
  plan: SubPlan;
  planLabel: string;
  status: SubStatus;
  startAt: string;
  endsAt: string;
  daysLeft: number;
  isExpiringSoon: boolean;
  isBlocked: boolean;
  closedReason: string | null;
}

export function buildSubscriptionSummary(
  row: {
    subscriptionPlan: SubPlan;
    subscriptionStatus: SubStatus;
    subscriptionStartAt: Date;
    subscriptionEndsAt: Date | null;
    subscriptionClosedReason: string | null;
  },
  now = new Date(),
): SubscriptionSummary {
  const endsAt = row.subscriptionEndsAt ?? addDays(row.subscriptionStartAt, TRIAL_DAYS);
  const daysLeft = row.subscriptionStatus === "CLOSED" ? 0 : daysLeftUntil(endsAt, now);
  const effectiveStatus: SubStatus =
    row.subscriptionStatus === "CLOSED"
      ? "CLOSED"
      : daysLeft <= 0
        ? "EXPIRED"
        : row.subscriptionStatus === "EXPIRED"
          ? "ACTIVE"
          : row.subscriptionStatus;
  const isBlocked = effectiveStatus === "EXPIRED" || effectiveStatus === "CLOSED";
  const isExpiringSoon = !isBlocked && daysLeft > 0 && daysLeft <= RENEWAL_WARNING_DAYS;

  return {
    plan: row.subscriptionPlan,
    planLabel: SUBSCRIPTION_PLANS[row.subscriptionPlan]?.label ?? row.subscriptionPlan,
    status: effectiveStatus,
    startAt: row.subscriptionStartAt.toISOString(),
    endsAt: endsAt.toISOString(),
    daysLeft,
    isExpiringSoon,
    isBlocked,
    closedReason: row.subscriptionClosedReason,
  };
}

/**
 * Keeps an artist's subscription status accurate in the DB:
 * - Backfills a 30-day free trial if `subscriptionEndsAt` is null (existing accounts).
 * - Sends an automatic renewal warning once when <= 5 days remain.
 * - Marks status EXPIRED automatically when `subscriptionEndsAt` has passed.
 */
export async function syncArtistSubscription(artistId: string): Promise<SubscriptionSummary | null> {
  return (await syncSubscription(artistId))?.summary ?? null;
}

type SyncEvent = "expired" | "warned" | null;

async function syncSubscription(artistId: string): Promise<{ summary: SubscriptionSummary; event: SyncEvent } | null> {
  const artist = await prisma.artistProfile.findUnique({
    where: { id: artistId },
    select: {
      id: true,
      displayName: true,
      subscriptionPlan: true,
      subscriptionStatus: true,
      subscriptionStartAt: true,
      subscriptionEndsAt: true,
      subscriptionClosedReason: true,
      renewalReminderSentAt: true,
      user: { select: { email: true, fullName: true } },
    },
  });
  if (!artist) return null;

  const now = new Date();
  let startAt = artist.subscriptionStartAt;
  let endsAt = artist.subscriptionEndsAt;
  let status = artist.subscriptionStatus as SubStatus;
  let plan = artist.subscriptionPlan as SubPlan;
  let event: SyncEvent = null;

  // Existing accounts created before subscription fields get a fresh 30-day free trial.
  if (!endsAt) {
    startAt = now;
    endsAt = addDays(now, TRIAL_DAYS);
    status = "TRIAL";
    plan = "TRIAL_30";
    await prisma.artistProfile.updateMany({
      where: { id: artist.id, subscriptionEndsAt: null },
      data: {
        subscriptionPlan: "TRIAL_30",
        subscriptionStatus: "TRIAL",
        subscriptionStartAt: startAt,
        subscriptionEndsAt: endsAt,
      },
    });
  }

  const planLabel = SUBSCRIPTION_PLANS[plan].label;

  if (status === "TRIAL" || status === "ACTIVE") {
    const left = daysLeftUntil(endsAt, now);
    if (left <= 0) {
      status = "EXPIRED";
      // Conditional update: when two requests (or the daily job) race, only one wins and sends the notice.
      const flipped = await prisma.artistProfile.updateMany({
        where: { id: artist.id, subscriptionStatus: { in: ["TRIAL", "ACTIVE"] }, subscriptionEndsAt: endsAt },
        data: { subscriptionStatus: "EXPIRED" },
      });
      if (flipped.count > 0) {
        event = "expired";
        await notifyArtist(
          artist.id,
          "Your ShringarBook plan has ended",
          `Your ${planLabel} has expired. Renew your plan in Subscription to continue using all features.`,
        );
        await sendBrevoEmail({
          toEmail: artist.user.email,
          toName: artist.user.fullName,
          subject: "Your ShringarBook plan has ended — renew to continue",
          htmlContent: `<p>Hi ${escapeHtml(artist.displayName)},</p><p>Your <strong>${escapeHtml(planLabel)}</strong> on ShringarBook has ended. Your bookings, clients and bills are safe. Log in and open <strong>Subscription</strong> to submit your renewal payment and keep using your CRM.</p>`,
        });
      }
    } else if (left <= RENEWAL_WARNING_DAYS) {
      // One warning per plan period: a reminder sent before this period started doesn't count.
      const claimed = await prisma.artistProfile.updateMany({
        where: {
          id: artist.id,
          subscriptionEndsAt: endsAt,
          OR: [{ renewalReminderSentAt: null }, { renewalReminderSentAt: { lt: startAt } }],
        },
        data: { renewalReminderSentAt: now },
      });
      if (claimed.count > 0) {
        event = "warned";
        const days = `${left} ${left === 1 ? "day" : "days"}`;
        await notifyArtist(
          artist.id,
          `Your plan ends in ${days}`,
          `Reminder: Your ${planLabel} will end in ${days}. Renew early to avoid losing access.`,
        );
        await sendBrevoEmail({
          toEmail: artist.user.email,
          toName: artist.user.fullName,
          subject: `Your ShringarBook plan is going to end in ${days}`,
          htmlContent: `<p>Hi ${escapeHtml(artist.displayName)},</p><p>Your <strong>${escapeHtml(planLabel)}</strong> is going to end in <strong>${days}</strong>. Please renew from your ShringarBook Subscription page so your account stays active.</p>`,
        });
      }
    }
  }

  return {
    event,
    summary: buildSubscriptionSummary(
      {
        subscriptionPlan: plan,
        subscriptionStatus: status,
        subscriptionStartAt: startAt,
        subscriptionEndsAt: endsAt,
        subscriptionClosedReason: artist.subscriptionClosedReason,
      },
      now,
    ),
  };
}

/**
 * Daily job (Vercel Cron → /api/cron/subscriptions): sends the 5-day warning and
 * the "plan ended" notice to every artist whose trial or plan is ending, even if
 * they never open the app.
 */
export async function runDailySubscriptionCheck(now = new Date()) {
  const due = await prisma.artistProfile.findMany({
    where: {
      subscriptionStatus: { in: ["TRIAL", "ACTIVE"] },
      OR: [{ subscriptionEndsAt: null }, { subscriptionEndsAt: { lte: addDays(now, RENEWAL_WARNING_DAYS) } }],
    },
    select: { id: true },
    orderBy: { subscriptionEndsAt: "asc" },
    take: 2000,
  });
  let expired = 0;
  let warned = 0;
  let failed = 0;
  for (const { id } of due) {
    try {
      const r = await syncSubscription(id);
      if (r?.event === "expired") expired++;
      if (r?.event === "warned") warned++;
    } catch (err) {
      failed++;
      console.error("daily subscription check failed for artist", id, err);
    }
  }
  return { checked: due.length, expired, warned, failed };
}
