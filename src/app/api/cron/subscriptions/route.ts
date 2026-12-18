import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { runDailySubscriptionCheck } from "@/lib/subscription";
import { logServerError } from "@/lib/errorLog";

/**
 * Daily subscription check, called by Vercel Cron (see vercel.json).
 * Vercel sends "Authorization: Bearer <CRON_SECRET>"; anything else is refused.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  if (!secret) return jsonError("CRON_SECRET is not set", 503);

  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    return jsonError("Unauthorized", 401);
  }

  try {
    const result = await runDailySubscriptionCheck();
    console.log("[cron] subscription check", result);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    await logServerError(err, req, "cron/subscriptions");
    return jsonError("Subscription check failed", 500);
  }
}
