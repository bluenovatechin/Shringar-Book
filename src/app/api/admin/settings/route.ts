import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseBody, requireAdmin } from "@/lib/api";
import { logAdminAction } from "@/lib/audit";
import { getSiteSettings, saveSiteSettings } from "@/lib/siteSettings";

/** Site-wide switches, plus how many artists are waiting for approval. */
export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  const [settings, pending] = await Promise.all([
    getSiteSettings(),
    prisma.artistProfile.count({ where: { approval: "PENDING" } }),
  ]);
  return NextResponse.json({ settings, pending });
}

const schema = z.object({
  signupsOpen: z.boolean().optional(),
  requireApproval: z.boolean().optional(),
  enquiriesPaused: z.boolean().optional(),
  announcement: z.string().trim().max(500).optional(),
  monthlyPrice: z.coerce.number().int().min(0).max(1_000_000).optional(),
  quarterlyPrice: z.coerce.number().int().min(0).max(1_000_000).optional(),
  yearlyPrice: z.coerce.number().int().min(0).max(1_000_000).optional(),
  subscriptionUpiId: z.string().trim().max(120).optional(),
  subscriptionPayNote: z.string().trim().max(500).optional(),
});

export async function PATCH(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, schema);
  if (!body.ok) return body.res;

  const { settings, changes } = await saveSiteSettings(body.data, auth.session.userId);
  if (Object.keys(changes).length) {
    await logAdminAction(auth.session, {
      action: "site.settings",
      targetType: "admin",
      summary: `Changed site settings: ${Object.keys(changes).join(", ")}`,
      details: changes as Prisma.InputJsonValue,
    });
  }
  return NextResponse.json({ settings });
}
