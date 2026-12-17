import type { Prisma } from "@prisma/client";
import type { SiteSettings } from "./siteSettings";

/**
 * Who the public can see and book. One place, so the marketplace, the profile page,
 * the booking form and the enquiry API all agree.
 */

/** Marketplace and public profile: published by the artist, active account, approved. */
export const publicArtistWhere = {
  isPublished: true,
  approval: "APPROVED",
  user: { status: "ACTIVE" },
} satisfies Prisma.ArtistProfileWhereInput;

export interface BookableArtist {
  acceptingEnquiries: boolean;
  approval: "APPROVED" | "PENDING" | "REJECTED";
  user: { status: "ACTIVE" | "SUSPENDED" };
}

/**
 * Why this artist's booking form is closed, in words a client understands,
 * or null when it is open. The booking form works without the marketplace
 * listing, so artists can share their link before going public.
 */
export function bookingClosedReason(artist: BookableArtist, settings: Pick<SiteSettings, "enquiriesPaused">): string | null {
  if (artist.user.status !== "ACTIVE" || artist.approval === "REJECTED") return "This artist isn't taking bookings right now.";
  if (artist.approval === "PENDING") return "This artist's account is still being set up. Please try again in a day or two.";
  if (!artist.acceptingEnquiries) return "This artist isn't taking new bookings right now. Please contact them directly.";
  if (settings.enquiriesPaused) return "New bookings are paused for a short while. Please try again later.";
  return null;
}
