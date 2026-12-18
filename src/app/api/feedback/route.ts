import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { parseBody, requireArtist } from "@/lib/api";

const createSchema = z.object({
  kind: z.enum(["BUG", "FEATURE", "UX"]).default("BUG"),
  priority: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]).default("MEDIUM"),
  module: z.string().trim().max(80).optional().nullable(),
  title: z.string().trim().min(3, "Enter a short summary").max(150),
  description: z.string().trim().min(5, "Describe what happened or what you'd like").max(3000),
});

export async function GET(req: Request) {
  const auth = await requireArtist(req);
  if (!auth.ok) return auth.res;

  const reports = await prisma.feedbackReport.findMany({
    where: { artistId: auth.session.artistId },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return NextResponse.json({ reports });
}

export async function POST(req: Request) {
  const auth = await requireArtist(req);
  if (!auth.ok) return auth.res;

  const body = await parseBody(req, createSchema);
  if (!body.ok) return body.res;
  const d = body.data;

  const report = await prisma.feedbackReport.create({
    data: {
      artistId: auth.session.artistId,
      kind: d.kind,
      priority: d.priority,
      module: d.module || null,
      title: d.title,
      description: d.description,
      deviceInfo: req.headers.get("user-agent")?.slice(0, 250) ?? null,
    },
  });

  return NextResponse.json({ report }, { status: 201 });
}
