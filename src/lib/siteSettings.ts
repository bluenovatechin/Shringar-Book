import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

/** Site-wide switches the admin panel controls. Missing rows use these defaults. */
export interface SiteSettings {
  /** New artists can create an account. */
  signupsOpen: boolean;
  /** New artists stay hidden until an admin approves them. */
  requireApproval: boolean;
  /** No artist takes new enquiries (maintenance). */
  enquiriesPaused: boolean;
  /** Shown at the top of every artist's dashboard. Empty = none. */
  announcement: string;
  /** Single subscription plan pricing (whole rupees). */
  monthlyPrice: number;
  quarterlyPrice: number;
  yearlyPrice: number;
  /** Platform UPI ID & instructions shown on the artist Subscription page. */
  subscriptionUpiId: string;
  subscriptionPayNote: string;
}

export const DEFAULT_SETTINGS: SiteSettings = {
  signupsOpen: true,
  requireApproval: false,
  enquiriesPaused: false,
  announcement: "",
  monthlyPrice: 299,
  quarterlyPrice: 799,
  yearlyPrice: 2999,
  subscriptionUpiId: "",
  subscriptionPayNote: "Pay via UPI or Bank Transfer and enter your Transaction / UTR ID below. Admin will review and activate your plan.",
};

const KEYS = Object.keys(DEFAULT_SETTINGS) as (keyof SiteSettings)[];

export async function getSiteSettings(): Promise<SiteSettings> {
  const rows = await prisma.siteSetting.findMany({ where: { key: { in: KEYS } } });
  const out: SiteSettings = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    const key = row.key as keyof SiteSettings;
    if (typeof row.value === typeof DEFAULT_SETTINGS[key]) (out as unknown as Record<string, unknown>)[key] = row.value;
  }
  return out;
}

/** Save the given settings; returns which ones changed, as { key: { from, to } }. */
export async function saveSiteSettings(patch: Partial<SiteSettings>, updatedBy: string) {
  const before = await getSiteSettings();
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  for (const key of KEYS) {
    const value = patch[key];
    if (value === undefined || value === before[key]) continue;
    changes[key] = { from: before[key], to: value };
    await prisma.siteSetting.upsert({
      where: { key },
      create: { key, value: value as Prisma.InputJsonValue, updatedBy },
      update: { value: value as Prisma.InputJsonValue, updatedBy },
    });
  }
  return { settings: { ...before, ...patch } as SiteSettings, changes };
}
