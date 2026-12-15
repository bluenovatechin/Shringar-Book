import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { jsonError, parseBody, requireAdmin } from "@/lib/api";
import { csvResponse, diffFields, logAdminAction, readPaging, toCsv } from "@/lib/audit";

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
  const asCsv = url.searchParams.get("format") === "csv";
  const { page, pageSize, skip } = readPaging(url);

  const where: Prisma.ClientWhereInput | undefined = q
    ? {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { phone: { contains: q } },
          { email: { contains: q, mode: "insensitive" } },
          { city: { contains: q, mode: "insensitive" } },
          { artist: { displayName: { contains: q, mode: "insensitive" } } },
          { artist: { username: { contains: q, mode: "insensitive" } } },
        ],
      }
    : undefined;

  const clients = await prisma.client.findMany({
    where,
    select: {
      id: true,
      name: true,
      phone: true,
      email: true,
      city: true,
      createdAt: true,
      artist: { select: { id: true, displayName: true, username: true } },
      _count: { select: { bookings: true } },
    },
    orderBy: { createdAt: "desc" },
    skip: asCsv ? 0 : skip,
    take: asCsv ? 10000 : pageSize,
  });

  if (asCsv) {
    return csvResponse(
      `clients-${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv(
        ["Name", "Phone", "Email", "City", "Artist", "Artist username", "Bookings", "Added"],
        clients.map((c) => [c.name, c.phone, c.email, c.city, c.artist.displayName, c.artist.username, c._count.bookings, c.createdAt.toISOString().slice(0, 10)]),
      ),
    );
  }

  const total = await prisma.client.count({ where });
  return NextResponse.json({ clients, paging: { page, pageSize, total } });
}

const patchSchema = z.object({
  clientId: z.string().min(1),
  name: z.string().trim().min(1).max(120).optional(),
  phone: z.string().trim().min(5).max(20).optional(),
  email: z.string().trim().max(200).optional().nullable(),
  city: z.string().trim().max(100).optional().nullable(),
});

export async function PATCH(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, patchSchema);
  if (!body.ok) return body.res;

  const { clientId, name, phone, email, city } = body.data;
  const before = await prisma.client.findUnique({
    where: { id: clientId },
    select: { artistId: true, name: true, phone: true, email: true, city: true },
  });
  if (!before) return jsonError("Client not found", 404);

  // Each artist can have one client per phone number.
  if (phone && phone !== before.phone) {
    const clash = await prisma.client.findFirst({
      where: { artistId: before.artistId, phone, id: { not: clientId } },
      select: { name: true },
    });
    if (clash) return jsonError(`This artist already has a client with that phone (${clash.name}). Use Merge instead.`, 409);
  }

  const updated = await prisma.client.update({
    where: { id: clientId },
    data: {
      ...(name !== undefined ? { name } : {}),
      ...(phone !== undefined ? { phone } : {}),
      ...(email !== undefined ? { email: email || null } : {}),
      ...(city !== undefined ? { city: city || null } : {}),
    },
    select: { id: true, name: true, phone: true, email: true, city: true },
  });

  const changes = diffFields(before, {
    name,
    phone,
    email: email === undefined ? undefined : email || null,
    city: city === undefined ? undefined : city || null,
  });
  if (Object.keys(changes).length) {
    await logAdminAction(auth.session, {
      action: "client.update",
      targetType: "client",
      targetId: clientId,
      summary: `Edited client ${updated.name} (${updated.phone}): ${Object.keys(changes).join(", ")}`,
      details: changes as Prisma.InputJsonValue,
    });
  }

  return NextResponse.json({ client: updated });
}

const deleteSchema = z.object({ clientId: z.string().min(1) });

/** Delete a client. Their bookings stay with the artist (they keep the name and phone typed on them). */
export async function DELETE(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, deleteSchema);
  if (!body.ok) return body.res;

  const client = await prisma.client.findUnique({
    where: { id: body.data.clientId },
    select: { id: true, name: true, phone: true, artist: { select: { username: true } }, _count: { select: { bookings: true } } },
  });
  if (!client) return jsonError("Client not found", 404);

  await prisma.$transaction([
    prisma.booking.updateMany({ where: { clientId: client.id }, data: { clientId: null } }),
    prisma.client.delete({ where: { id: client.id } }),
  ]);
  await logAdminAction(auth.session, {
    action: "client.delete",
    targetType: "client",
    targetId: client.id,
    summary: `Deleted client ${client.name} (${client.phone}) of @${client.artist.username}; ${client._count.bookings} booking(s) kept`,
  });
  return NextResponse.json({ ok: true });
}

const mergeSchema = z.object({
  /** The record to keep. */
  keepId: z.string().min(1),
  /** The duplicate: its bookings move to keepId, then it is deleted. */
  removeId: z.string().min(1),
});

/** Merge two records of the same person under the same artist. */
export async function POST(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, mergeSchema);
  if (!body.ok) return body.res;
  const { keepId, removeId } = body.data;
  if (keepId === removeId) return jsonError("Pick two different clients", 400);

  const [keep, remove] = await Promise.all([
    prisma.client.findUnique({ where: { id: keepId } }),
    prisma.client.findUnique({ where: { id: removeId }, include: { _count: { select: { bookings: true } } } }),
  ]);
  if (!keep || !remove) return jsonError("Client not found", 404);
  if (keep.artistId !== remove.artistId) {
    return jsonError("These clients belong to different artists. Only one artist's clients can be merged.", 400);
  }

  const notes = [keep.notes, remove.notes].filter(Boolean).join("\n");
  await prisma.$transaction([
    prisma.booking.updateMany({ where: { clientId: removeId }, data: { clientId: keepId } }),
    prisma.client.delete({ where: { id: removeId } }),
    prisma.client.update({
      where: { id: keepId },
      data: {
        email: keep.email || remove.email,
        address: keep.address || remove.address,
        city: keep.city || remove.city,
        notes: notes ? notes.slice(0, 5000) : null,
      },
    }),
  ]);
  await logAdminAction(auth.session, {
    action: "client.merge",
    targetType: "client",
    targetId: keepId,
    summary: `Merged ${remove.name} (${remove.phone}) into ${keep.name} (${keep.phone}); moved ${remove._count.bookings} booking(s)`,
    details: { removed: { id: remove.id, name: remove.name, phone: remove.phone, email: remove.email } },
  });
  return NextResponse.json({ ok: true });
}
