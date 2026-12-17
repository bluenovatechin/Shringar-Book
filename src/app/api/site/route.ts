import { NextResponse } from "next/server";
import { getSiteSettings } from "@/lib/siteSettings";

/** Public: what the sign-up page needs to know before showing the form. */
export async function GET() {
  const { signupsOpen } = await getSiteSettings();
  return NextResponse.json({ signupsOpen }, { headers: { "Cache-Control": "no-store" } });
}
