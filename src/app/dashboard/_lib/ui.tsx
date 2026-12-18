"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Loader2, Search, X } from "lucide-react";
import { authFetch } from "@/lib/session";
import { useBackToClose } from "@/lib/backStack";
import { publicOrigin } from "@/lib/site";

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
  // The phone's back button closes the dialog (same as Esc) instead of leaving the app.
  useBackToClose(!!onEscape, () => escRef.current?.());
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
  | "home" | "calendar" | "clients" | "reports" | "expenses" | "subscription" | "feedback"
  | "more" | "services" | "collaborations" | "profile" | "security" | "payments" | "errors";

export interface SubscriptionInfo {
  plan: "TRIAL_30" | "MONTHLY" | "QUARTERLY_3M" | "YEARLY";
  planLabel: string;
  status: "TRIAL" | "ACTIVE" | "EXPIRED" | "CLOSED";
  startAt: string;
  endsAt: string;
  daysLeft: number;
  isExpiringSoon: boolean;
  isBlocked: boolean;
  closedReason: string | null;
}

export interface ExpenseItem {
  id: string;
  category: "TRAVEL" | "PRODUCTS_COSMETICS" | "STAFF_HELPER" | "HOTEL_ACCOMMODATION" | "OTHER";
  amount: number;
  expenseDate: string;
  description: string | null;
  createdAt: string;
  /** The client booking this cost was for (own client, or one the artist helped on). */
  bookingId?: string | null;
  booking?: { id: string; clientName: string; occasion: string | null; artistId: string; artist: { displayName: string } } | null;
}

/** A client booking an expense can be linked to. `helpingFor` = main artist's name for helper jobs. */
export interface ExpenseClientOption {
  bookingId: string;
  clientName: string;
  occasion: string | null;
  firstDate: string | null;
  helpingFor: string | null;
}

export interface Profile {
  id: string; username: string; displayName: string; bio: string | null;
  city: string | null; state: string | null; serviceAreas: string | null;
  experienceYears: number; isPublished: boolean; showPhonePublic: boolean;
  acceptingEnquiries: boolean; canInviteHelpers: boolean; canBeHelper: boolean; approval: "APPROVED" | "PENDING" | "REJECTED";
  profileImage: string | null;
  /** The artist's own order for their service groups. */
  serviceCategoryOrder?: string[];
  /** First-run setup and tour state; null dates = not done yet. */
  onboardingStep?: number; onboardedAt?: string | null; tourDoneAt?: string | null;
  /** Printed on bills so clients know where to pay. */
  upiId?: string | null; bankDetails?: string | null;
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
export interface InvoicePayment { id: string; amount: number; kind?: "ADVANCE" | "PARTIAL" | "FULL"; method: string; paymentDate: string; reference: string | null; notes?: string | null; receivedBy?: string | null; }
export interface InvoiceItem {
  id?: string; serviceName: string; artistName: string; participant: string | null; quantity: number; unitPrice: number; totalPrice: number;
  eventTitle?: string | null; eventDate?: string | null;
}
export interface InvoiceRecord {
  id: string; invoiceNumber: string; subtotal: number; grandTotal: number; amountPaid: number; balanceDue: number; discount: number; travelFee: number;
  adjustment: number; adjustmentNote: string | null; notes: string | null; dueDate?: string | null; finalizedAt: string | null;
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
  invoices: { id: string; invoiceNumber: string; grandTotal: number; amountPaid: number; status: string; createdAt?: string; payments: InvoicePayment[] }[];
}
export interface ClientBooking {
  id: string; occasion: string | null; status: string; budget: number | null; city: string | null; createdAt: string;
  clientEmail?: string | null; eventAddress?: string | null; requirements?: string | null; notes?: string | null;
  events: BookingEvent[];
  invoices: { grandTotal: number; amountPaid: number; status: string; createdAt?: string }[];
}
export interface ClientItem {
  id: string; name: string; phone: string; email: string | null; address: string | null; city: string | null; notes: string | null;
  createdAt?: string;
  bookings: ClientBooking[];
}
export interface ServiceItem { id: string; name: string; category?: string | null; createdAt?: string; price: number; pricingUnit: string; durationMinutes: number; isCustom: boolean; isActive: boolean; }
export interface CollabItem {
  id: string; status: string; assignedWork: string; agreedPay: number;
  /** Who cancelled it: MAIN, HELPER or BOOKING (null for older rows). */
  cancelledBy?: string | null;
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
/* ---------- Booking form link (the /book/<username> page clients fill in) ---------- */

/** Full link to the artist's booking form, e.g. https://site.com/book/neha. */
export function bookingFormLink(username: string) {
  const path = `/book/${username}`;
  return `${publicOrigin()}${path}`;
}
/** The message sent with the link, so the client knows what it is and what to do. */
export function bookingShareText(artistName: string, url: string) {
  return `Hi! To book ${artistName}, please open this link and fill in your event details (dates, venue and services you need):\n${url}`;
}
/** Phones: the system share sheet with the message. Elsewhere: copy the message and link. */
export async function shareBookingForm(artistName: string, url: string, showToast: (m: string) => void) {
  const text = bookingShareText(artistName, url);
  if (typeof navigator.share === "function") {
    try { await navigator.share({ title: `Book ${artistName}`, text }); return; }
    catch (err) { if ((err as Error)?.name === "AbortError") return; }
  }
  try { await navigator.clipboard.writeText(text); showToast("Booking form link copied. Paste it in a chat"); }
  catch { showToast(url); }
}
export async function copyBookingLink(url: string, showToast: (m: string) => void) {
  try { await navigator.clipboard.writeText(url); showToast("Link copied"); }
  catch { showToast(url); }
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
  TRIAL:    { label: "Free Trial", color: "bg-sky-100 text-sky-700 border border-sky-200" },
  ACTIVE:   { label: "Active",    color: "bg-emerald-100 text-emerald-700 border border-emerald-200" },
  CLOSED:   { label: "Closed",    color: "bg-red-100 text-red-700 border border-red-200" },
  OPEN:     { label: "Open",      color: "bg-sky-100 text-sky-700 border border-sky-200" },
  IN_PROGRESS: { label: "In Progress", color: "bg-amber-100 text-amber-800 border border-amber-200" },
  RESOLVED: { label: "Resolved",  color: "bg-emerald-100 text-emerald-700 border border-emerald-200" },
  WONT_FIX: { label: "Closed",    color: "bg-stone-100 text-stone-500 border border-stone-200" },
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

// ─── Form fields: one look everywhere (matches the public enquiry form) ──────
/**
 * Text field: hairline border, maroon underline on focus. The underline is drawn with an
 * inset shadow so focusing never shifts the layout. 16px text on phones (stops iOS from
 * zooming into inputs), 14px from `sm` up.
 */
/** Units a service price can be quoted in. */
export const PRICING_UNITS = ["per person", "per hand", "per figure", "per event", "per hour"];

export const fieldCls = "w-full rounded-md border border-stone-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-stone-900 placeholder:text-stone-400 outline-none! focus:outline-none! focus-visible:outline-none! focus:ring-0 transition focus:border-stone-300 focus:border-b-[#6b0f2b] focus:shadow-[inset_0_-1px_0_#6b0f2b] disabled:bg-stone-50 disabled:text-stone-500";

/** Field label: small caps above the field. */
export const labelCls = "block text-[11px] font-semibold uppercase tracking-wider text-stone-500";

/** Red star shown on required fields so users know at a glance what must be filled in. */
export function ReqStar() {
  return <span aria-hidden="true" className="text-red-600"> *</span>;
}

function LabelText({ label, required }: { label: string; required?: boolean }) {
  const hasStar = /\*\s*$/.test(label);
  const text = hasStar ? label.replace(/\s*\*\s*$/, "") : label;
  return (
    <span className={labelCls}>
      {text}
      {(hasStar || required) && <ReqStar />}
    </span>
  );
}

function FieldHint({ hint }: { hint?: React.ReactNode }) {
  return hint ? <span className="block text-xs text-stone-500">{hint}</span> : null;
}

export function Input({ label, hint, className = "", ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: React.ReactNode }) {
  return (
    <label className={`block space-y-1 ${className}`}>
      {label && <LabelText label={label} required={props.required} />}
      <input {...props} className={fieldCls} />
      <FieldHint hint={hint} />
    </label>
  );
}

/** Search box with a magnifier, same field style. */
export function SearchInput({ className = "", ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={`relative ${className}`}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" aria-hidden />
      <input type="search" {...props} className={`${fieldCls} pl-9`} />
    </div>
  );
}

interface SelectOption { value: string; label: string; disabled: boolean; group?: string }

function readOptions(children: React.ReactNode): SelectOption[] {
  const out: SelectOption[] = [];
  const add = (node: React.ReactNode, group?: string) => {
    if (!React.isValidElement(node) || node.type !== "option") return;
    const p = node.props as { value?: string | number; children?: React.ReactNode; disabled?: boolean };
    const text = React.Children.toArray(p.children).join("");
    out.push({ value: String(p.value ?? text), label: text || String(p.value ?? ""), disabled: !!p.disabled, group });
  };
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    if (child.type === "optgroup") {
      const gp = child.props as { label?: string; children?: React.ReactNode };
      React.Children.forEach(gp.children, (sub) => add(sub, gp.label));
    } else if (child.type === React.Fragment) {
      React.Children.forEach((child.props as { children?: React.ReactNode }).children, (sub) => add(sub));
    } else {
      add(child);
    }
  });
  return out;
}

const MENU_MAX = 288;

/**
 * Dropdown used everywhere instead of the browser's own. Takes the same children as a
 * native <select> (<option>, <optgroup>), shows group headings, works with the keyboard
 * (arrows, Enter, Esc, type a letter), and opens upward when there's no room below.
 * `triggerClassName` restyles the closed box (e.g. a status pill); the menu stays the same.
 */
export function Select({
  label, hint, placeholder, children, className = "", triggerClassName, value, onChange, disabled, ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string; hint?: React.ReactNode; placeholder?: string; triggerClassName?: string }) {
  const [open, setOpen] = useState(false);
  useBackToClose(open, () => setOpen(false));
  const [active, setActive] = useState(-1);
  const [pos, setPos] = useState<React.CSSProperties | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const baseId = useId();
  const options = readOptions(children);
  const current = String(value ?? "");
  const selectedIndex = options.findIndex((o) => o.value === current);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : null;
  const shown = selected?.label ?? placeholder ?? options[0]?.label ?? "Select…";
  const isPlaceholder = !selected && !!placeholder;

  useEffect(() => {
    if (!open) return;
    const place = () => {
      const b = btnRef.current;
      if (!b) return;
      const r = b.getBoundingClientRect();
      const width = Math.min(Math.max(r.width, 176), window.innerWidth - 16);
      const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
      const below = window.innerHeight - r.bottom - 12;
      const above = r.top - 12;
      const up = below < Math.min(MENU_MAX, options.length * 40 + 16) && above > below;
      setPos(up
        ? { position: "fixed", left, width, bottom: window.innerHeight - r.top + 4, maxHeight: Math.min(MENU_MAX, above) }
        : { position: "fixed", left, width, top: r.bottom + 4, maxHeight: Math.min(MENU_MAX, Math.max(below, 160)) });
    };
    place();
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open, options.length]);

  // Keep the highlighted option in view while using the keyboard.
  useEffect(() => {
    if (open && active >= 0) document.getElementById(`${baseId}-opt-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, baseId]);

  function openMenu() {
    if (disabled) return;
    setActive(selectedIndex >= 0 ? selectedIndex : options.findIndex((o) => !o.disabled));
    setOpen(true);
  }

  function pick(i: number) {
    const o = options[i];
    if (!o || o.disabled) return;
    setOpen(false);
    btnRef.current?.focus();
    onChange?.({ target: { value: o.value }, currentTarget: { value: o.value } } as React.ChangeEvent<HTMLSelectElement>);
  }

  function step(from: number, dir: 1 | -1) {
    for (let i = from + dir; i >= 0 && i < options.length; i += dir) if (!options[i].disabled) return i;
    return from;
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); openMenu(); }
      return;
    }
    if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
    else if (e.key === "Tab") setOpen(false);
    else if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => step(a, 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => step(a, -1)); }
    else if (e.key === "Home") { e.preventDefault(); setActive(step(-1, 1)); }
    else if (e.key === "End") { e.preventDefault(); setActive(step(options.length, -1)); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(active); }
    else if (e.key.length === 1) {
      // Type-ahead: jump to the first option starting with what was typed.
      const now = e.timeStamp;
      typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : "") + e.key.toLowerCase(), at: now };
      const hit = options.findIndex((o) => !o.disabled && o.label.toLowerCase().replace(/^\+\s*/, "").startsWith(typed.current.text));
      if (hit >= 0) setActive(hit);
    }
  }

  const listId = `${baseId}-list`;
  const menu = open && pos && typeof document !== "undefined"
    ? createPortal(
        <div ref={menuRef} id={listId} role="listbox" aria-label={label ?? props["aria-label"]} style={pos}
          className="z-[9999] overflow-y-auto overscroll-contain rounded-xl border border-stone-200 bg-white py-1 shadow-xl">
          {options.map((o, i) => {
            const heading = o.group && o.group !== options[i - 1]?.group ? o.group : null;
            const isSel = i === selectedIndex;
            return (
              <React.Fragment key={`${o.group ?? ""}:${o.value}:${i}`}>
                {heading && (
                  <div role="presentation" className={`px-3.5 pb-1 pt-2.5 text-[11px] font-semibold uppercase tracking-wider text-stone-400 ${i > 0 ? "mt-1 border-t border-stone-100" : ""}`}>
                    {heading}
                  </div>
                )}
                <div id={`${baseId}-opt-${i}`} role="option" aria-selected={isSel} aria-disabled={o.disabled || undefined}
                  onPointerEnter={() => !o.disabled && setActive(i)}
                  onClick={() => pick(i)}
                  className={`flex min-h-10 cursor-pointer items-center justify-between gap-2 px-3.5 py-2 text-sm transition-colors ${
                    o.disabled ? "cursor-default text-stone-300"
                      : isSel ? "bg-[#6b0f2b]/10 font-semibold text-[#6b0f2b]"
                      : i === active ? "bg-stone-50 text-[#6b0f2b]"
                      : "text-stone-700"
                  }`}>
                  <span className="min-w-0 break-words">{o.label}</span>
                  {isSel && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />}
                </div>
              </React.Fragment>
            );
          })}
        </div>,
        document.body,
      )
    : null;

  return (
    <div className={`relative block space-y-1 ${className}`}>
      {label && (
        <span id={`${baseId}-label`} className={labelCls}>
          {label.replace(/\s*\*\s*$/, "")}
          {(/\*\s*$/.test(label) || props.required) && <ReqStar />}
        </span>
      )}
      <button
        ref={btnRef}
        type="button"
        id={props.id}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onKeyDown}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? `${baseId}-opt-${active}` : undefined}
        aria-labelledby={label ? `${baseId}-label ${baseId}-value` : undefined}
        aria-label={label ? undefined : props["aria-label"]}
        className={triggerClassName ?? `${fieldCls} flex items-center justify-between gap-2 text-left disabled:cursor-not-allowed`}
      >
        <span id={`${baseId}-value`} className={`truncate ${isPlaceholder ? "text-stone-400" : ""}`}>{shown}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 opacity-60 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {/* Keeps native form behaviour (required check, name) that a <button> trigger can't give. */}
      {(props.required || props.name) && (
        <input tabIndex={-1} aria-hidden name={props.name} required={props.required} value={current} onChange={() => {}}
          onFocus={() => btnRef.current?.focus()}
          className="pointer-events-none absolute bottom-0 left-4 h-px w-px opacity-0" />
      )}
      <FieldHint hint={hint} />
      {menu}
    </div>
  );
}

export function Textarea({ label, hint, className = "", ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; hint?: React.ReactNode }) {
  return (
    <label className={`block space-y-1 ${className}`}>
      {label && <LabelText label={label} required={props.required} />}
      <textarea {...props} rows={props.rows ?? 3} className={`${fieldCls} resize-none`} />
      <FieldHint hint={hint} />
    </label>
  );
}

/** On/off switch (a real, keyboard-friendly control) with a title and a short explanation. */
export function Switch({ checked, onChange, label, description, disabled }: {
  checked: boolean; onChange: (next: boolean) => void; label: string; description?: string; disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-1">
      <div className="min-w-0">
        <p id={`${id}-l`} className="text-sm font-semibold text-stone-900">{label}</p>
        {description && <p id={`${id}-d`} className="mt-0.5 text-xs text-stone-500">{description}</p>}
      </div>
      <button type="button" role="switch" aria-checked={checked} aria-labelledby={`${id}-l`} aria-describedby={description ? `${id}-d` : undefined}
        disabled={disabled} onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${checked ? "bg-[#6b0f2b]" : "bg-stone-300"}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-6" : "left-1"}`} />
      </button>
    </div>
  );
}

/** Prevents an async action (button tap or form submit) from firing twice while in flight. */
export function useSingleFlight() {
  const activeRef = useRef(new Set<string>());
  const [busyKey, setBusyKey] = useState<string | null>(null);
  async function runOnce<T>(key: string, fn: () => Promise<T>): Promise<T | undefined> {
    if (activeRef.current.has(key)) return undefined;
    activeRef.current.add(key);
    setBusyKey(key);
    try { return await fn(); }
    finally {
      activeRef.current.delete(key);
      setBusyKey((cur) => (cur === key ? null : cur));
    }
  }
  return { busyKey, isBusy: (key: string) => busyKey === key || activeRef.current.has(key), runOnce };
}

export function Btn({ variant = "primary", size = "md", children, className = "", onClick, disabled, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" | "gold" | "subtle"; size?: "sm" | "md" }) {
  const [pending, setPending] = useState(false);
  const busyRef = useRef(false);

  function handleClick(e: React.MouseEvent<HTMLButtonElement>) {
    if (!onClick) return;
    if (busyRef.current || disabled || pending) { e.preventDefault(); return; }
    const out = onClick(e) as unknown;
    if (out && typeof (out as Promise<unknown>).then === "function") {
      busyRef.current = true;
      setPending(true);
      Promise.resolve(out).finally(() => {
        busyRef.current = false;
        setPending(false);
      });
    }
  }

  const styles = {
    primary: "bg-[#6b0f2b] text-white hover:bg-[#4a081c]",
    gold: "bg-[#c8963e] text-white hover:bg-[#b07d2e]",
    ghost: "border border-stone-200 bg-white text-stone-700 hover:bg-stone-50",
    danger: "bg-red-600 text-white hover:bg-red-700",
    subtle: "text-[#6b0f2b] hover:bg-[#6b0f2b]/5",
  };
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      onClick={handleClick}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold transition active:scale-[0.97] disabled:pointer-events-none disabled:opacity-55 ${size === "sm" ? "min-h-9 px-3 py-1.5 text-xs" : "min-h-11 px-4 py-2 text-sm"} ${styles[variant]} ${className}`}
    >
      {pending && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

/** Bottom sheet on phones, centered dialog on larger screens. */
export function Modal({ children, onClose, wide = false, label }: { children: React.ReactNode; onClose: () => void; wide?: boolean; label?: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const close = () => { if (confirmDiscard()) onClose(); };
  useDialogFocus(boxRef, close);
  // Rendered into <body> so no screen's own layer (an animation or transform on a tab)
  // can trap it under the bottom bar or the header.
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4 bg-black/40 backdrop-blur-sm" onClick={close}>
      {/* Frame: rounded corners, and the close button pinned to the top-right corner.
          Only the inner area scrolls, so the button never moves and never adds space.
          A full-width header inside (e.g. "New booking") sits flush with the top
          by using -mx-5 -mt-5 against the inner padding. */}
      <div ref={boxRef} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} onClick={(e) => e.stopPropagation()}
        className={`relative flex w-full ${wide ? "sm:max-w-2xl" : "sm:max-w-md"} max-h-[90dvh] flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl outline-none sm:rounded-2xl`}>
        <button type="button" onClick={close} aria-label="Close" title="Close"
          className="absolute right-2.5 top-2.5 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-white text-stone-600 shadow-sm ring-1 ring-black/5 transition hover:text-stone-900">
          <X className="h-5 w-5" />
        </button>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
          {children}
        </div>
      </div>
    </div>,
    document.body,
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
            <span key={d} className="inline-flex items-center gap-0.5 rounded-lg bg-[#6b0f2b]/5 border border-[#c8963e]/30 py-0.5 pl-2.5 pr-0.5 text-xs font-medium text-stone-800">
              {fmtDay(d)}
              <button type="button" aria-label={`Remove ${fmtDay(d)}`} onClick={() => onChange(dates.filter((x) => x !== d))}
                className="flex h-8 w-8 items-center justify-center rounded-full text-stone-400 hover:bg-white hover:text-red-600">
                <X className="h-3.5 w-3.5" />
              </button>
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
