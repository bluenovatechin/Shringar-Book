import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { parseBody, requireActiveArtist } from "@/lib/api";

const optText = (max: number) => z.string().trim().max(max).optional().nullable();

const profileSchema = z.object({
  displayName: z.string().trim().min(2, "Display name is required").max(100).optional(),
  bio: optText(3000),
  city: optText(100),
  state: optText(100),
  serviceAreas: optText(500),
  experienceYears: z.coerce.number().int().min(0).max(80).optional(),
  isPublished: z.boolean().optional(),
  showPhonePublic: z.boolean().optional(),
  /** Printed on bills so clients know where to pay. */
  upiId: optText(100),
  bankDetails: optText(500),
});

export async function PATCH(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, profileSchema);
  if (!body.ok) return body.res;
  const d = body.data;

  const updated = await prisma.artistProfile.update({
    where: { id: auth.session.artistId },
    data: {
      ...(d.displayName !== undefined ? { displayName: d.displayName } : {}),
      ...(d.bio !== undefined ? { bio: d.bio || null } : {}),
      ...(d.city !== undefined ? { city: d.city || null } : {}),
      ...(d.state !== undefined ? { state: d.state || null } : {}),
      ...(d.serviceAreas !== undefined ? { serviceAreas: d.serviceAreas || null } : {}),
      ...(d.experienceYears !== undefined ? { experienceYears: d.experienceYears } : {}),
      ...(d.isPublished !== undefined ? { isPublished: d.isPublished } : {}),
      ...(d.showPhonePublic !== undefined ? { showPhonePublic: d.showPhonePublic } : {}),
      ...(d.upiId !== undefined ? { upiId: d.upiId || null } : {}),
      ...(d.bankDetails !== undefined ? { bankDetails: d.bankDetails || null } : {}),
    },
  });
  return NextResponse.json({ profile: updated });
}
