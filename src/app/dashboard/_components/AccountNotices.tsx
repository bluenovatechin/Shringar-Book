"use client";

import { Info, Megaphone } from "lucide-react";
import type { Profile } from "../_lib/ui";

/**
 * Messages from the admin side: the site-wide announcement, and anything an admin
 * has switched off for this artist, so they know why something isn't working.
 */
export default function AccountNotices({ profile, site }: {
  profile: Profile;
  site: { announcement: string; enquiriesPaused: boolean };
}) {
  const notes: string[] = [];
  if (profile.approval === "PENDING") notes.push("Your account is waiting for approval. Your profile and booking form will open to clients once it's approved. You can set everything up in the meantime.");
  if (profile.approval === "REJECTED") notes.push("Your account wasn't approved, so clients can't see your profile or booking form. Please contact support.");
  if (profile.approval === "APPROVED" && !profile.acceptingEnquiries) notes.push("Your booking form is turned off by support, so clients can't send new enquiries. Please contact support to turn it back on.");
  if (site.enquiriesPaused && profile.approval === "APPROVED" && profile.acceptingEnquiries) notes.push("New enquiries are paused for all artists for a short while. Your existing bookings are not affected.");
  if (!profile.canInviteHelpers) notes.push("Inviting helpers is turned off for your account. Please contact support.");
  if (!profile.canBeHelper) notes.push("Helper work for other artists is turned off for your account. Please contact support.");

  if (!site.announcement && notes.length === 0) return null;
  return (
    <div className="space-y-2">
      {site.announcement && (
        <div role="status" className="flex items-start gap-2.5 rounded-2xl border border-[#c8963e]/40 bg-[#c8963e]/10 px-4 py-3 text-sm text-stone-800">
          <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-[#6b0f2b]" aria-hidden />
          <p className="whitespace-pre-line">{site.announcement}</p>
        </div>
      )}
      {notes.map((n) => (
        <div key={n} role="status" className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <p>{n}</p>
        </div>
      ))}
    </div>
  );
}
