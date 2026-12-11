import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const clientSchema = z.object({
  name: z.string().min(2),
  phone: z.string().min(10),
  email: z.string().email().optional().or(z.literal("")),
  address: z.string().optional(),
  city: z.string().optional(),
  notes: z.string().optional(),
});

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const clients = await prisma.client.findMany({
    where: { artistId: session.artistId },
    include: {
      bookings: {
        select: { id: true, occasion: true, status: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      },
    },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ clients });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  const parsed = clientSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input" }, { status: 400 });
  }
  const { name, phone, email, address, city, notes } = parsed.data;
  try {
    const client = await prisma.client.create({
      data: { artistId: session.artistId, name, phone, email: email || null, address: address || null, city: city || null, notes: notes || null },
    });
    return NextResponse.json({ client }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Client with this phone number already exists" }, { status: 409 });
  }
}

export async function PATCH(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  const { clientId, ...data } = body;
  const client = await prisma.client.findFirst({ where: { id: clientId, artistId: session.artistId } });
  if (!client) return NextResponse.json({ error: "Client not found" }, { status: 404 });
  const updated = await prisma.client.update({
    where: { id: clientId },
    data: {
      name: data.name ?? client.name,
      phone: data.phone ?? client.phone,
      email: data.email ?? client.email,
      address: data.address ?? client.address,
      city: data.city ?? client.city,
      notes: data.notes ?? client.notes,
    },
  });
  return NextResponse.json({ client: updated });
}

export async function DELETE(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { clientId } = await req.json();
  if (!clientId) return NextResponse.json({ error: "clientId required" }, { status: 400 });
  const client = await prisma.client.findFirst({ where: { id: clientId, artistId: session.artistId } });
  if (!client) return NextResponse.json({ error: "Client not found" }, { status: 404 });
  // Nullify clientId on bookings to preserve history, then delete client
  await prisma.booking.updateMany({ where: { clientId, artistId: session.artistId }, data: { clientId: null } });
  await prisma.client.delete({ where: { id: clientId } });
  return NextResponse.json({ ok: true });
}
