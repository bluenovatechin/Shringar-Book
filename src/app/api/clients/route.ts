import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { isUniqueViolation, jsonError, parseBody, requireActiveArtist } from "@/lib/api";

const phone = z.string().trim().min(10, "Enter a valid phone number").max(15).regex(/^\+?[0-9]+$/, "Phone number must contain only digits");
const optText = (max: number) => z.string().trim().max(max).optional().nullable();

const clientSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(100),
  phone,
  email: z.string().trim().email().max(200).optional().nullable().or(z.literal("")),
  address: optText(300),
  city: optText(100),
  notes: optText(3000),
});

export async function GET(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;

  const clients = await prisma.client.findMany({
    where: { artistId },
    include: {
      bookings: {
        select: {
          id: true,
          occasion: true,
          status: true,
          budget: true,
          city: true,
          clientEmail: true,
          eventAddress: true,
          requirements: true,
          notes: true,
          createdAt: true,
          events: {
            select: { id: true, title: true, eventDate: true, venue: true, _count: { select: { serviceRecords: true } } },
            orderBy: { eventDate: "asc" },
          },
          invoices: { select: { grandTotal: true, amountPaid: true, status: true, createdAt: true } },
        },
        orderBy: { createdAt: "desc" },
      },
    },
    orderBy: { updatedAt: "desc" },
    take: 1000,
  });
  return NextResponse.json({ clients });
}

export async function POST(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;
  const body = await parseBody(req, clientSchema);
  if (!body.ok) return body.res;
  const d = body.data;

  try {
    const client = await prisma.client.create({
      data: {
        artistId,
        name: d.name,
        phone: d.phone,
        email: d.email || null,
        address: d.address || null,
        city: d.city || null,
        notes: d.notes || null,
      },
    });
    return NextResponse.json({ client }, { status: 201 });
  } catch (err) {
    if (isUniqueViolation(err)) return jsonError("A client with this phone number already exists", 409);
    throw err;
  }
}

const patchSchema = clientSchema.partial().extend({ clientId: z.string().min(1) });

export async function PATCH(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;
  const body = await parseBody(req, patchSchema);
  if (!body.ok) return body.res;
  const { clientId, ...d } = body.data;

  const client = await prisma.client.findFirst({ where: { id: clientId, artistId } });
  if (!client) return jsonError("Client not found", 404);

  try {
    const updated = await prisma.client.update({
      where: { id: client.id },
      data: {
        ...(d.name !== undefined ? { name: d.name } : {}),
        ...(d.phone !== undefined ? { phone: d.phone } : {}),
        ...(d.email !== undefined ? { email: d.email || null } : {}),
        ...(d.address !== undefined ? { address: d.address || null } : {}),
        ...(d.city !== undefined ? { city: d.city || null } : {}),
        ...(d.notes !== undefined ? { notes: d.notes || null } : {}),
      },
    });
    return NextResponse.json({ client: updated });
  } catch (err) {
    if (isUniqueViolation(err)) return jsonError("Another client already has this phone number", 409);
    throw err;
  }
}

const deleteSchema = z.object({ clientId: z.string().min(1) });

export async function DELETE(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;
  const body = await parseBody(req, deleteSchema);
  if (!body.ok) return body.res;

  const client = await prisma.client.findFirst({ where: { id: body.data.clientId, artistId } });
  if (!client) return jsonError("Client not found", 404);

  // Keep booking history: unlink bookings, then delete the client — all or nothing.
  await prisma.$transaction([
    prisma.booking.updateMany({ where: { clientId: client.id, artistId }, data: { clientId: null } }),
    prisma.client.delete({ where: { id: client.id } }),
  ]);
  return NextResponse.json({ ok: true });
}
