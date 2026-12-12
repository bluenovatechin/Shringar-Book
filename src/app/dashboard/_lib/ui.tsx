"use client";

import type React from "react";
import { authFetch } from "@/lib/session";

// ─── Types ────────────────────────────────────────────────────────────────────
export type NavSection =
  | "home" | "calendar" | "clients" | "more"
  | "services" | "collaborations" | "billing" | "profile";

export interface Profile {
  id: string; username: string; displayName: string; bio: string | null;
  city: string | null; state: string | null; serviceAreas: string | null;
  experienceYears: number; isPublished: boolean; showPhonePublic: boolean;
  profileImage: string | null;
  user: { email: string; phone: string; fullName: string; role: string };
}
export interface BookingEvent {
  id: string; title: string; eventDate: string; venue: string | null; notes?: string | null;
  _count?: { serviceRecords: number };
}
export interface QuotationItem { serviceName: string; participant: string | null; quantity: number; unitPrice: number; totalPrice: number; }
export interface Quotation {
  id: string; version: number; subtotal: number; totalAmount: number; discount: number; travelFee: number; advance: number;
  status: string; notes: string | null; items: QuotationItem[]; createdAt: string;
}
export interface InvoicePayment { id: string; amount: number; method: string; paymentDate: string; reference: string | null; }
export interface InvoiceItem { serviceName: string; artistName: string; participant: string | null; quantity: number; unitPrice: number; totalPrice: number; }
export interface InvoiceRecord {
  id: string; invoiceNumber: string; grandTotal: number; amountPaid: number; balanceDue: number; discount: number; travelFee: number;
  status: string; createdAt: string; bookingId?: string;
  booking: { clientName: string; clientPhone: string; occasion: string | null; city: string | null };
  items: InvoiceItem[]; payments: InvoicePayment[];
}
export interface BookingItem {
  id: string; clientId: string | null; clientName: string; clientPhone: string; clientEmail: string | null;
  occasion: string | null; city: string | null; eventAddress: string | null; requirements: string | null;
  notes: string | null; budget: number | null; status: string; createdAt: string;
  events: BookingEvent[];
  quotations: Quotation[];
  invoices: { id: string; invoiceNumber: string; grandTotal: number; amountPaid: number; status: string; payments: InvoicePayment[] }[];
}
export interface ClientBooking {
  id: string; occasion: string | null; status: string; budget: number | null; city: string | null; createdAt: string;
  events: BookingEvent[];
  invoices: { grandTotal: number; amountPaid: number; status: string }[];
}
export interface ClientItem {
  id: string; name: string; phone: string; email: string | null; address: string | null; city: string | null; notes: string | null;
  bookings: ClientBooking[];
}
export interface ServiceItem { id: string; name: string; price: number; pricingUnit: string; durationMinutes: number; isCustom: boolean; isActive: boolean; }
export interface CollabItem {
  id: string; status: string; assignedWork: string; agreedPay: number;
  event: {
    id: string; title: string; eventDate: string; venue: string | null;
    mainArtist?: { displayName: string; username: string };
    booking?: { id: string; occasion: string | null; city: string | null; clientName: string } | null;
  };
  helper?: { displayName: string; username: string };
}
export interface SameDayItem { date: string; kind: "BOOKING" | "HELPER" | "BLOCKED"; label: string; bookingId?: string }
export interface CollabData { receivedInvites: CollabItem[]; sentInvites: CollabItem[]; sameDay: SameDayItem[] }
export interface AvailBlock { id: string; blockDate: string; reason: string | null; }
export interface CalEvent {
  id: string; title: string; eventDate: string; venue: string | null; role: "MAIN" | "HELPER";
  mainArtist: { displayName: string };
  booking: { id: string; clientName: string; occasion: string | null; status: string };
  _count: { serviceRecords: number };
}
export interface Notification { id: string; title: string; message: string; isRead: boolean; createdAt: string; }
export interface RecordItem {
  id: string; eventId: string; artistId: string; participant: string | null; serviceName: string;
  quantity: number; actualAmount: number; approvalStatus: "PENDING" | "APPROVED" | "REJECTED"; notes: string | null;
  artist: { id: string; displayName: string; username: string };
  event: { id: string; title: string; eventDate: string; bookingId: string };
}

// ─── API helper ──────────────────────────────────────────────────────────────
export type ApiResult<T> = { ok: boolean; status: number; data: (T & { error?: string }) | null };

/** Authenticated JSON request for this tab's account. */
export async function api<T = Record<string, unknown>>(url: string, method = "GET", body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await authFetch(url, { method, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    let data: (T & { error?: string }) | null = null;
    try { data = text.trim() ? JSON.parse(text) : null; } catch { data = null; }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "Network error. Check your connection." } as T & { error?: string } };
  }
}

export function errMsg(r: ApiResult<unknown>, fallback: string): string {
  return (r.data as { error?: string } | null)?.error || fallback;
}

// ─── Formatting ──────────────────────────────────────────────────────────────
/** Timestamps (created at, paid on) in the viewer's time zone. */
export function fmt(d: string | Date) {
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}
/** Calendar days (event dates, blocked days) — stored as UTC midnight, shown without shifting. */
export function fmtDay(d: string | Date) {
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", weekday: "short", timeZone: "UTC" });
}
export function dayKey(d: string | Date) {
  return new Date(d).toISOString().slice(0, 10);
}
export function fmtMoney(n: number) {
  return "₹" + Math.round(n).toLocaleString("en-IN");
}
export function todayKey() {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
}

export const STATUS_META: Record<string, { label: string; color: string }> = {
  NEW_ENQUIRY:           { label: "New Enquiry",      color: "bg-sky-100 text-sky-700 border border-sky-200" },
  UNDER_REVIEW:          { label: "Reviewing",        color: "bg-violet-100 text-violet-700 border border-violet-200" },
  AVAILABILITY_APPROVED: { label: "Available",        color: "bg-cyan-100 text-cyan-700 border border-cyan-200" },
  QUOTATION_DRAFT:       { label: "Quote Draft",      color: "bg-purple-100 text-purple-700 border border-purple-200" },
  QUOTATION_SENT:        { label: "Quote Sent",       color: "bg-blue-100 text-blue-700 border border-blue-200" },
  NEGOTIATION:           { label: "Negotiating",      color: "bg-orange-100 text-orange-700 border border-orange-200" },
  AWAITING_CONFIRMATION: { label: "Awaiting Confirm", color: "bg-yellow-100 text-yellow-700 border border-yellow-200" },
  CONFIRMED:  { label: "Confirmed",  color: "bg-emerald-100 text-emerald-700 border border-emerald-200" },
  COMPLETED:  { label: "Completed",  color: "bg-teal-100 text-teal-700 border border-teal-200" },
  CANCELLED:  { label: "Cancelled",  color: "bg-stone-100 text-stone-500 border border-stone-200" },
  REJECTED:   { label: "Rejected",   color: "bg-red-100 text-red-600 border border-red-200" },
  DRAFT:          { label: "Draft",       color: "bg-stone-100 text-stone-500 border border-stone-200" },
  SENT:           { label: "Sent",        color: "bg-blue-100 text-blue-700 border border-blue-200" },
  REVISED:        { label: "Replaced",    color: "bg-stone-100 text-stone-400 border border-stone-200" },
  EXPIRED:        { label: "Expired",     color: "bg-stone-100 text-stone-400 border border-stone-200" },
  FINALIZED:      { label: "Finalized",   color: "bg-blue-100 text-blue-700 border border-blue-200" },
  PARTIALLY_PAID: { label: "Part Paid",   color: "bg-amber-100 text-amber-700 border border-amber-200" },
  PAID:           { label: "Paid",        color: "bg-emerald-100 text-emerald-700 border border-emerald-200" },
  OVERDUE:        { label: "Overdue",     color: "bg-red-100 text-red-600 border border-red-200" },
  PENDING:  { label: "Pending",   color: "bg-amber-100 text-amber-700 border border-amber-200" },
  ACCEPTED: { label: "Accepted",  color: "bg-emerald-100 text-emerald-700 border border-emerald-200" },
  APPROVED: { label: "Approved",  color: "bg-emerald-100 text-emerald-700 border border-emerald-200" },
};

// ─── UI primitives ───────────────────────────────────────────────────────────
export function Badge({ status }: { status: string }) {
  const m = STATUS_META[status] ?? { label: status, color: "bg-stone-100 text-stone-600" };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${m.color}`}>{m.label}</span>;
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-[#c8963e]/20 bg-white/70 backdrop-blur-sm shadow-sm ${className}`}>{children}</div>;
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  // The top bar shows the section name from tablet size up, so this heading is for phones.
  return <h2 className="text-lg font-bold text-stone-900 mb-4 md:hidden">{children}</h2>;
}

export function SubTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 mb-2">
      <p className="text-xs font-semibold text-stone-500 uppercase tracking-wider">{children}</p>
      {action}
    </div>
  );
}

/** 16px text on phones (stops iOS from zooming into inputs), 14px from `sm` up. */
export const fieldCls = "w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 sm:py-2 text-base sm:text-sm text-stone-900 placeholder:text-stone-400 focus:border-[#6b0f2b] focus:outline-none focus:ring-2 focus:ring-[#6b0f2b]/10";

export function Input({ label, className = "", ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  return (
    <label className={`block space-y-1 ${className}`}>
      {label && <span className="block text-xs font-semibold text-stone-600">{label}</span>}
      <input {...props} className={fieldCls} />
    </label>
  );
}

export function Select({ label, children, className = "", ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  return (
    <label className={`block space-y-1 ${className}`}>
      {label && <span className="block text-xs font-semibold text-stone-600">{label}</span>}
      <select {...props} className={fieldCls}>{children}</select>
    </label>
  );
}

export function Textarea({ label, className = "", ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  return (
    <label className={`block space-y-1 ${className}`}>
      {label && <span className="block text-xs font-semibold text-stone-600">{label}</span>}
      <textarea {...props} rows={props.rows ?? 3} className={`${fieldCls} resize-none`} />
    </label>
  );
}

export function Btn({ variant = "primary", size = "md", children, className = "", ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" | "gold" | "subtle"; size?: "sm" | "md" }) {
  const styles = {
    primary: "bg-[#6b0f2b] text-white hover:bg-[#4a081c]",
    gold: "bg-[#c8963e] text-white hover:bg-[#b07d2e]",
    ghost: "border border-stone-200 bg-white text-stone-700 hover:bg-stone-50",
    danger: "bg-red-600 text-white hover:bg-red-700",
    subtle: "text-[#6b0f2b] hover:bg-[#6b0f2b]/5",
  };
  return (
    <button type="button" {...props} className={`inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold transition active:scale-[0.98] disabled:opacity-50 ${size === "sm" ? "min-h-9 px-3 py-1.5 text-xs" : "min-h-11 px-4 py-2 text-sm"} ${styles[variant]} ${className}`}>
      {children}
    </button>
  );
}

/** Bottom sheet on phones, centered dialog on larger screens. */
export function Modal({ children, onClose, wide = false }: { children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4 bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}
        className={`w-full ${wide ? "sm:max-w-2xl" : "sm:max-w-md"} max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl`}>
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-stone-200 sm:hidden" />
        {children}
      </div>
    </div>
  );
}

/** Horizontal, scrollable segmented control (thumb-friendly). */
export function Segmented<T extends string>({ value, onChange, options, tone = "light" }: { value: T; onChange: (v: T) => void; options: { key: T; label: string; count?: number }[]; tone?: "light" | "dark" }) {
  const on = tone === "dark" ? "bg-white text-[#6b0f2b] shadow-sm" : "bg-[#6b0f2b] text-white shadow-sm";
  const off = tone === "dark" ? "bg-white/10 text-amber-50 hover:bg-white/20" : "border border-stone-200 bg-white text-stone-600 hover:border-stone-300";
  const onCount = tone === "dark" ? "text-[#6b0f2b]/60" : "text-white/70";
  const offCount = tone === "dark" ? "text-amber-50/60" : "text-stone-400";
  return (
    <div className="-mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto no-scrollbar">
      <div className="inline-flex gap-1.5">
        {options.map((o) => (
          <button key={o.key} type="button" onClick={() => onChange(o.key)}
            aria-pressed={value === o.key}
            className={`min-h-9 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-semibold transition ${value === o.key ? on : off}`}>
            {o.label}{o.count !== undefined && <span className={`ml-1 ${value === o.key ? onCount : offCount}`}>{o.count}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Multi-date picker used for events (dates only — no times anywhere). */
export function DatesPicker({ dates, onChange }: { dates: string[]; onChange: (d: string[]) => void }) {
  return (
    <div className="space-y-2">
      <input
        type="date"
        onChange={(e) => {
          const val = e.target.value;
          if (!val) return;
          onChange(dates.includes(val) ? dates.filter((d) => d !== val) : [...dates, val].sort());
          e.target.value = "";
        }}
        className="w-full sm:w-auto rounded-xl border border-[#c8963e]/40 bg-white px-3 py-2.5 sm:py-2 text-base sm:text-sm text-stone-700 cursor-pointer focus:outline-none focus:border-[#6b0f2b]"
      />
      {dates.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {dates.map((d) => (
            <span key={d} className="inline-flex items-center gap-1.5 rounded-lg bg-[#6b0f2b]/5 border border-[#c8963e]/30 px-2.5 py-1 text-xs font-medium text-stone-800">
              {fmtDay(d)}
              <button type="button" aria-label="Remove date" onClick={() => onChange(dates.filter((x) => x !== d))} className="text-stone-400 hover:text-[#6b0f2b]">×</button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** "You already have work that day" — the artist decides. */
export function SameDayList({ items }: { items: SameDayItem[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="space-y-1.5">
      {items.map((it, i) => (
        <li key={i} className={`rounded-lg px-3 py-2 text-xs ${it.kind === "BLOCKED" ? "bg-red-50 text-red-700 border border-red-100" : "bg-amber-50 text-amber-800 border border-amber-100"}`}>
          <span className="font-semibold">{fmtDay(it.date)}</span> · {it.label}
        </li>
      ))}
    </ul>
  );
}
