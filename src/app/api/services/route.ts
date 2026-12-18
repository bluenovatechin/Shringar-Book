import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError, parseBody, requireActiveArtist } from "@/lib/api";
import { CATEGORY_MAX, cleanCategory } from "@/lib/serviceGroups";

/** The group the artist files the service under. Blank = "General" (stored as null). */
const categoryField = z
  .string()
  .max(CATEGORY_MAX * 2)
  .transform((v) => cleanCategory(v) || null)
  .nullable()
  .optional();

const serviceSchema = z.object({
  name: z.string().trim().min(2, "Enter a service name").max(150),
  category: categoryField,
  description: z.string().trim().max(1000).optional(),
  price: z.number().int().min(0).max(10_000_000),
  pricingUnit: z.string().trim().max(40).default("per person"),
  durationMinutes: z.number().int().min(15).max(24 * 60).default(60),
  isCustom: z.boolean().default(true),
});

export async function GET(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;

  const services = await prisma.artistService.findMany({
    where: { artistId: auth.session.artistId },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ services });
}

export async function POST(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;
  const body = await parseBody(req, serviceSchema);
  if (!body.ok) return body.res;

  const existing = await prisma.artistService.findFirst({
    where: { artistId, name: { equals: body.data.name, mode: "insensitive" } },
  });
  if (existing) return jsonError("You already have a service with this name", 409);

  const service = await prisma.artistService.create({ data: { artistId, ...body.data } });
  return NextResponse.json({ service }, { status: 201 });
}

const patchSchema = z.object({
  serviceId: z.string().min(1),
  name: z.string().trim().min(2, "Enter a service name").max(150).optional(),
  category: categoryField,
  isActive: z.boolean().optional(),
  price: z.number().int().min(0).max(10_000_000).optional(),
  pricingUnit: z.string().trim().max(40).optional(),
});

export async function PATCH(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, patchSchema);
  if (!body.ok) return body.res;
  const { serviceId, ...data } = body.data;

  const service = await prisma.artistService.findFirst({ where: { id: serviceId, artistId: auth.session.artistId } });
  if (!service) return jsonError("Service not found", 404);

  if (data.name && data.name.toLowerCase() !== service.name.toLowerCase()) {
    const clash = await prisma.artistService.findFirst({
      where: { artistId: auth.session.artistId, id: { not: service.id }, name: { equals: data.name, mode: "insensitive" } },
    });
    if (clash) return jsonError("You already have a service with this name", 409);
  }
  // Renaming is safe: old quotes, bills and people records keep the name they were saved with.
  const updated = await prisma.artistService.update({ where: { id: service.id }, data });
  return NextResponse.json({ service: updated });
}

export async function DELETE(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return jsonError("Missing service id", 400);

  await prisma.artistService.deleteMany({ where: { id, artistId: auth.session.artistId } });
  return NextResponse.json({ ok: true });
}
