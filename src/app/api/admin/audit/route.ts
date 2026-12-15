import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/api";
import { readPaging } from "@/lib/audit";

/** Admin activity log, newest first. ?targetId= narrows it to one artist/client. */
export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;

  const url = new URL(req.url);
  const { page, pageSize, skip } = readPaging(url);
  const targetId = url.searchParams.get("targetId");
  const q = (url.searchParams.get("q") || "").trim().slice(0, 100);

  const where: Prisma.AdminAuditLogWhereInput = {
    ...(targetId ? { targetId } : {}),
    ...(q
      ? { OR: [{ summary: { contains: q, mode: "insensitive" } }, { adminEmail: { contains: q, mode: "insensitive" } }] }
      : {}),
  };
  const [entries, total] = await Promise.all([
    prisma.adminAuditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip, take: pageSize }),
    prisma.adminAuditLog.count({ where }),
  ]);
  return NextResponse.json({ entries, paging: { page, pageSize, total } });
}
