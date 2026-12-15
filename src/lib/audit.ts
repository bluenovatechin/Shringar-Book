import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import type { SessionInfo } from "./auth";

/**
 * Record an admin action. The admin's email is stored as text so the log
 * still reads correctly if that admin account is later changed or removed.
 * Never throws: a failed log line must not undo the change it describes.
 */
export async function logAdminAction(
  session: SessionInfo,
  entry: {
    action: string;
    targetType: "artist" | "client" | "category" | "error";
    targetId?: string | null;
    summary: string;
    details?: Prisma.InputJsonValue;
  },
): Promise<void> {
  try {
    const admin = await prisma.user.findUnique({ where: { id: session.userId }, select: { email: true } });
    await prisma.adminAuditLog.create({
      data: {
        adminId: session.userId,
        adminEmail: admin?.email ?? "unknown",
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId ?? null,
        summary: entry.summary.slice(0, 500),
        details: entry.details,
      },
    });
  } catch (err) {
    console.error("[audit] could not save admin action:", err);
  }
}

/** Which fields changed, as { field: { from, to } }. Password changes never carry the value. */
export function diffFields<T extends Record<string, unknown>>(before: T, after: Partial<T>): Record<string, { from: unknown; to: unknown }> {
  const out: Record<string, { from: unknown; to: unknown }> = {};
  for (const [k, v] of Object.entries(after)) {
    if (v !== undefined && before[k] !== v) out[k] = { from: before[k] ?? null, to: v };
  }
  return out;
}

/** Turn rows into CSV text that Excel opens correctly (with BOM for ₹ and Indian names). */
export function toCsv(header: string[], rows: (string | number | boolean | null | undefined)[][]): string {
  const cell = (v: string | number | boolean | null | undefined) => {
    const s = v === null || v === undefined ? "" : String(v);
    // Leading =,+,-,@ would run as a formula in Excel: prefix with a quote.
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}

export function csvResponse(filename: string, body: string): Response {
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

/** Read ?page=&pageSize= safely. */
export function readPaging(url: URL, defaultSize = 50) {
  const page = Math.max(1, Math.min(10_000, Number(url.searchParams.get("page")) || 1));
  const pageSize = Math.max(10, Math.min(200, Number(url.searchParams.get("pageSize")) || defaultSize));
  return { page, pageSize, skip: (page - 1) * pageSize };
}
