import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { jsonError, parseBody, requireAdmin } from "@/lib/api";
import { diffFields, logAdminAction } from "@/lib/audit";

/** One artist's services (?userId=), for the admin's Manage artist screen. */
export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;

  const userId = new URL(req.url).searchParams.get("userId");
  if (!userId) return jsonError("userId required", 400);
  const services = await prisma.artistService.findMany({
    where: { artist: { userId } },
    select: { id: true, name: true, category: true, price: true, pricingUnit: true, isActive: true },
    orderBy: [{ category: "asc" }, { name: "asc" }],
  });
  return NextResponse.json({ services });
}

const serviceOwner = { artist: { select: { username: true, userId: true } } } as const;

const patchSchema = z.object({
  serviceId: z.string().min(1),
  isActive: z.boolean().optional(),
  name: z.string().trim().min(1).max(120).optional(),
  price: z.number().int().min(0).max(100_000_000).optional(),
});

/** Turn a service on/off (off = hidden from clients), rename it or fix its price. */
export async function PATCH(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, patchSchema);
  if (!body.ok) return body.res;

  const { serviceId, isActive, name, price } = body.data;
  const before = await prisma.artistService.findUnique({
    where: { id: serviceId },
    select: { name: true, price: true, isActive: true, ...serviceOwner },
  });
  if (!before) return jsonError("Service not found", 404);

  const updated = await prisma.artistService.update({
    where: { id: serviceId },
    data: {
      ...(isActive !== undefined ? { isActive } : {}),
      ...(name !== undefined ? { name } : {}),
      ...(price !== undefined ? { price } : {}),
    },
    select: { id: true, name: true, category: true, price: true, pricingUnit: true, isActive: true },
  });

  const changes = diffFields({ name: before.name, price: before.price, isActive: before.isActive }, { name, price, isActive });
  if (Object.keys(changes).length) {
    await logAdminAction(auth.session, {
      action: "service.update",
      targetType: "artist",
      targetId: before.artist.userId,
      summary: `Changed service "${before.name}" of @${before.artist.username}: ${Object.keys(changes).join(", ")}`,
      details: changes as Prisma.InputJsonValue,
    });
  }
  return NextResponse.json({ service: updated });
}

const deleteSchema = z.object({ serviceId: z.string().min(1) });

export async function DELETE(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  // Older panel versions sent ?serviceId= without a body.
  const fromQuery = new URL(req.url).searchParams.get("serviceId");
  let serviceId = fromQuery;
  if (!serviceId) {
    const body = await parseBody(req, deleteSchema);
    if (!body.ok) return body.res;
    serviceId = body.data.serviceId;
  }

  const service = await prisma.artistService.findUnique({ where: { id: serviceId }, select: { name: true, ...serviceOwner } });
  if (!service) return jsonError("Service not found", 404);
  await prisma.artistService.delete({ where: { id: serviceId } });
  await logAdminAction(auth.session, {
    action: "service.delete",
    targetType: "artist",
    targetId: service.artist.userId,
    summary: `Deleted service "${service.name}" of @${service.artist.username}`,
  });
  return NextResponse.json({ ok: true });
}
