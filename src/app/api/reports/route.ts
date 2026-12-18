import { NextResponse } from "next/server";
import { requireActiveArtist } from "@/lib/api";
import { generateArtistReports } from "@/lib/reports";

export async function GET(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;

  const { searchParams } = new URL(req.url);
  const y = Number(searchParams.get("year"));
  const m = Number(searchParams.get("month"));
  const year = Number.isInteger(y) && y >= 2020 && y <= 2100 ? y : undefined;
  const month = Number.isInteger(m) && m >= 1 && m <= 12 ? m : undefined;

  const reports = await generateArtistReports(auth.session.artistId, { year, month });
  return NextResponse.json({ reports });
}
