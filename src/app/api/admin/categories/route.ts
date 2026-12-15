import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isUniqueViolation, jsonError, parseBody, requireAdmin } from "@/lib/api";
import { diffFields, logAdminAction } from "@/lib/audit";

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
    await logAdminAction(auth.session, {
      action: "category.create",
      targetType: "category",
      targetId: category.id,
      summary: `Added service category "${category.name}"`,
    });
    return NextResponse.json({ category }, { status: 201 });
  } catch (err) {
    if (isUniqueViolation(err)) return jsonError("A category with that name already exists", 409);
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

  const before = await prisma.serviceCategory.findUnique({ where: { id: categoryId } });
  if (!before) return jsonError("Category not found", 404);

  try {
    const updated = await prisma.serviceCategory.update({
      where: { id: categoryId },
      data: { ...data, ...(data.description !== undefined ? { description: data.description || null } : {}) },
    });
    const changes = diffFields(
      { name: before.name, description: before.description, isActive: before.isActive },
      { name: data.name, description: data.description === undefined ? undefined : data.description || null, isActive: data.isActive },
    );
    if (Object.keys(changes).length) {
      await logAdminAction(auth.session, {
        action: data.isActive === false && before.isActive ? "category.hide" : "category.update",
        targetType: "category",
        targetId: categoryId,
        summary: `Edited service category "${updated.name}": ${Object.keys(changes).join(", ")}`,
        details: changes as Prisma.InputJsonValue,
      });
    }
    return NextResponse.json({ category: updated });
  } catch (err) {
    if (isUniqueViolation(err)) return jsonError("A category with that name already exists", 409);
    throw err;
  }
}
