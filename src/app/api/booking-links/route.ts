import { NextResponse } from "next/server";
import crypto from "crypto";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const links = await prisma.bookingLink.findMany({
    where: { artistId: session.artistId },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ links });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { label } = await req.json();
  const token = crypto.randomBytes(8).toString("hex");

  const link = await prisma.bookingLink.create({
    data: {
      artistId: session.artistId,
      token,
      label: label || "Booking Link",
      isActive: true,
    },
  });

  return NextResponse.json({ link }, { status: 201 });
}

export async function PATCH(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { linkId, isActive, label } = await req.json();

  const link = await prisma.bookingLink.findFirst({
    where: { id: linkId, artistId: session.artistId },
  });
  if (!link) return NextResponse.json({ error: "Link not found" }, { status: 404 });

  const updated = await prisma.bookingLink.update({
    where: { id: linkId },
    data: {
      isActive: isActive !== undefined ? isActive : link.isActive,
      label: label ?? link.label,
    },
  });

  return NextResponse.json({ link: updated });
}
