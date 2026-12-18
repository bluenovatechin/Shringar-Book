"use client";

import { useEffect } from "react";
import { ArrowLeft, X } from "lucide-react";
import { useBackToClose } from "@/lib/backStack";
import PeopleServices from "./PeopleServices";
import { api, errMsg, fmtDay, fmtMoney, Badge, type CollabItem, type ServiceItem } from "../_lib/ui";

export interface HelperJob {
  key: string;
  clientName: string;
  occasion: string | null;
  city: string | null;
  mainArtist?: { displayName: string; username: string };
  invites: CollabItem[];
}

/** A job where I help another artist: record the people I made ready. */
export default function HelperJobSheet({
  job, services, myArtistId, showToast, reload, onClose,
}: {
  job: HelperJob; services: ServiceItem[]; myArtistId: string;
  showToast: (m: string) => void; reload: () => void; onClose: () => void;
}) {
  useBackToClose(true, onClose);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [onClose]);

  const accepted = job.invites.filter((i) => i.status === "ACCEPTED" || i.status === "COMPLETED");

  async function withdraw(id: string) {
    if (!confirm("Withdraw from this day? The main artist will be told.")) return;
    const r = await api("/api/collaborations", "POST", { action: "WITHDRAW", invitationId: id });
    if (!r.ok) { showToast(errMsg(r, "Could not withdraw")); return; }
    showToast("Withdrawn");
    reload();
  }

  return (
    <div className="fixed inset-0 z-[60] flex md:items-center md:justify-center md:bg-black/40 md:p-6 lg:items-stretch lg:justify-end lg:p-0" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="flex h-[100dvh] w-full flex-col bg-[#fdf8f3] md:h-[92vh] md:max-w-3xl md:rounded-3xl md:shadow-2xl lg:h-[100dvh] lg:max-w-2xl lg:rounded-none lg:rounded-l-3xl overflow-hidden">
        <div className="bg-violet-800 text-white pt-[env(safe-area-inset-top)]">
          <div className="flex items-center gap-2 px-2 py-2">
            <button onClick={onClose} aria-label="Close" title="Close" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"><ArrowLeft className="h-5 w-5 md:hidden" /><X className="hidden h-5 w-5 md:block" /></button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-bold leading-tight">{job.clientName}</p>
              <p className="truncate text-xs text-violet-100/80">Helping {job.mainArtist?.displayName} · {job.occasion ?? "Event"}</p>
            </div>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-4">
          <div className="rounded-2xl bg-white border border-stone-200 p-4 space-y-2">
            <p className="text-sm font-bold text-stone-900">Your days</p>
            {job.invites.map((inv) => (
              <div key={inv.id} className="flex items-center gap-3 py-1.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-stone-800">{inv.event.title} · {fmtDay(inv.event.eventDate)}</p>
                  <p className="truncate text-xs text-stone-500">{inv.assignedWork}{inv.agreedPay ? ` · ${fmtMoney(inv.agreedPay)}` : ""}{inv.event.venue ? ` · ${inv.event.venue}` : ""}</p>
                </div>
                <Badge status={inv.status} />
                {inv.status === "ACCEPTED" && <button onClick={() => withdraw(inv.id)} className="min-h-10 px-2 text-xs font-semibold text-red-600">Withdraw</button>}
              </div>
            ))}
          </div>
          <div className="space-y-2">
            <p className="text-sm font-bold text-stone-900">People made ready for this client</p>
            <p className="text-xs text-stone-500">Add the people you made ready under the same event names. You see the whole team’s list; {job.mainArtist?.displayName} approves your entries.</p>
            {accepted.length ? (
              <PeopleServices bookingId={job.key} services={services} myArtistId={myArtistId} showToast={showToast} />
            ) : (
              <p className="text-sm text-stone-500">Accept a day first to add people.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
