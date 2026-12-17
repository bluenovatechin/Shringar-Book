"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ChevronRight, X } from "lucide-react";
import type { NavSection, Profile, ServiceItem } from "../_lib/ui";

/** "Finish your profile" card on Home: what's still missing, each linking to where it's done. Hides when complete. */
export default function SetupChecklist({ profile, services, onGo }: { profile: Profile; services: ServiceItem[]; onGo: (s: NavSection) => void }) {
  const hideKey = `shringar-setup-hidden:${profile.id}`;
  const [hidden, setHidden] = useState(() => typeof window !== "undefined" && localStorage.getItem(hideKey) === "1");

  const items: { done: boolean; label: string; go: NavSection }[] = [
    { done: !!profile.profileImage, label: "Add a logo or photo", go: "profile" },
    { done: !!profile.bio?.trim(), label: "Write a short bio", go: "profile" },
    { done: !!profile.city?.trim(), label: "Add your city", go: "profile" },
    { done: services.length > 0, label: "Add your services and prices", go: "services" },
    { done: profile.isPublished, label: "Show your profile to clients", go: "profile" },
  ];
  const doneCount = items.filter((x) => x.done).length;
  if (hidden || doneCount === items.length) return null;

  function hide() {
    localStorage.setItem(hideKey, "1");
    setHidden(true);
  }

  return (
    <section aria-labelledby="setup-title" className="rounded-2xl border border-[#c8963e]/30 bg-white p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="setup-title" className="text-sm font-bold text-stone-900">Finish your profile</h2>
          <p className="mt-0.5 text-xs text-stone-500">{doneCount} of {items.length} done. A complete profile gets more enquiries.</p>
        </div>
        <button onClick={hide} aria-label="Hide this checklist" className="-mr-2 -mt-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-stone-100" role="progressbar" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={doneCount} aria-label="Profile set-up">
        <div className="h-full rounded-full bg-[#6b0f2b]" style={{ width: `${(doneCount / items.length) * 100}%` }} />
      </div>
      <ul className="mt-3 grid gap-1 sm:grid-cols-2">
        {items.map((it) => (
          <li key={it.label}>
            {it.done ? (
              <span className="flex min-h-10 items-center gap-2.5 px-1 text-sm text-stone-400 line-through">
                <Check className="h-4 w-4 shrink-0 text-emerald-600" />{it.label}
              </span>
            ) : (
              <button onClick={() => onGo(it.go)} className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-1 text-left text-sm font-semibold text-stone-800 hover:bg-stone-50">
                <span className="h-4 w-4 shrink-0 rounded-full border-2 border-stone-300" aria-hidden />
                <span className="flex-1">{it.label}</span>
                <ChevronRight className="h-4 w-4 text-stone-300" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {profile.onboardedAt === null && (
        <Link href="/welcome" className="mt-3 inline-flex min-h-10 items-center text-sm font-semibold text-[#6b0f2b] hover:underline">
          Continue step-by-step setup →
        </Link>
      )}
    </section>
  );
}
