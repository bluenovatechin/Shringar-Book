import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { isUniqueViolation, jsonError, parseBody, requireAdmin } from "@/lib/api";

export async function GET() {
  const categories = await prisma.serviceCategory.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { services: true } } },
  });
  return NextResponse.json({ categories });
}

const createSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  description: z.string().trim().max(500).optional(),
});

export async function POST(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, createSchema);
  if (!body.ok) return body.res;

  try {
    const category = await prisma.serviceCategory.create({
      data: { name: body.data.name, description: body.data.description || null },
    });
    return NextResponse.json({ category }, { status: 201 });
  } catch (err) {
    if (isUniqueViolation(err)) return jsonError("Category already exists", 409);
    throw err;
  }
}

const patchSchema = z.object({
  categoryId: z.string().min(1),
  name: z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, patchSchema);
  if (!body.ok) return body.res;
  const { categoryId, ...data } = body.data;

  const updated = await prisma.serviceCategory.update({ where: { id: categoryId }, data });
  return NextResponse.json({ category: updated });
}
