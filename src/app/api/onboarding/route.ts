import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { parseBody, requireArtist } from "@/lib/api";

const ONBOARDING_STEPS = 5;

const schema = z.object({
  /** The setup step the artist has reached (saved on every Next/Skip, so they can resume). */
  step: z.number().int().min(0).max(ONBOARDING_STEPS).optional(),
  /** Finished or chose "Finish later … don't show again" — setup stops opening by itself. */
  done: z.literal(true).optional(),
  /** The dashboard tour was finished or skipped. */
  tourDone: z.literal(true).optional(),
});

export async function PATCH(req: Request) {
  const auth = await requireArtist(req);
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, schema);
  if (!body.ok) return body.res;
  const { step, done, tourDone } = body.data;

  const profile = await prisma.artistProfile.update({
    where: { id: auth.session.artistId },
    data: {
      ...(step !== undefined ? { onboardingStep: step } : {}),
      ...(done ? { onboardedAt: new Date(), onboardingStep: ONBOARDING_STEPS } : {}),
      ...(tourDone ? { tourDoneAt: new Date() } : {}),
    },
    select: { onboardingStep: true, onboardedAt: true, tourDoneAt: true },
  });
  return NextResponse.json(profile);
}
