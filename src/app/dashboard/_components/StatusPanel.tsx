"use client";

import { CalendarCheck, Check, CheckCircle2, Inbox, MessageCircle, RotateCcw, Sparkles, XCircle } from "lucide-react";
import { Btn } from "../_lib/ui";

/**
 * Booking progress at a glance: Enquiry → Talking → Confirmed. There is no
 * separate "done" step: a confirmed booking's bill is made automatically.
 * with ONE clear next step. Cancel / Reject stay available but quiet.
 */

const STEPS = [
  { key: "enquiry", label: "Enquiry", icon: Inbox },
  { key: "talks", label: "Talking", icon: MessageCircle },
  { key: "confirmed", label: "Confirmed", icon: CalendarCheck },
] as const;

function stepIndex(status: string): number {
  if (["QUOTATION_DRAFT", "QUOTATION_SENT", "NEGOTIATION", "AWAITING_CONFIRMATION"].includes(status)) return 1;
  if (status === "CONFIRMED" || status === "COMPLETED") return 2;
  return 0;
}

const HINT: Record<string, string> = {
  NEW_ENQUIRY: "New enquiry — check the dates, then confirm when the client agrees.",
  UNDER_REVIEW: "You're reviewing this enquiry.",
  AVAILABILITY_APPROVED: "You're available — confirm when the client agrees.",
  QUOTATION_DRAFT: "Prices shared — confirm when the client agrees.",
  QUOTATION_SENT: "Waiting for the client's reply.",
  NEGOTIATION: "Client wants changes — talk it through, then confirm.",
  AWAITING_CONFIRMATION: "Client agreed — confirm the booking.",
};

export default function StatusPanel({
  status, busy, eventsCount, onChange, compact = false,
}: {
  status: string; busy?: boolean; eventsCount: number;
  onChange: (to: string) => void; compact?: boolean;
}) {
  const closed = status === "CANCELLED" || status === "REJECTED";
  const current = stepIndex(status);

  if (closed) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-stone-200 bg-stone-50 p-4">
        <XCircle className="h-6 w-6 shrink-0 text-stone-400" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-stone-800">{status === "CANCELLED" ? "Booking cancelled" : "Enquiry rejected"}</p>
          <p className="text-xs text-stone-500">Kept for your records.</p>
        </div>
        <Btn size="sm" variant="ghost" disabled={busy} onClick={() => onChange("NEW_ENQUIRY")}><RotateCcw className="h-3.5 w-3.5" />Reopen</Btn>
      </div>
    );
  }

  return (
    <div className={`rounded-2xl border bg-white ${status === "CONFIRMED" ? "border-emerald-200" : status === "COMPLETED" ? "border-teal-200" : "border-stone-200"} ${compact ? "p-3" : "p-4"} space-y-4`}>
      {/* Progress */}
      <ol className="flex items-center" aria-label="Booking progress">
        {STEPS.map((s, i) => {
          const done = i < current || status === "COMPLETED";
          const active = i === current && status !== "COMPLETED";
          const Icon = s.icon;
          return (
            <li key={s.key} className="flex flex-1 items-center last:flex-none">
              <div className="flex flex-col items-center gap-1">
                <span className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition ${done ? "border-emerald-600 bg-emerald-600 text-white" : active ? "border-[#6b0f2b] bg-[#6b0f2b] text-white shadow-md shadow-[#6b0f2b]/20" : "border-stone-200 bg-white text-stone-400"}`}>
                  {done ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                </span>
                <span className={`text-[11px] font-semibold ${active ? "text-[#6b0f2b]" : done ? "text-emerald-700" : "text-stone-400"}`}>{s.label}</span>
              </div>
              {i < STEPS.length - 1 && <span className={`mx-1 mb-5 h-0.5 flex-1 rounded ${i < current || status === "COMPLETED" ? "bg-emerald-500" : "bg-stone-200"}`} />}
            </li>
          );
        })}
      </ol>

      {/* State + next step */}
      {status === "CONFIRMED" ? (
        <div className="space-y-3">
          <div className="flex items-center gap-3 rounded-xl bg-gradient-to-r from-emerald-50 to-teal-50 p-3">
            <CheckCircle2 className="h-8 w-8 shrink-0 text-emerald-600" />
            <div className="min-w-0 flex-1">
              <p className="font-bold text-emerald-900">Booking confirmed</p>
              <p className="text-xs text-emerald-800/80">{eventsCount} event day{eventsCount === 1 ? "" : "s"} locked in your calendar</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-stone-500">The bill is made automatically from the people you add.</p>
            <Btn size="sm" variant="ghost" disabled={busy} onClick={() => onChange("COMPLETED")}>
              <Sparkles className="h-3.5 w-3.5" />Mark as completed
            </Btn>
          </div>
        </div>
      ) : status === "COMPLETED" ? (
        <div className="flex items-center gap-3 rounded-xl bg-teal-50 p-3">
          <Sparkles className="h-7 w-7 shrink-0 text-teal-600" />
          <div className="min-w-0 flex-1">
            <p className="font-bold text-teal-900">All done</p>
            <p className="text-xs text-teal-800/80">Record payments and print the final bill in Bill.</p>
          </div>
          <button disabled={busy} onClick={() => onChange("CONFIRMED")} className="min-h-9 shrink-0 px-2 text-xs font-semibold text-teal-800 underline-offset-2 hover:underline">Undo</button>
        </div>
      ) : (
        <div className="space-y-3">
          {HINT[status] && <p className="text-sm text-stone-600">{HINT[status]}</p>}
          <div className="grid grid-cols-1 gap-2">
            <button disabled={busy} onClick={() => onChange("CONFIRMED")}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50">
              <CalendarCheck className="h-4 w-4" />Confirm booking
            </button>
          </div>
        </div>
      )}

      {/* Quiet secondary actions */}
      {status !== "COMPLETED" && (
        <div className="flex items-center justify-end gap-1 border-t border-stone-100 pt-2">
          {status !== "CONFIRMED" && (
            <button disabled={busy} onClick={() => { if (confirm("Reject this enquiry?")) onChange("REJECTED"); }}
              className="min-h-9 rounded-lg px-3 text-xs font-semibold text-stone-500 hover:bg-stone-100">Reject</button>
          )}
          <button disabled={busy} onClick={() => { if (confirm("Cancel this booking? Helpers booked for it will be released.")) onChange("CANCELLED"); }}
            className="min-h-9 rounded-lg px-3 text-xs font-semibold text-red-600 hover:bg-red-50">Cancel booking</button>
        </div>
      )}
    </div>
  );
}
