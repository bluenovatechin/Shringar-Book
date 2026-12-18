import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError, parseBody, requireAdmin } from "@/lib/api";
import { logAdminAction } from "@/lib/audit";

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") || undefined;
  const priority = searchParams.get("priority") || undefined;
  const kind = searchParams.get("kind") || undefined;

  const reports = await prisma.feedbackReport.findMany({
    where: {
      ...(status && ["OPEN", "IN_PROGRESS", "RESOLVED", "WONT_FIX"].includes(status)
        ? { status: status as "OPEN" | "IN_PROGRESS" | "RESOLVED" | "WONT_FIX" }
        : {}),
      ...(priority && ["CRITICAL", "HIGH", "MEDIUM", "LOW"].includes(priority)
        ? { priority: priority as "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" }
        : {}),
      ...(kind && ["BUG", "FEATURE", "UX"].includes(kind)
        ? { kind: kind as "BUG" | "FEATURE" | "UX" }
        : {}),
    },
    include: {
      artist: {
        select: {
          username: true,
          displayName: true,
          user: { select: { email: true, phone: true } },
        },
      },
    },
    orderBy: [{ createdAt: "desc" }],
    take: 300,
  });

  return NextResponse.json({ reports });
}

const patchSchema = z.object({
  reportId: z.string().min(1),
  status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "WONT_FIX"]).optional(),
  priority: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]).optional(),
  adminNote: z.string().trim().max(1000).optional().nullable(),
});

export async function PATCH(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;

  const body = await parseBody(req, patchSchema);
  if (!body.ok) return body.res;
  const { reportId, ...d } = body.data;

  const existing = await prisma.feedbackReport.findUnique({ where: { id: reportId } });
  if (!existing) return jsonError("Feedback report not found", 404);

  const updated = await prisma.feedbackReport.update({
    where: { id: existing.id },
    data: {
      ...(d.status !== undefined ? { status: d.status } : {}),
      ...(d.priority !== undefined ? { priority: d.priority } : {}),
      ...(d.adminNote !== undefined ? { adminNote: d.adminNote || null } : {}),
    },
  });

  await logAdminAction(auth.session, {
    action: "feedback.update",
    targetType: "admin",
    targetId: updated.id,
    summary: `Updated feedback "${updated.title}" (${updated.priority} · ${updated.status})`,
  });

  return NextResponse.json({ report: updated });
}
