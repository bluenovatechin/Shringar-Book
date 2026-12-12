"use client";

import { CalendarCheck, Check, CheckCircle2, FileText, Inbox, RotateCcw, Sparkles, XCircle } from "lucide-react";
import { Btn } from "../_lib/ui";

/**
 * Booking progress at a glance: Enquiry → Quote → Confirmed → Done,
 * with ONE clear next step. Cancel / Reject stay available but quiet.
 */

const STEPS = [
  { key: "enquiry", label: "Enquiry", icon: Inbox },
  { key: "quote", label: "Quote", icon: FileText },
  { key: "confirmed", label: "Confirmed", icon: CalendarCheck },
  { key: "done", label: "Done", icon: Sparkles },
] as const;

function stepIndex(status: string): number {
  if (["QUOTATION_DRAFT", "QUOTATION_SENT", "NEGOTIATION", "AWAITING_CONFIRMATION"].includes(status)) return 1;
  if (status === "CONFIRMED") return 2;
  if (status === "COMPLETED") return 3;
  return 0;
}

const HINT: Record<string, string> = {
  NEW_ENQUIRY: "New enquiry — check the dates, then send a quote or confirm.",
  UNDER_REVIEW: "You're reviewing this enquiry.",
  AVAILABILITY_APPROVED: "You're available — send a quote or confirm.",
  QUOTATION_DRAFT: "Quote is ready — send it to the client on WhatsApp.",
  QUOTATION_SENT: "Quote sent — waiting for the client's reply.",
  NEGOTIATION: "Client wants changes — make a new quote version.",
  AWAITING_CONFIRMATION: "Client accepted the quote — confirm the booking.",
};

export default function StatusPanel({
  status, busy, eventsCount, onChange, onQuote, compact = false,
}: {
  status: string; busy?: boolean; eventsCount: number;
  onChange: (to: string) => void; onQuote?: () => void; compact?: boolean;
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
            <div className="min-w-0">
              <p className="font-bold text-emerald-900">Booking confirmed</p>
              <p className="text-xs text-emerald-800/80">{eventsCount} event day{eventsCount === 1 ? "" : "s"} locked in your calendar</p>
            </div>
          </div>
          <Btn className="w-full" disabled={busy} onClick={() => onChange("COMPLETED")}><Sparkles className="h-4 w-4" />Mark as done</Btn>
        </div>
      ) : status === "COMPLETED" ? (
        <div className="flex items-center gap-3 rounded-xl bg-teal-50 p-3">
          <Sparkles className="h-7 w-7 shrink-0 text-teal-600" />
          <div className="min-w-0 flex-1">
            <p className="font-bold text-teal-900">All done</p>
            <p className="text-xs text-teal-800/80">Collect any balance in Payments.</p>
          </div>
          <button disabled={busy} onClick={() => onChange("CONFIRMED")} className="min-h-9 shrink-0 px-2 text-xs font-semibold text-teal-800 underline-offset-2 hover:underline">Undo</button>
        </div>
      ) : (
        <div className="space-y-3">
          {HINT[status] && <p className="text-sm text-stone-600">{HINT[status]}</p>}
          <div className={`grid gap-2 ${onQuote && current === 0 ? "grid-cols-2" : "grid-cols-1"}`}>
            <button disabled={busy} onClick={() => onChange("CONFIRMED")}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50">
              <CalendarCheck className="h-4 w-4" />Confirm booking
            </button>
            {onQuote && current === 0 && <Btn variant="ghost" className="min-h-12" onClick={onQuote}><FileText className="h-4 w-4" />Make quote</Btn>}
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
