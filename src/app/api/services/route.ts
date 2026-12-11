import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const serviceSchema = z.object({
  name: z.string().min(2),
  description: z.string().optional(),
  price: z.number().int().min(0),
  pricingUnit: z.string().default("per person"),
  durationMinutes: z.number().int().min(15).default(60),
  isCustom: z.boolean().default(true),
});

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const services = await prisma.artistService.findMany({
    where: { artistId: session.artistId },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ services });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const parsed = serviceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid service data" }, { status: 400 });
  }

  const existing = await prisma.artistService.findFirst({
    where: {
      artistId: session.artistId,
      name: { equals: parsed.data.name.trim(), mode: "insensitive" },
    },
  });
  if (existing) {
    return NextResponse.json(
      { error: "No, the data is already pushed here." },
      { status: 409 }
    );
  }

  const service = await prisma.artistService.create({
    data: {
      artistId: session.artistId,
      ...parsed.data,
    },
  });

  return NextResponse.json({ service }, { status: 201 });
}

export async function PATCH(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { serviceId, isActive, price, pricingUnit } = await req.json();
  if (!serviceId) return NextResponse.json({ error: "serviceId required" }, { status: 400 });

  const service = await prisma.artistService.findFirst({
    where: { id: serviceId, artistId: session.artistId },
  });
  if (!service) return NextResponse.json({ error: "Service not found" }, { status: 404 });

  const updated = await prisma.artistService.update({
    where: { id: serviceId },
    data: {
      ...(isActive !== undefined ? { isActive } : {}),
      ...(price !== undefined ? { price: Number(price) } : {}),
      ...(pricingUnit !== undefined ? { pricingUnit } : {}),
    },
  });

  return NextResponse.json({ service: updated });
}

export async function DELETE(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing service id" }, { status: 400 });

  await prisma.artistService.deleteMany({
    where: { id, artistId: session.artistId },
  });

  return NextResponse.json({ ok: true });
}
