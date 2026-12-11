import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function PATCH(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const updated = await prisma.artistProfile.update({
    where: { id: session.artistId },
    data: {
      displayName: body.displayName,
      bio: body.bio,
      city: body.city,
      state: body.state,
      serviceAreas: body.serviceAreas,
      experienceYears: body.experienceYears !== undefined ? Number(body.experienceYears) : undefined,
      isPublished: body.isPublished !== undefined ? Boolean(body.isPublished) : undefined,
      showPhonePublic: body.showPhonePublic !== undefined ? Boolean(body.showPhonePublic) : undefined,
    },
  });

  return NextResponse.json({ profile: updated });
}
