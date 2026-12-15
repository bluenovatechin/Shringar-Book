"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { authFetch } from "@/lib/session";

// ─── Unsaved-changes guard ────────────────────────────────────────────────────
// A form with typed-but-unsaved input registers itself here. Closing a sheet
// or modal (or leaving the page) then asks before throwing the typing away.
const dirtyForms = new Set<string>();

/** Mark this form as having unsaved input while `dirty` is true. */
export function useUnsavedGuard(dirty: boolean) {
  const id = useId();
  useEffect(() => {
    if (!dirty) return;
    dirtyForms.add(id);
    const onBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => { dirtyForms.delete(id); window.removeEventListener("beforeunload", onBeforeUnload); };
  }, [dirty, id]);
}

/** True when it's OK to close: nothing unsaved, or the user agreed to discard. */
export function confirmDiscard(message = "Discard what you've typed? It hasn't been saved."): boolean {
  return dirtyForms.size === 0 || window.confirm(message);
}

// Open dialogs, newest last — Esc and Tab-trapping only act on the top one.
const dialogStack: HTMLElement[] = [];

/** Keep Tab focus inside a dialog, focus it on open, Esc closes it, focus returns on close. */
export function useDialogFocus(ref: React.RefObject<HTMLElement | null>, onEscape?: () => void) {
  const escRef = useRef(onEscape);
  useEffect(() => { escRef.current = onEscape; });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    dialogStack.push(el);
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const focusables = () =>
      [...el.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
        .filter((n) => n.offsetParent !== null);
    // Focus the dialog itself (not its first field), so the phone keyboard doesn't pop up uninvited.
    if (!el.contains(document.activeElement)) el.focus({ preventScroll: true });
    // Listen on the whole page: after a tap outside, focus may no longer be inside the dialog.
    const onKey = (e: KeyboardEvent) => {
      if (dialogStack[dialogStack.length - 1] !== el) return;
      if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); escRef.current?.(); return; }
      if (e.key !== "Tab") return;
      const list = focusables();
      if (!list.length) return;
      const first = list[0], last = list[list.length - 1];
      if (!el.contains(document.activeElement)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      const i = dialogStack.lastIndexOf(el);
      if (i >= 0) dialogStack.splice(i, 1);
      previouslyFocused?.focus?.({ preventScroll: true });
    };
  }, [ref]);
}

// ─── Types ────────────────────────────────────────────────────────────────────
export type NavSection =
  | "home" | "calendar" | "clients" | "more"
  | "services" | "collaborations" | "billing" | "profile" | "errors";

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
export interface ServiceItem { id: string; name: string; category?: string | null; price: number; pricingUnit: string; durationMinutes: number; isCustom: boolean; isActive: boolean; }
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

const OFFLINE_MSG = "You're offline. Check your internet and try again.";
const RETRY_DELAYS_MS = [700, 2000];
const inflight = new Map<string, Promise<ApiResult<unknown>>>();
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function apiOnce<T>(url: string, method: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await authFetch(url, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30_000), // never spin forever on a dead connection
    });
    const text = await res.text();
    let data: (T & { error?: string }) | null = null;
    try { data = text.trim() ? JSON.parse(text) : null; } catch { data = null; }
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    const timedOut = err instanceof DOMException && (err.name === "TimeoutError" || err.name === "AbortError");
    const msg = typeof navigator !== "undefined" && !navigator.onLine ? OFFLINE_MSG
      : timedOut ? "The server took too long to answer. Please try again." : "Network error. Check your connection.";
    return { ok: false, status: 0, data: { error: msg } as T & { error?: string } };
  }
}

/**
 * Authenticated JSON request for this tab's account.
 * - Loads (GET) retry twice on a dropped connection or a busy server, and
 *   identical loads running at the same moment share one request.
 * - Saves are sent exactly once (a retry could save twice).
 */
export async function api<T = Record<string, unknown>>(url: string, method = "GET", body?: unknown): Promise<ApiResult<T>> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { ok: false, status: 0, data: { error: OFFLINE_MSG } as T & { error?: string } };
  }
  if (method !== "GET") return apiOnce<T>(url, method, body);

  const existing = inflight.get(url);
  if (existing) return existing as Promise<ApiResult<T>>;
  const run = (async () => {
    let r = await apiOnce<T>(url, "GET");
    for (const delay of RETRY_DELAYS_MS) {
      const transient = r.status === 0 || r.status === 502 || r.status === 503 || r.status === 504;
      if (!transient || (typeof navigator !== "undefined" && !navigator.onLine)) break;
      await wait(delay);
      r = await apiOnce<T>(url, "GET");
    }
    return r;
  })();
  inflight.set(url, run as Promise<ApiResult<unknown>>);
  try { return await run; } finally { inflight.delete(url); }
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
export const fieldCls = "w-full rounded-md border border-stone-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-stone-900 placeholder:text-stone-400 outline-none! focus:outline-none! focus-visible:outline-none! focus:ring-0 transition focus:border-stone-300 focus:border-b-2 focus:border-b-[#6b0f2b]";

export function Input({ label, className = "", ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  return (
    <label className={`block space-y-1 ${className}`}>
      {label && <span className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500">{label}</span>}
      <input {...props} className={fieldCls} />
    </label>
  );
}

export function Select({ label, children, className = "", value, onChange, disabled, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<{ top: number; left: number; width: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const updatePos = () => {
      if (!btnRef.current) return;
      const r = btnRef.current.getBoundingClientRect();
      setRect({ top: r.bottom + 4, left: r.left, width: r.width });
    };
    updatePos();
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (wrapRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    window.addEventListener("scroll", updatePos, true);
    window.addEventListener("resize", updatePos);
    document.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("scroll", updatePos, true);
      window.removeEventListener("resize", updatePos);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  const options: { value: string; label: string }[] = [];
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    if (child.type === "option") {
      const p = child.props as { value?: string; children?: React.ReactNode };
      options.push({ value: String(p.value ?? p.children ?? ""), label: String(p.children ?? p.value ?? "") });
    } else if (child.type === "optgroup") {
      const gp = child.props as { children?: React.ReactNode };
      React.Children.forEach(gp.children, (sub) => {
        if (React.isValidElement(sub) && sub.type === "option") {
          const p = sub.props as { value?: string; children?: React.ReactNode };
          options.push({ value: String(p.value ?? p.children ?? ""), label: String(p.children ?? p.value ?? "") });
        }
      });
    }
  });

  const selected = options.find((o) => o.value === String(value ?? "")) ?? options[0];

  function pick(val: string) {
    setOpen(false);
    onChange?.({ target: { value: val } } as React.ChangeEvent<HTMLSelectElement>);
  }

  const menu = open && rect && typeof document !== "undefined"
    ? createPortal(
        <div
          ref={menuRef}
          style={{ position: "fixed", top: rect.top, left: rect.left, width: rect.width }}
          className="z-[9999] max-h-60 overflow-y-auto rounded-xl border border-stone-200 bg-white py-1 shadow-xl"
        >
          {options.map((opt) => {
            const active = opt.value === String(value ?? "");
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => pick(opt.value)}
                className={`flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-sm transition ${
                  active
                    ? "bg-[#6b0f2b]/10 font-semibold text-[#6b0f2b]"
                    : "text-stone-700 hover:bg-stone-50 hover:text-[#6b0f2b]"
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#6b0f2b]" />}
              </button>
            );
          })}
        </div>,
        document.body
      )
    : null;

  return (
    <div ref={wrapRef} className={`relative block space-y-1 ${className}`}>
      {label && <span className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500">{label}</span>}
      <button
        ref={btnRef}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={props["aria-label"] ?? label}
        className={`${fieldCls} flex items-center justify-between gap-2 text-left`}
      >
        <span className="truncate">{selected?.label ?? "Select..."}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-stone-400 transition-transform ${open ? "rotate-180 text-[#6b0f2b]" : ""}`} />
      </button>
      {menu}
    </div>
  );
}

export function Textarea({ label, className = "", ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  return (
    <label className={`block space-y-1 ${className}`}>
      {label && <span className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500">{label}</span>}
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
export function Modal({ children, onClose, wide = false, label }: { children: React.ReactNode; onClose: () => void; wide?: boolean; label?: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const close = () => { if (confirmDiscard()) onClose(); };
  useDialogFocus(boxRef, close);
  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4 bg-black/40 backdrop-blur-sm" onClick={close}>
      <div ref={boxRef} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} onClick={(e) => e.stopPropagation()}
        className={`w-full ${wide ? "sm:max-w-2xl" : "sm:max-w-md"} max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl outline-none`}>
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
