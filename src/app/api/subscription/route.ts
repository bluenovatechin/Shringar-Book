import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError, parseBody, requireArtist } from "@/lib/api";
import { getSiteSettings } from "@/lib/siteSettings";
import { planPrice, SUBSCRIPTION_PLANS, syncArtistSubscription, type SubPlan } from "@/lib/subscription";
import { logFinancialAudit } from "@/lib/financialAudit";

export async function GET(req: Request) {
  const auth = await requireArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;

  const [subscription, settings, payments] = await Promise.all([
    syncArtistSubscription(artistId),
    getSiteSettings(),
    prisma.subscriptionPayment.findMany({
      where: { artistId },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);
  if (!subscription) return jsonError("Artist profile not found", 404);

  const plans = (["MONTHLY", "QUARTERLY_3M", "YEARLY"] as SubPlan[]).map((key) => ({
    key,
    label: SUBSCRIPTION_PLANS[key].label,
    shortLabel: SUBSCRIPTION_PLANS[key].shortLabel,
    durationDays: SUBSCRIPTION_PLANS[key].durationDays,
    badge: SUBSCRIPTION_PLANS[key].badge,
    description: SUBSCRIPTION_PLANS[key].description,
    amount: planPrice(key, settings),
  }));

  return NextResponse.json({
    subscription,
    plans,
    paymentInfo: {
      upiId: settings.subscriptionUpiId,
      instructions: settings.subscriptionPayNote,
    },
    payments,
  });
}

const submitSchema = z.object({
  plan: z.enum(["MONTHLY", "QUARTERLY_3M", "YEARLY"]),
  method: z.enum(["UPI", "BANK_TRANSFER", "CASH", "OTHER"]).default("UPI"),
  reference: z.string().trim().min(3, "Enter your UPI / Transaction reference ID").max(120),
  notes: z.string().trim().max(500).optional().nullable(),
});

export async function POST(req: Request) {
  const auth = await requireArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId, userId } = auth.session;

  const body = await parseBody(req, submitSchema);
  if (!body.ok) return body.res;
  const d = body.data;

  const existingPending = await prisma.subscriptionPayment.findFirst({
    where: { artistId, status: "PENDING" },
  });
  if (existingPending) {
    return jsonError("You already have a payment pending admin approval. Please wait for review.", 409);
  }

  const settings = await getSiteSettings();
  const amount = planPrice(d.plan, settings);
  const durationDays = SUBSCRIPTION_PLANS[d.plan].durationDays;

  const payment = await prisma.subscriptionPayment.create({
    data: {
      artistId,
      plan: d.plan,
      durationDays,
      amount,
      method: d.method,
      reference: d.reference,
      notes: d.notes || null,
      status: "PENDING",
    },
  });

  await logFinancialAudit({
    artistId,
    actorUserId: userId,
    entityType: "SUBSCRIPTION",
    entityId: payment.id,
    action: "SUBMIT_PAYMENT",
    summary: `Submitted ${SUBSCRIPTION_PLANS[d.plan].label} payment of ₹${amount} (ref: ${d.reference})`,
  });

  return NextResponse.json({ payment }, { status: 201 });
}
