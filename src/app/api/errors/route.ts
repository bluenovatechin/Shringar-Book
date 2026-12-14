import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { clientIp, jsonError, parseBody, requireUser } from "@/lib/api";
import { rateLimit } from "@/lib/rateLimit";
import { isOwnerEmail, logError } from "@/lib/errorLog";

/** Browsers report their errors here (anyone may report; heavily rate limited). */
const reportSchema = z.object({
  message: z.string().trim().min(1).max(1000),
  stack: z.string().max(6000).optional().nullable(),
  path: z.string().max(500).optional().nullable(),
});

// Noise that isn't our bug: browser extensions, benign browser warnings.
const IGNORE = [/ResizeObserver loop/i, /chrome-extension:|moz-extension:|safari-extension:/i, /^Script error\.?$/i];

export async function POST(req: Request) {
  if (!(await rateLimit(`errors:ip:${clientIp(req)}`, 30, 60 * 60))) return NextResponse.json({ ok: true });
  const body = await parseBody(req, reportSchema);
  if (!body.ok) return body.res;
  const { message, stack, path } = body.data;
  if (IGNORE.some((re) => re.test(message) || (stack && re.test(stack)))) return NextResponse.json({ ok: true });
  const session = await getSession(req).catch(() => null);
  await logError({ source: "client", message, stack, path, userId: session?.userId, userAgent: req.headers.get("user-agent") });
  return NextResponse.json({ ok: true });
}

async function requireOwner(req: Request) {
  const auth = await requireUser(req);
  if (!auth.ok) return auth;
  const user = await prisma.user.findUnique({ where: { id: auth.session.userId }, select: { email: true } });
  if (!isOwnerEmail(user?.email)) return { ok: false as const, res: jsonError("Only the app owner can see errors", 403) };
  return auth;
}

/** Owner only: latest errors, most recent first. */
export async function GET(req: Request) {
  const auth = await requireOwner(req);
  if (!auth.ok) return auth.res;
  const errors = await prisma.errorLog.findMany({ orderBy: { lastSeenAt: "desc" }, take: 200 });
  return NextResponse.json({ errors });
}

const deleteSchema = z.object({ id: z.string().min(1).optional(), all: z.literal(true).optional() });

/** Owner only: mark one error (or all) as dealt with. */
export async function DELETE(req: Request) {
  const auth = await requireOwner(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, deleteSchema);
  if (!body.ok) return body.res;
  if (body.data.all) await prisma.errorLog.deleteMany({});
  else if (body.data.id) await prisma.errorLog.deleteMany({ where: { id: body.data.id } });
  else return jsonError("Nothing to delete", 400);
  return NextResponse.json({ ok: true });
}
