"use client";
import { useEffect, useState, useCallback, Suspense } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Sparkles, LogOut, Home, Calendar, Users, IndianRupee, Briefcase,
  MessageCircle, UserCog, Bell, ChevronLeft, ChevronRight, Plus,
  Copy, Check, Eye, EyeOff, ExternalLink, X, ChevronDown, ChevronUp,
  CheckCircle2, Clock, XCircle, Send, FileText, Phone, MapPin,
  Trash2, Edit3, AlertCircle, TrendingUp, Link2,
} from "lucide-react";
import { buildWhatsAppShareUrl, formatWhatsAppBillMessage } from "@/lib/whatsapp";
import { INDIAN_WEDDING_SERVICE_CATALOG, OCCASION_OPTIONS, getCatalogCategory, CATEGORY_ORDER } from "@/lib/serviceCatalog";
import { getOrCreateTabSlot, clearSlotToken, withSlotAuth } from "@/lib/session";

type NavSection =
  | "overview" | "bookings" | "clients" | "calendar"
  | "services" | "collaborations" | "billing" | "profile" | "admin";

// ─── types ───────────────────────────────────────────────────────────────────
interface Profile {
  id: string; username: string; displayName: string; bio: string | null;
  city: string | null; state: string | null; serviceAreas: string | null;
  experienceYears: number; isPublished: boolean; showPhonePublic: boolean;
  profileImage: string | null;
  user: { email: string; phone: string; fullName: string; role: string };
}
interface BookingEvent {
  id: string; title: string; eventDate: string; startTime: string; endTime: string; venue: string | null;
}
interface QuotationItem { serviceName: string; participant: string | null; quantity: number; unitPrice: number; totalPrice: number; }
interface Quotation { id: string; version: number; totalAmount: number; discount: number; travelFee: number; advance: number; status: string; notes: string | null; items: QuotationItem[]; createdAt: string; }
interface InvoicePayment { id: string; amount: number; method: string; paymentDate: string; reference: string | null; }
interface InvoiceItem { serviceName: string; artistName: string; participant: string | null; quantity: number; unitPrice: number; totalPrice: number; }
interface InvoiceRecord { id: string; invoiceNumber: string; grandTotal: number; amountPaid: number; balanceDue: number; discount: number; travelFee: number; status: string; createdAt: string; booking: { clientName: string; clientPhone: string; occasion: string | null; city: string | null }; items: InvoiceItem[]; payments: InvoicePayment[]; }
interface BookingItem {
  id: string; clientName: string; clientPhone: string; clientEmail: string | null;
  occasion: string | null; city: string | null; requirements: string | null;
  notes: string | null; status: string; createdAt: string;
  events: BookingEvent[];
  quotations: Quotation[];
  invoices: InvoiceRecord[];
}
interface ClientItem { id: string; name: string; phone: string; email: string | null; city: string | null; notes: string | null; bookings: { id: string; occasion: string | null; status: string }[]; }
interface ServiceItem { id: string; name: string; price: number; pricingUnit: string; durationMinutes: number; isCustom: boolean; isActive: boolean; }
interface CollabItem { id: string; status: string; assignedWork: string; agreedPay: number; event: { id: string; title: string; eventDate: string; startTime: string; endTime: string; mainArtist?: { displayName: string; username: string }; booking?: { occasion: string | null; city: string | null; clientName: string } | null; }; helper?: { displayName: string; username: string }; }
interface AvailBlock { id: string; blockDate: string; startTime: string | null; endTime: string | null; reason: string | null; }
interface CalEvent { id: string; title: string; eventDate: string; startTime: string; endTime: string; booking: { clientName: string; occasion: string | null; status: string }; helperInvitations: { status: string }[]; }
interface Notification { id: string; title: string; message: string; isRead: boolean; createdAt: string; }

// --- helpers ------------------------------------------------------------------
const STATUS_META: Record<string, { label: string; color: string }> = {
  // Enquiry funnel — each step gets a visually distinct color
  NEW_ENQUIRY:            { label: "New Enquiry",      color: "bg-sky-100 text-sky-700 border border-sky-200" },
  UNDER_REVIEW:           { label: "Reviewing",        color: "bg-violet-100 text-violet-700 border border-violet-200" },
  AVAILABILITY_APPROVED:  { label: "Available",        color: "bg-cyan-100 text-cyan-700 border border-cyan-200" },
  QUOTATION_DRAFT:        { label: "Quote Draft",      color: "bg-purple-100 text-purple-700 border border-purple-200" },
  QUOTATION_SENT:         { label: "Quote Sent",       color: "bg-blue-100 text-blue-700 border border-blue-200" },
  NEGOTIATION:            { label: "Negotiating",      color: "bg-orange-100 text-orange-700 border border-orange-200" },
  AWAITING_CONFIRMATION:  { label: "Awaiting Confirm", color: "bg-yellow-100 text-yellow-700 border border-yellow-200" },
  // Confirmed / active
  CONFIRMED:  { label: "Confirmed",  color: "bg-emerald-100 text-emerald-700 border border-emerald-200" },
  COMPLETED:  { label: "Completed",  color: "bg-teal-100 text-teal-700 border border-teal-200" },
  // Ended
  CANCELLED:  { label: "Cancelled",  color: "bg-stone-100 text-stone-500 border border-stone-200" },
  REJECTED:   { label: "Rejected",   color: "bg-red-100 text-red-600 border border-red-200" },
  // Billing
  DRAFT:          { label: "Draft",       color: "bg-stone-100 text-stone-500 border border-stone-200" },
  FINALIZED:      { label: "Finalized",   color: "bg-blue-100 text-blue-700 border border-blue-200" },
  PARTIALLY_PAID: { label: "Part Paid",   color: "bg-amber-100 text-amber-700 border border-amber-200" },
  PAID:           { label: "Paid",        color: "bg-emerald-100 text-emerald-700 border border-emerald-200" },
  OVERDUE:        { label: "Overdue",     color: "bg-red-100 text-red-600 border border-red-200" },
  // Helper invitations
  PENDING:  { label: "Pending",   color: "bg-amber-100 text-amber-700 border border-amber-200" },
  ACCEPTED: { label: "Accepted",  color: "bg-emerald-100 text-emerald-700 border border-emerald-200" },
};

function Badge({ status }: { status: string }) {
  const m = STATUS_META[status] ?? { label: status, color: "bg-stone-100 text-stone-600" };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${m.color}`}>{m.label}</span>;
}

function fmt(d: string | Date) {
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}
function fmtMoney(n: number) {
  return "\u20B9" + n.toLocaleString("en-IN");
}


/** Fetch with automatic slot token injection */
async function sf(slot: string | null, url: string, options: RequestInit = {}): Promise<Response> {
  const token = slot && typeof window !== "undefined" ? localStorage.getItem(`bma_token_${slot}`) : null;
  const h: Record<string, string> = { ...(options.headers as Record<string, string> ?? {}) };
  if (token) h["Authorization"] = `Bearer ${token}`;
  return fetch(url, { ...options, headers: h });
}

/** Safely parse JSON — returns null on empty body or parse error */
async function safeJson<T = Record<string, unknown>>(res: Response): Promise<T | null> {
  try { const t = await res.text(); return t.trim() ? (JSON.parse(t) as T) : null; } catch { return null; }
}
function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-[#c8963e]/20 bg-white/70 backdrop-blur-sm shadow-sm ${className}`}>
      {children}
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="text-lg font-bold text-stone-900 mb-4">{children}</h2>;
}

function Input({ label, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  return (
    <div className="space-y-1">
      {label && <label className="block text-xs font-semibold text-stone-600">{label}</label>}
      <input {...props} className={`w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-[#6b0f2b] focus:outline-none focus:ring-2 focus:ring-[#6b0f2b]/10 ${props.className ?? ""}`} />
    </div>
  );
}

function Select({ label, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  return (
    <div className="space-y-1">
      {label && <label className="block text-xs font-semibold text-stone-600">{label}</label>}
      <select {...props} className={`w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 focus:border-[#6b0f2b] focus:outline-none focus:ring-2 focus:ring-[#6b0f2b]/10 ${props.className ?? ""}`}>
        {children}
      </select>
    </div>
  );
}

function Btn({ variant = "primary", children, className = "", ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" | "gold" }) {
  const styles = {
    primary: "bg-[#6b0f2b] text-white hover:bg-[#4a081c]",
    gold: "bg-[#c8963e] text-white hover:bg-[#b07d2e]",
    ghost: "border border-stone-200 bg-white text-stone-700 hover:bg-stone-50",
    danger: "bg-red-600 text-white hover:bg-red-700",
  };
  return (
    <button {...props} className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition disabled:opacity-50 ${styles[variant]} ${className}`}>
      {children}
    </button>
  );
}

function Textarea({ label, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  return (
    <div className="space-y-1">
      {label && <label className="block text-xs font-semibold text-stone-600">{label}</label>}
      <textarea {...props} rows={props.rows ?? 3} className={`w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-[#6b0f2b] focus:outline-none focus:ring-2 focus:ring-[#6b0f2b]/10 resize-none ${props.className ?? ""}`} />
    </div>
  );
}

// --- Main Component -----------------------------------------------------------
function ArtistDashboardInner() {
  const router = useRouter();
  const [nav, setNav] = useState<NavSection>("overview");
  // Each tab gets its own sessionStorage slot — no URL params needed
  const [slot, setSlot] = useState<string | null>(null);
  useEffect(() => { setSlot(getOrCreateTabSlot()); }, []);
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [collabs, setCollabs] = useState<{ receivedInvites: CollabItem[]; sentInvites: CollabItem[] }>({ receivedInvites: [], sentInvites: [] });
  const [calBlocks, setCalBlocks] = useState<AvailBlock[]>([]);
  const [calEvents, setCalEvents] = useState<CalEvent[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [copied, setCopied] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [calMonth, setCalMonth] = useState<Date | null>(null);
  useEffect(() => {
    const n = new Date();
    setCalMonth(new Date(n.getFullYear(), n.getMonth(), 1));
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  }, []);

  async function loadAll(silent = false) {
    if (!silent) setLoading(true);
    if (slot === null) return; // wait for tab slot to init from sessionStorage
    try {
      const loginUrl = "/login";
      const meRes = await fetch("/api/auth/me", withSlotAuth(slot));
      if (meRes.status === 401 || meRes.status === 404) { router.push(loginUrl); return; }
      if (!meRes.ok) { router.push(loginUrl); return; }
      const meData = await meRes.json();
      if (!meData.profile) { router.push(loginUrl); return; }
      setProfile(meData.profile);
      const [bRes, cRes, sRes, iRes, colRes, notifRes] = await Promise.all([
        fetch("/api/bookings", withSlotAuth(slot)),
        fetch("/api/clients", withSlotAuth(slot)),
        fetch("/api/services", withSlotAuth(slot)),
        fetch("/api/invoices", withSlotAuth(slot)),
        fetch("/api/collaborations", withSlotAuth(slot)),
        fetch("/api/notifications", withSlotAuth(slot)),
      ]);
      if (bRes.ok) setBookings((await bRes.json()).bookings ?? []);
      if (cRes.ok) setClients((await cRes.json()).clients ?? []);
      if (sRes.ok) setServices((await sRes.json()).services ?? []);
      if (iRes.ok) setInvoices((await iRes.json()).invoices ?? []);
      if (colRes.ok) setCollabs(await colRes.json());
      if (notifRes.ok) setNotifications((await notifRes.json()).notifications ?? []);
    } finally { setLoading(false); }
  }
  async function loadCalendar(month: Date) {
    const res = await fetch(`/api/availability?year=${month.getFullYear()}&month=${month.getMonth() + 1}`, withSlotAuth(slot));
    if (res.ok) { const d = await safeJson<{blocks: AvailBlock[]; events: CalEvent[]}>(res); if (d) { setCalBlocks(d.blocks ?? []); setCalEvents(d.events ?? []); } }
  }

  // Initial load — wait for slot to be assigned from sessionStorage
  useEffect(() => { if (slot !== null) loadAll(); }, [slot]);

  // Calendar refresh when switching to calendar tab or month changes
  useEffect(() => { if (nav === "calendar" && calMonth) loadCalendar(calMonth); }, [nav, calMonth]);

  // Real-time: poll every 30 seconds for new data (new enquiries, invitations, etc.)
  useEffect(() => {
    if (slot === null) return;
    const id = setInterval(() => loadAll(true), 30000);
    return () => clearInterval(id);
  }, [slot]);

  // Real-time: refresh immediately when the user returns to this tab
  useEffect(() => {
    if (slot === null) return;
    function onFocus() { loadAll(true); }
    window.addEventListener("visibilitychange", onFocus);
    return () => window.removeEventListener("visibilitychange", onFocus);
  }, [slot]);
  if (loading || !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-shringar-pattern">
        <div className="text-center space-y-3">
          <Sparkles className="h-10 w-10 text-[#c8963e] mx-auto animate-pulse" />
          <p className="text-stone-500 text-sm">Loading your CRM...</p>
        </div>
      </div>
    );
  }

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const bookingUrl = typeof window !== "undefined" ? `${window.location.origin}/book/${profile.username}` : `/book/${profile.username}`;
  const confirmedBookings = bookings.filter((b) => b.status === "CONFIRMED");
  const newEnquiries = bookings.filter((b) => b.status === "NEW_ENQUIRY");
  const totalRevenue = invoices.reduce((s, i) => s + i.grandTotal, 0);
  const totalCollected = invoices.reduce((s, i) => s + i.amountPaid, 0);
  const pendingHelperInvites = collabs.receivedInvites.filter((c) => c.status === "PENDING");

  return (
    <div className="min-h-screen bg-shringar-pattern text-[#2a181d]">
      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-2xl bg-[#6b0f2b] px-5 py-3 text-sm font-semibold text-white shadow-xl">
          {toast}
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#c8963e]/30 bg-[#6b0f2b]/95 backdrop-blur-md text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-2 font-bold text-amber-100">
            <Sparkles className="h-5 w-5 text-[#c8963e]" />
            <span className="hidden sm:inline">Shringar Book</span>
          </Link>
          <nav className="hidden md:flex items-center gap-1">
            {([["overview","Overview",Home],["bookings","Bookings",Calendar],["clients","Clients",Users],["calendar","Calendar",Calendar],["services","Services",Briefcase],["collaborations","Helpers",Users],["billing","Billing",IndianRupee],["profile","Profile",UserCog]] as const).map(([k,label,Icon])=>(
              <button key={k} onClick={() => setNav(k as NavSection)}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${nav===k ? "bg-white/20 text-white" : "text-amber-100/70 hover:bg-white/10 hover:text-white"}`}>
                <Icon className="h-3.5 w-3.5" />{label}
              </button>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline text-xs text-amber-100/70">@{profile.username}</span>
            <div className="relative">
              <button onClick={() => { setShowNotifs(!showNotifs); if (!showNotifs && unreadCount > 0) fetch("/api/notifications", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ markAllRead: true }) }).then(() => setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })))); }}
                className="relative rounded-xl p-2 hover:bg-white/10">
                <Bell className="h-4 w-4 text-amber-100" />
                {unreadCount > 0 && <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-red-500 text-xs font-bold text-white flex items-center justify-center">{unreadCount}</span>}
              </button>
              {showNotifs && (
                <div className="absolute right-0 top-10 w-80 rounded-2xl border border-stone-200 bg-white shadow-xl z-50">
                  <div className="p-3 border-b border-stone-100 flex items-center justify-between">
                    <span className="text-sm font-bold text-stone-900">Notifications</span>
                    <button onClick={() => setShowNotifs(false)}><X className="h-4 w-4 text-stone-400" /></button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-stone-50">
                    {notifications.length === 0 ? <p className="p-4 text-xs text-stone-400 text-center">All caught up!</p> : notifications.map((n) => (
                      <div key={n.id} className={`px-4 py-3 ${!n.isRead ? "bg-amber-50" : ""}`}>
                        <p className="text-xs font-semibold text-stone-800">{n.title}</p>
                        <p className="text-xs text-stone-500 mt-0.5">{n.message}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <button onClick={async () => { await fetch("/api/auth/logout", withSlotAuth(slot, { method: "POST" })); if (slot) clearSlotToken(slot); router.push("/login"); }}
              className="flex items-center gap-1.5 rounded-xl border border-white/20 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-white/10">
              <LogOut className="h-3.5 w-3.5" />Logout
            </button>
          </div>
        </div>
        {/* Mobile nav */}
        <div className="flex overflow-x-auto gap-1 px-4 pb-2 md:hidden">
          {([["overview","Home",Home],["bookings","Bookings",Calendar],["clients","Clients",Users],["services","Services",Briefcase],["collaborations","Helpers",Users],["billing","Billing",IndianRupee],["calendar","Calendar",Calendar],["profile","Profile",UserCog]] as const).map(([k,label,Icon])=>(
            <button key={k} onClick={()=>setNav(k as NavSection)}
              className={`flex-shrink-0 flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${nav===k?"bg-white/20 text-white":"text-amber-100/60 hover:bg-white/10"}`}>
              <Icon className="h-3.5 w-3.5"/>{label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 space-y-6">
        {/* -- OVERVIEW ------------------------------------------- */}
        {nav === "overview" && <OverviewTab profile={profile} bookings={bookings} invoices={invoices} collabs={collabs} pendingHelperInvites={pendingHelperInvites} newEnquiries={newEnquiries} confirmedBookings={confirmedBookings} totalRevenue={totalRevenue} totalCollected={totalCollected} bookingUrl={bookingUrl} copied={copied} setCopied={setCopied} setNav={setNav} showToast={showToast} />}
        {/* -- BOOKINGS -------------------------------------------- */}
        {nav === "bookings" && <BookingsTab bookings={bookings} profile={profile} services={services} slot={slot} showToast={showToast} reload={() => loadAll(true)} />}
        {/* -- CLIENTS --------------------------------------------- */}
        {nav === "clients" && <ClientsTab clients={clients} slot={slot} showToast={showToast} reload={() => loadAll(true)} />}
        {/* -- CALENDAR -------------------------------------------- */}
        {nav === "calendar" && calMonth && <CalendarTab calMonth={calMonth} setCalMonth={(m) => { setCalMonth(m); loadCalendar(m); }} calBlocks={calBlocks} calEvents={calEvents} slot={slot} showToast={showToast} reload={() => { if (calMonth) loadCalendar(calMonth); }} />}
        {/* -- SERVICES -------------------------------------------- */}
        {nav === "services" && <ServicesTab services={services} slot={slot} showToast={showToast} reload={() => loadAll(true)} />}
        {/* -- COLLABORATIONS -------------------------------------- */}
        {nav === "collaborations" && <CollabTab collabs={collabs} bookings={bookings} slot={slot} showToast={showToast} reload={() => loadAll(true)} />}
        {/* -- BILLING --------------------------------------------- */}
        {nav === "billing" && <BillingTab invoices={invoices} bookings={bookings} profile={profile} slot={slot} showToast={showToast} reload={() => loadAll(true)} />}
        {/* -- PROFILE --------------------------------------------- */}
        {nav === "profile" && <ProfileTab profile={profile} slot={slot} showToast={showToast} reload={() => loadAll(true)} />}
      </main>
    </div>
  );
}

// --- OVERVIEW TAB -------------------------------------------------------------
function OverviewTab({ profile, bookings, invoices, collabs, pendingHelperInvites, newEnquiries, confirmedBookings, totalRevenue, totalCollected, bookingUrl, copied, setCopied, setNav, showToast }: {
  profile: Profile; bookings: BookingItem[]; invoices: InvoiceRecord[]; collabs: { receivedInvites: CollabItem[]; sentInvites: CollabItem[] }; pendingHelperInvites: CollabItem[]; newEnquiries: BookingItem[]; confirmedBookings: BookingItem[]; totalRevenue: number; totalCollected: number; bookingUrl: string; copied: boolean; setCopied: (v: boolean) => void; setNav: (n: NavSection) => void; showToast: (m: string) => void;
}) {
  const upcoming = bookings.filter((b) => b.status === "CONFIRMED" && b.events.some((e) => new Date(e.eventDate) >= new Date())).slice(0, 3);
  return (
    <div className="space-y-6">
      {/* Stats grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "New Enquiries", value: newEnquiries.length, icon: Bell, color: "text-sky-600", bg: "bg-sky-50" },
          { label: "Confirmed", value: confirmedBookings.length, icon: CheckCircle2, color: "text-emerald-600", bg: "bg-emerald-50" },
          { label: "Total Invoiced", value: fmtMoney(totalRevenue), icon: TrendingUp, color: "text-[#6b0f2b]", bg: "bg-rose-50" },
          { label: "Collected", value: fmtMoney(totalCollected), icon: IndianRupee, color: "text-amber-600", bg: "bg-amber-50" },
        ].map((s) => (
          <Card key={s.label} className="p-4">
            <div className={`inline-flex rounded-xl p-2 ${s.bg} mb-3`}>
              <s.icon className={`h-5 w-5 ${s.color}`} />
            </div>
            <p className="text-xs text-stone-500">{s.label}</p>
            <p className="text-xl font-bold text-stone-900 mt-0.5">{s.value}</p>
          </Card>
        ))}
      </div>
      {/* Booking link */}
      <Card className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-stone-900">Your Booking Link</p>
            <p className="text-xs text-stone-500 mt-0.5">Share this on WhatsApp or Instagram so clients can send enquiries directly.</p>
            <div className="mt-3 flex items-center gap-2 rounded-xl bg-stone-50 border border-stone-200 px-3 py-2">
              <Link2 className="h-3.5 w-3.5 text-stone-400 flex-shrink-0" />
              <span className="flex-1 truncate text-xs text-stone-600">{bookingUrl}</span>
              <button onClick={() => { navigator.clipboard.writeText(bookingUrl); setCopied(true); setTimeout(() => setCopied(false), 2000); showToast("Link copied!"); }}
                className="flex-shrink-0 rounded-lg bg-[#6b0f2b] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#4a081c]">
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
          <div className="flex-shrink-0 text-right">
            <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${profile.isPublished ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
              {profile.isPublished ? "Live on Marketplace" : "Profile Hidden"}
            </span>
            {profile.isPublished && (
              <Link href={`/artist/${profile.username}`} target="_blank" className="mt-1.5 flex items-center justify-end gap-1 text-xs text-[#6b0f2b] hover:underline">
                View profile <ExternalLink className="h-3 w-3" />
              </Link>
            )}
          </div>
        </div>
      </Card>
      {/* Quick actions */}
      <div>
        <p className="text-xs font-semibold text-stone-500 uppercase tracking-wider mb-3">Quick Actions</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {([["bookings","View Enquiries",Calendar,"sky"],["clients","Add Client",Users,"teal"],["billing","Create Invoice",IndianRupee,"amber"],["services","Manage Services",Briefcase,"purple"]] as const).map(([section, label, Icon, _c]) => (
            <button key={section} onClick={() => setNav(section as NavSection)}
              className="flex flex-col items-center gap-2 rounded-2xl border border-stone-200 bg-white/70 p-4 text-center hover:border-[#c8963e]/40 hover:bg-amber-50/40 transition">
              <Icon className="h-6 w-6 text-[#6b0f2b]" />
              <span className="text-xs font-semibold text-stone-700">{label}</span>
            </button>
          ))}
        </div>
      </div>
      {/* Upcoming events */}
      {upcoming.length > 0 && (
        <Card className="p-5">
          <SectionTitle>Upcoming Events</SectionTitle>
          <div className="divide-y divide-stone-100">
            {upcoming.flatMap((b) =>
              b.events
                .filter((e) => new Date(e.eventDate) >= new Date())
                .sort((a, z) => new Date(a.eventDate).getTime() - new Date(z.eventDate).getTime())
                .map((e) => (
                  <div key={e.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="flex-shrink-0 rounded-xl bg-emerald-50 border border-emerald-100 p-2">
                      <Calendar className="h-4 w-4 text-emerald-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-stone-900 leading-snug">
                        {b.clientName} {" · "} {e.title}
                      </p>
                      <p className="text-xs text-stone-500 mt-0.5">
                        {fmt(e.eventDate)}{e.venue ? " · " + e.venue : ""}
                      </p>
                    </div>
                    <Badge status="CONFIRMED" />
                  </div>
                ))
            )}
          </div>
        </Card>
      )}
      {/* New enquiries alert */}
      {newEnquiries.length > 0 && (
        <Card className="p-5 border-sky-200">
          <div className="flex items-center gap-2 mb-3">
            <AlertCircle className="h-5 w-5 text-sky-600" />
            <SectionTitle>New Enquiries Waiting</SectionTitle>
          </div>
          <div className="space-y-2">
            {newEnquiries.slice(0, 3).map((b) => (
              <div key={b.id} className="flex items-center justify-between rounded-xl bg-sky-50 px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-stone-900">{b.clientName}</p>
                  <p className="text-xs text-stone-500">{b.occasion} {" · "} {b.city}</p>
                </div>
                <button onClick={() => setNav("bookings")} className="text-xs font-semibold text-sky-700 hover:underline">Review →</button>
              </div>
            ))}
          </div>
        </Card>
      )}
      {/* Pending helper invitations */}
      {pendingHelperInvites.length > 0 && (
        <Card className="p-5 border-amber-200">
          <div className="flex items-center gap-2 mb-3">
            <Bell className="h-5 w-5 text-amber-600" />
            <SectionTitle>Helper Invitations Pending</SectionTitle>
          </div>
          <div className="space-y-2">
            {pendingHelperInvites.map((inv) => (
              <div key={inv.id} className="flex items-center justify-between rounded-xl bg-amber-50 px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-stone-900">{inv.event.booking?.clientName ?? "Client"} {" · "} {inv.event.title}</p>
                  <p className="text-xs text-stone-500">{fmt(inv.event.eventDate)} {" · "} {inv.assignedWork}</p>
                </div>
                <button onClick={() => setNav("collaborations")} className="text-xs font-semibold text-amber-700 hover:underline">View →</button>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

// --- BOOKINGS TAB -------------------------------------------------------------
function BookingsTab({ bookings, profile, services, slot, showToast, reload }: {
  bookings: BookingItem[]; profile: Profile; services: ServiceItem[]; slot: string | null; showToast: (m: string) => void; reload: () => void;
}) {
  const [filter, setFilter] = useState<string>("ALL");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [addEventFor, setAddEventFor] = useState<string | null>(null);
  const [addQuoteFor, setAddQuoteFor] = useState<string | null>(null);
  const [workFor, setWorkFor] = useState<string | null>(null);
  const [quotations, setQuotations] = useState<Record<string, Quotation[]>>({});
  const [eventForm, setEventForm] = useState({ title: "", selectedDates: [] as string[], venue: "" });
  const [quoteItems, setQuoteItems] = useState([{ serviceName: services[0]?.name ?? "Service", participant: "", quantity: 1, unitPrice: services[0]?.price ?? 0 }]);
  const [quoteDiscount, setQuoteDiscount] = useState(0);
  const [quoteTravelFee, setQuoteTravelFee] = useState(0);
  const [quoteNotes, setQuoteNotes] = useState("");
  const [workItems, setWorkItems] = useState([{ serviceName: "", participant: "", quantity: 1, actualAmount: 0 }]);

  const statuses = ["ALL","NEW_ENQUIRY","UNDER_REVIEW","CONFIRMED","COMPLETED","CANCELLED","REJECTED"];
  const filtered = filter === "ALL" ? bookings : bookings.filter((b) => b.status === filter);

  async function loadQuotations(bookingId: string) {
    const res = await sf(slot, `/api/quotations?bookingId=${bookingId}`);
    if (res.ok) { const d = await safeJson<{quotations:Quotation[]}>(res); if(d) setQuotations((prev) => ({ ...prev, [bookingId]: d.quotations ?? [] })); }
  }

  async function updateStatus(bookingId: string, status: string) {
    const res = await sf(slot, "/api/bookings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookingId, status }) });
    const d = await safeJson(res);
    if (!res.ok) { showToast(String(d?.error ?? "Could not update")); return; }
    showToast("Status updated");
    reload();
  }

  async function addEvent(bookingId: string) {
    if (!eventForm.title.trim()) { showToast("Enter event name"); return; }
    if (eventForm.selectedDates.length === 0) { showToast("Select at least one date"); return; }
    const res = await sf(slot, "/api/events", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookingId, titlePrefix: eventForm.title, dates: eventForm.selectedDates, venue: eventForm.venue }),
    });
    const d = await safeJson(res);
    if (!res.ok) { showToast(String(d?.error ?? "Could not add event")); return; }
    const count = eventForm.selectedDates.length;
    showToast(`${count} event date${count > 1 ? "s" : ""} added!`); setAddEventFor(null);
    setEventForm({ title: "", selectedDates: [], venue: "" });
    reload();
  }

  async function createQuote(bookingId: string) {
    const items = quoteItems.filter((i) => i.serviceName && i.unitPrice > 0);
    if (items.length === 0) { showToast("Add at least one service item"); return; }
    const res = await sf(slot, "/api/quotations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookingId, items, discount: quoteDiscount, travelFee: quoteTravelFee, notes: quoteNotes }) });
    if (!res.ok) { showToast("Could not create quotation"); return; }
    showToast("Quotation created!"); setAddQuoteFor(null);
    loadQuotations(bookingId);
  }

  async function sendQuote(quotationId: string, bookingId: string) {
    const res = await sf(slot, "/api/quotations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "UPDATE_STATUS", quotationId, status: "SENT" }) });
    if (res.ok) { showToast("Quotation marked as Sent!"); loadQuotations(bookingId); reload(); }
  }

  async function logWork(bookingId: string) {
    const booking = bookings.find((b) => b.id === bookingId);
    if (!booking || booking.events.length === 0) { showToast("Add an event date first"); return; }
    const eventId = booking.events[0].id;
    for (const item of workItems.filter((i) => i.serviceName && i.actualAmount > 0)) {
      await sf(slot, "/api/service-records", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ eventId, ...item }) });
    }
    showToast("Work logged!"); setWorkFor(null);
    setWorkItems([{ serviceName: "", participant: "", quantity: 1, actualAmount: 0 }]);
  }

  async function deleteBooking(bookingId: string) {
    const res = await sf(slot, "/api/bookings", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookingId }),
    });
    const d = await safeJson(res);
    if (!res.ok) { showToast(String(d?.error ?? "Could not delete booking")); return; }
    showToast("Booking deleted"); reload();
  }

  async function deleteEvent(eventId: string) {
    const res = await sf(slot, "/api/events", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventId }),
    });
    if (res.ok) { showToast("Event date removed"); reload(); }
    else { const d = await safeJson(res); showToast(String(d?.error ?? "Could not remove event")); }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <SectionTitle>Bookings & Enquiries</SectionTitle>
        <div className="ml-auto flex flex-wrap gap-1">
          {statuses.map((s) => (
            <button key={s} onClick={() => setFilter(s)}
              className={`rounded-xl px-3 py-1 text-xs font-semibold transition ${filter === s ? "bg-[#6b0f2b] text-white" : "border border-stone-200 bg-white text-stone-600 hover:bg-stone-50"}`}>
              {s === "ALL" ? "All" : (STATUS_META[s]?.label ?? s)}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 && (
        <Card className="p-10 text-center">
          <Calendar className="h-10 w-10 text-stone-300 mx-auto mb-3" />
          <p className="text-stone-500 text-sm">No bookings yet. Share your booking link to get enquiries!</p>
        </Card>
      )}

      {filtered.map((b) => (
        <Card key={b.id} className="overflow-hidden">
          <div className="p-4 sm:p-5">
            <div className="flex flex-wrap items-start gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-stone-900">{b.clientName}</h3>
                  <Badge status={b.status} />
                </div>
                <div className="mt-1 flex flex-wrap gap-3 text-xs text-stone-500">
                  <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{b.clientPhone}</span>
                  {b.occasion && <span>{b.occasion}</span>}
                  {b.city && <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{b.city}</span>}
                  <span>{fmt(b.createdAt)}</span>
                </div>
                {b.events.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {b.events.map((e) => (
                      <span key={e.id} className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-100 px-2 py-1 text-xs text-emerald-700">
                        <Calendar className="h-3 w-3" />{e.title} {" · "} {fmt(e.eventDate)}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <button onClick={() => { const next = expanded === b.id ? null : b.id; setExpanded(next); if (next) loadQuotations(b.id); }}
                className="rounded-xl border border-stone-200 p-2 hover:bg-stone-50">
                {expanded === b.id ? <ChevronUp className="h-4 w-4 text-stone-500" /> : <ChevronDown className="h-4 w-4 text-stone-500" />}
              </button>
            </div>
          </div>

          {expanded === b.id && (
            <div className="border-t border-stone-100 bg-stone-50/50 p-4 sm:p-5 space-y-5">
              {/* Requirements */}
              {b.requirements && (
                <div>
                  <p className="text-xs font-semibold text-stone-500 mb-2 uppercase tracking-wider">Client Requirements</p>
                  <p className="text-sm text-stone-700 whitespace-pre-line rounded-xl bg-white border border-stone-100 p-3">{b.requirements}</p>
                </div>
              )}

              {/* Status actions */}
              <div>
                <p className="text-xs font-semibold text-stone-500 mb-2 uppercase tracking-wider">Update Status</p>
                <div className="flex flex-wrap gap-2">
                  {b.status === "NEW_ENQUIRY" && <>
                    <Btn onClick={() => updateStatus(b.id, "UNDER_REVIEW")}>Review</Btn>
                    <Btn variant="ghost" onClick={() => updateStatus(b.id, "REJECTED")}>Reject</Btn>
                  </>}
                  {b.status === "UNDER_REVIEW" && <>
                    <Btn onClick={() => updateStatus(b.id, "AVAILABILITY_APPROVED")}>Approve Availability</Btn>
                    <Btn variant="ghost" onClick={() => updateStatus(b.id, "REJECTED")}>Reject</Btn>
                  </>}
                  {(b.status === "AVAILABILITY_APPROVED" || b.status === "QUOTATION_SENT" || b.status === "NEGOTIATION") && (
                    <Btn onClick={() => updateStatus(b.id, "CONFIRMED")}>Confirm Booking</Btn>
                  )}
                  {b.status === "CONFIRMED" && <Btn onClick={() => updateStatus(b.id, "COMPLETED")}>Mark Completed</Btn>}
                  {!["CONFIRMED","COMPLETED","CANCELLED","REJECTED"].includes(b.status) && (
                    <Btn variant="ghost" onClick={() => updateStatus(b.id, "CANCELLED")}>Cancel</Btn>
                  )}
                </div>
              </div>

              {/* Event management */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Event Dates</p>
                  <Btn variant="ghost" onClick={() => setAddEventFor(addEventFor === b.id ? null : b.id)}>
                    <Plus className="h-3.5 w-3.5" />Add Event
                  </Btn>
                </div>
                {addEventFor === b.id && (
                  <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-4 mb-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Input label="Event / Occasion Name *" value={eventForm.title} onChange={(e) => setEventForm((p) => ({ ...p, title: e.target.value }))} placeholder="e.g. Wedding, Haldi, Reception" />
                      <Input label="Venue (optional)" value={eventForm.venue} onChange={(e) => setEventForm((p) => ({ ...p, venue: e.target.value }))} placeholder="Venue or location" />
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-stone-600">Event Dates * <span className="font-normal text-stone-400">(select one or more)</span></label>
                        {eventForm.selectedDates.length > 0 && (
                          <span className="text-xs font-semibold text-[#6b0f2b]">{eventForm.selectedDates.length} date{eventForm.selectedDates.length > 1 ? "s" : ""} selected</span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {/* Date input that adds to the list */}
                        <input
                          type="date"
                          onChange={(e) => {
                            const val = e.target.value;
                            if (!val) return;
                            setEventForm((p) => ({
                              ...p,
                              selectedDates: p.selectedDates.includes(val)
                                ? p.selectedDates.filter((d) => d !== val)
                                : [...p.selectedDates, val].sort(),
                            }));
                            e.target.value = "";
                          }}
                          className="rounded-xl border border-[#c8963e]/40 bg-[#6b0f2b]/5 px-3 py-2 text-sm text-stone-700 cursor-pointer focus:outline-none focus:border-[#6b0f2b]"
                        />
                      </div>
                      {/* Selected date chips */}
                      {eventForm.selectedDates.length > 0 && (
                        <div className="flex flex-wrap gap-2 mt-1">
                          {eventForm.selectedDates.map((d) => (
                            <span key={d} className="inline-flex items-center gap-1.5 rounded-lg bg-[#6b0f2b]/8 border border-[#c8963e]/30 px-3 py-1.5 text-xs font-medium text-stone-800">
                              <Calendar className="h-3 w-3 text-[#6b0f2b]" />
                              {fmt(d)}
                              <button type="button" onClick={() => setEventForm((p) => ({ ...p, selectedDates: p.selectedDates.filter((x) => x !== d) }))}
                                className="ml-0.5 rounded-full hover:bg-[#6b0f2b]/10 p-0.5 text-stone-400 hover:text-[#6b0f2b]">
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <p className="text-xs text-stone-400">
                      Multiple dates are automatically labelled Day 1/3, Day 2/3, etc.
                    </p>
                    <div className="flex gap-2">
                      <Btn onClick={() => addEvent(b.id)} disabled={!eventForm.title.trim() || eventForm.selectedDates.length === 0}>
                        Add {eventForm.selectedDates.length > 1 ? `${eventForm.selectedDates.length} Dates` : "Event"}
                      </Btn>
                      <Btn variant="ghost" onClick={() => { setAddEventFor(null); setEventForm({ title: "", selectedDates: [], venue: "" }); }}>Cancel</Btn>
                    </div>
                  </div>
                )}
              </div>

              {/* Quotations */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Quotations</p>
                  <Btn variant="ghost" onClick={() => setAddQuoteFor(addQuoteFor === b.id ? null : b.id)}>
                    <Plus className="h-3.5 w-3.5" />New Quote
                  </Btn>
                </div>
                {addQuoteFor === b.id && (
                  <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3 mb-3">
                    {quoteItems.map((item, idx) => (
                      <div key={idx} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <Input placeholder="Service name" value={item.serviceName} onChange={(e) => setQuoteItems((p) => p.map((x, i) => i === idx ? { ...x, serviceName: e.target.value } : x))} className="sm:col-span-2" />
                        <Input placeholder="For whom (optional)" value={item.participant} onChange={(e) => setQuoteItems((p) => p.map((x, i) => i === idx ? { ...x, participant: e.target.value } : x))} />
                        <div className="flex gap-1">
                          <Input type="number" placeholder="Qty" value={String(item.quantity)} onChange={(e) => setQuoteItems((p) => p.map((x, i) => i === idx ? { ...x, quantity: Number(e.target.value) } : x))} />
                          <Input type="number" placeholder="? Price" value={String(item.unitPrice)} onChange={(e) => setQuoteItems((p) => p.map((x, i) => i === idx ? { ...x, unitPrice: Number(e.target.value) } : x))} />
                          {quoteItems.length > 1 && <button onClick={() => setQuoteItems((p) => p.filter((_, i) => i !== idx))} className="rounded-lg p-2 text-red-400 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>}
                        </div>
                      </div>
                    ))}
                    <button onClick={() => setQuoteItems((p) => [...p, { serviceName: "", participant: "", quantity: 1, unitPrice: 0 }])} className="text-xs font-semibold text-[#6b0f2b] hover:underline">+ Add Line Item</button>
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-stone-100">
                      <Input label="Discount (?)" type="number" value={String(quoteDiscount)} onChange={(e) => setQuoteDiscount(Number(e.target.value))} />
                      <Input label="Travel Fee (?)" type="number" value={String(quoteTravelFee)} onChange={(e) => setQuoteTravelFee(Number(e.target.value))} />
                    </div>
                    <Textarea label="Notes for client" value={quoteNotes} onChange={(e) => setQuoteNotes(e.target.value)} />
                    <div className="flex gap-2">
                      <Btn onClick={() => createQuote(b.id)}>Save Quotation</Btn>
                      <Btn variant="ghost" onClick={() => setAddQuoteFor(null)}>Cancel</Btn>
                    </div>
                  </div>
                )}
                {(quotations[b.id] ?? []).map((q) => (
                  <div key={q.id} className="rounded-xl border border-stone-200 bg-white p-4 mb-2">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-bold text-stone-900">Version {q.version} {" · "} {fmtMoney(q.totalAmount)}</span>
                      <div className="flex items-center gap-2">
                        <Badge status={q.status} />
                        {q.status === "DRAFT" && <Btn variant="ghost" onClick={() => sendQuote(q.id, b.id)}><Send className="h-3.5 w-3.5" />Send</Btn>}
                      </div>
                    </div>
                    <div className="text-xs text-stone-500 space-y-1">
                      {q.items.map((it, idx) => <div key={idx} className="flex justify-between"><span>{it.serviceName}{it.participant ? ` (${it.participant})` : ""} {" · "} {it.quantity}</span><span className="font-medium">{fmtMoney(it.totalPrice)}</span></div>)}
                      {q.discount > 0 && <div className="flex justify-between text-red-500"><span>Discount</span><span>-{fmtMoney(q.discount)}</span></div>}
                      {q.travelFee > 0 && <div className="flex justify-between"><span>Travel</span><span>{fmtMoney(q.travelFee)}</span></div>}
                    </div>
                  </div>
                ))}
              </div>

              {/* Log work */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Log Work Done</p>
                  <Btn variant="ghost" onClick={() => setWorkFor(workFor === b.id ? null : b.id)}><Edit3 className="h-3.5 w-3.5" />Log Work</Btn>
                </div>
                {workFor === b.id && (
                  <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
                    {b.events.length === 0 && <p className="text-xs text-amber-600">Add an event date first to log work.</p>}
                    {workItems.map((item, idx) => (
                      <div key={idx} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <Select value={item.serviceName} onChange={(e) => setWorkItems((p) => p.map((x, i) => i === idx ? { ...x, serviceName: e.target.value } : x))} className="sm:col-span-2">
                          <option value="">Select service...</option>
                          {INDIAN_WEDDING_SERVICE_CATALOG.flatMap((cat) => cat.items.map((s) => <option key={s.name} value={s.name}>{s.name}</option>))}
                        </Select>
                        <Input placeholder="Person name" value={item.participant} onChange={(e) => setWorkItems((p) => p.map((x, i) => i === idx ? { ...x, participant: e.target.value } : x))} />
                        <div className="flex gap-1">
                          <Input type="number" placeholder="Qty" value={String(item.quantity)} onChange={(e) => setWorkItems((p) => p.map((x, i) => i === idx ? { ...x, quantity: Number(e.target.value) } : x))} />
                          <Input type="number" placeholder="\u20B9" value={String(item.actualAmount)} onChange={(e) => setWorkItems((p) => p.map((x, i) => i === idx ? { ...x, actualAmount: Number(e.target.value) } : x))} />
                          {workItems.length > 1 && <button onClick={() => setWorkItems((p) => p.filter((_, i) => i !== idx))} className="rounded-lg p-2 text-red-400 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>}
                        </div>
                      </div>
                    ))}
                    <button onClick={() => setWorkItems((p) => [...p, { serviceName: "", participant: "", quantity: 1, actualAmount: 0 }])} className="text-xs font-semibold text-[#6b0f2b] hover:underline">+ Add Row</button>
                    <div className="flex gap-2">
                      <Btn onClick={() => logWork(b.id)} disabled={b.events.length === 0}>Save Work</Btn>
                      <Btn variant="ghost" onClick={() => setWorkFor(null)}>Cancel</Btn>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}

// --- CLIENTS TAB --------------------------------------------------------------
function ClientsTab({ clients, slot, showToast, reload }: { clients: ClientItem[]; slot: string | null; showToast: (m: string) => void; reload: () => void; }) {
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [step, setStep] = useState<"client" | "booking">("client");
  const [editingClient, setEditingClient] = useState<ClientItem | null>(null);
  const [editForm, setEditForm] = useState({ name: "", phone: "", email: "", city: "", notes: "" });
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null); // clientId to confirm delete

  // Client fields
  const [clientForm, setClientForm] = useState({ name: "", phone: "", email: "", city: "", notes: "" });

  // Booking fields (optional — artist can add an event while adding the client)
  const [addBooking, setAddBooking] = useState(false);
  const [bookingForm, setBookingForm] = useState({
    occasion: "Wedding / Shaadi",
    city: "",
    eventAddress: "",
    notes: "",
  });
  const [eventDates, setEventDates] = useState<string[]>([]);
  const [eventTitle, setEventTitle] = useState("");
  const [eventVenue, setEventVenue] = useState("");

  const filtered = clients.filter(
    (c) => c.name.toLowerCase().includes(search.toLowerCase()) || c.phone.includes(search)
  );

  function resetForm() {
    setClientForm({ name: "", phone: "", email: "", city: "", notes: "" });
    setBookingForm({ occasion: "Wedding / Shaadi", city: "", eventAddress: "", notes: "" });
    setEventDates([]); setEventTitle(""); setEventVenue("");
    setAddBooking(false); setStep("client"); setShowForm(false);
  }

  function startEdit(c: ClientItem) {
    setEditingClient(c);
    setEditForm({ name: c.name, phone: c.phone, email: c.email ?? "", city: c.city ?? "", notes: c.notes ?? "" });
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingClient) return;
    const res = await sf(slot, "/api/clients", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId: editingClient.id, ...editForm }),
    });
    const d = await safeJson(res);
    if (!res.ok) { showToast(String(d?.error ?? "Could not update client")); return; }
    showToast("Client updated!"); setEditingClient(null); reload();
  }

  async function deleteClient(clientId: string) {
    const res = await sf(slot, "/api/clients", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId }),
    });
    if (res.ok) { showToast("Client deleted"); setConfirmDelete(null); reload(); }
    else { const d = await safeJson(res); showToast(String(d?.error ?? "Could not delete")); }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    // 1. Create client
    const cRes = await sf(slot, "/api/clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(clientForm),
    });
    const cData = await safeJson<{ client?: { id: string }; error?: string }>(cRes);
    if (!cRes.ok) { showToast(String(cData?.error ?? "Could not add client")); return; }
    const clientId = cData?.client?.id;

    // 2. Create booking if requested
    if (addBooking && clientId) {
      const bRes = await sf(slot, "/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId,
          clientName: clientForm.name,
          clientPhone: clientForm.phone,
          clientEmail: clientForm.email || null,
          occasion: bookingForm.occasion,
          city: bookingForm.city || clientForm.city,
          eventAddress: bookingForm.eventAddress,
          notes: bookingForm.notes,
        }),
      });
      const bData = await safeJson<{ booking?: { id: string }; error?: string }>(bRes);

      // 3. Create event dates if provided
      if (bRes.ok && bData?.booking?.id && eventDates.length > 0 && eventTitle.trim()) {
        await sf(slot, "/api/events", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bookingId: bData.booking.id,
            titlePrefix: eventTitle,
            dates: eventDates,
            venue: eventVenue || null,
          }),
        });
      }
    }

    showToast(addBooking ? "Client and booking added!" : "Client added!");
    resetForm();
    reload();
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      {/* Edit client modal */}
      {editingClient && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <Card className="w-full max-w-lg p-5">
            <div className="flex items-center justify-between mb-4">
              <p className="font-bold text-stone-900">Edit Client</p>
              <button onClick={() => setEditingClient(null)}><X className="h-5 w-5 text-stone-400" /></button>
            </div>
            <form onSubmit={saveEdit} className="grid gap-3 sm:grid-cols-2">
              <Input label="Full Name *" value={editForm.name} onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))} required />
              <Input label="Phone *" type="tel" value={editForm.phone} onChange={(e) => setEditForm((p) => ({ ...p, phone: e.target.value }))} required />
              <Input label="Email" type="email" value={editForm.email} onChange={(e) => setEditForm((p) => ({ ...p, email: e.target.value }))} />
              <Input label="City" value={editForm.city} onChange={(e) => setEditForm((p) => ({ ...p, city: e.target.value }))} />
              <Textarea label="Notes" value={editForm.notes} onChange={(e) => setEditForm((p) => ({ ...p, notes: e.target.value }))} className="sm:col-span-2" rows={2} />
              <div className="flex gap-2 sm:col-span-2">
                <Btn type="submit">Save Changes</Btn>
                <Btn variant="ghost" type="button" onClick={() => setEditingClient(null)}>Cancel</Btn>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Delete confirmation */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <Card className="w-full max-w-sm p-6 text-center">
            <Trash2 className="h-10 w-10 text-red-400 mx-auto mb-3" />
            <p className="font-bold text-stone-900 mb-1">Delete this client?</p>
            <p className="text-xs text-stone-500 mb-5">Their booking history is kept. This cannot be undone.</p>
            <div className="flex gap-3 justify-center">
              <Btn variant="danger" onClick={() => deleteClient(confirmDelete)}>Yes, Delete</Btn>
              <Btn variant="ghost" onClick={() => setConfirmDelete(null)}>Cancel</Btn>
            </div>
          </Card>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h2 className="text-lg font-bold text-stone-900">Clients</h2>
          <p className="text-xs text-stone-400 mt-0.5">Your client relationships and booking history.</p>
        </div>
        <div className="ml-auto flex gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or phone..."
            className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#6b0f2b] w-48"
          />
          <Btn onClick={() => { setShowForm(!showForm); setStep("client"); }}>
            <Plus className="h-4 w-4" />Add Client
          </Btn>
        </div>
      </div>

      {/* Add client form */}
      {showForm && (
        <Card className="p-5">
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Step indicator */}
            <div className="flex items-center gap-3">
              <div className={`flex items-center gap-2 text-xs font-semibold ${step === "client" ? "text-[#6b0f2b]" : "text-stone-400"}`}>
                <span className={`h-5 w-5 rounded-full flex items-center justify-center text-[10px] font-bold ${step === "client" ? "bg-[#6b0f2b] text-white" : "bg-stone-200 text-stone-500"}`}>1</span>
                Client Info
              </div>
              <div className="h-px flex-1 bg-stone-200" />
              <div className={`flex items-center gap-2 text-xs font-semibold ${addBooking ? "text-[#6b0f2b]" : "text-stone-400"}`}>
                <span className={`h-5 w-5 rounded-full flex items-center justify-center text-[10px] font-bold ${addBooking ? "bg-[#6b0f2b] text-white" : "bg-stone-200 text-stone-500"}`}>2</span>
                Event / Booking
              </div>
            </div>

            {/* Client fields — always visible */}
            <div>
              <p className="text-sm font-bold text-stone-900 mb-3">Client Details</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Full Name *" value={clientForm.name} onChange={(e) => setClientForm((p) => ({ ...p, name: e.target.value }))} required placeholder="e.g. Priya Shah" />
                <Input label="Phone Number *" type="tel" value={clientForm.phone} onChange={(e) => setClientForm((p) => ({ ...p, phone: e.target.value }))} required placeholder="9876543210" />
                <Input label="Email (optional)" type="email" value={clientForm.email} onChange={(e) => setClientForm((p) => ({ ...p, email: e.target.value }))} />
                <Input label="City" value={clientForm.city} onChange={(e) => setClientForm((p) => ({ ...p, city: e.target.value }))} placeholder="Ahmedabad" />
                <Textarea label="Internal Notes" value={clientForm.notes} onChange={(e) => setClientForm((p) => ({ ...p, notes: e.target.value }))} className="sm:col-span-2" rows={2} placeholder="Any notes for your reference..." />
              </div>
            </div>

            {/* Toggle: also create booking */}
            <label className="flex items-center gap-3 cursor-pointer select-none rounded-xl border border-stone-200 px-4 py-3 hover:bg-stone-50/50 transition">
              <div
                className={`relative h-5 w-9 rounded-full transition ${addBooking ? "bg-[#6b0f2b]" : "bg-stone-300"}`}
                onClick={() => setAddBooking((p) => !p)}
              >
                <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${addBooking ? "left-4" : "left-0.5"}`} />
              </div>
              <div>
                <p className="text-sm font-semibold text-stone-900">Also add an event / booking for this client</p>
                <p className="text-xs text-stone-400">Fill in occasion, dates and venue now, or add them later from Bookings.</p>
              </div>
            </label>

            {/* Booking fields — only when toggled on */}
            {addBooking && (
              <div className="rounded-xl border border-[#c8963e]/20 bg-amber-50/30 p-4 space-y-4">
                <p className="text-sm font-bold text-stone-900">Event / Booking Details</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Select label="Occasion *" value={bookingForm.occasion} onChange={(e) => setBookingForm((p) => ({ ...p, occasion: e.target.value }))}>
                    {["Wedding / Shaadi","Engagement / Roka","Haldi","Mehndi","Sangeet","Reception","Festival / Pooja","Birthday / Anniversary","Other"].map((o) => (
                      <option key={o} value={o}>{o}</option>
                    ))}
                  </Select>
                  <Input label="Venue City" value={bookingForm.city} onChange={(e) => setBookingForm((p) => ({ ...p, city: e.target.value }))} placeholder="e.g. Surat" />
                  <Input label="Venue / Address (optional)" value={bookingForm.eventAddress} onChange={(e) => setBookingForm((p) => ({ ...p, eventAddress: e.target.value }))} placeholder="Party plot or hall name" className="sm:col-span-2" />
                </div>

                {/* Event dates picker */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-stone-600">
                      Event Dates <span className="font-normal text-stone-400">(optional — add one or more)</span>
                    </label>
                    {eventDates.length > 0 && (
                      <span className="text-xs font-semibold text-[#6b0f2b]">{eventDates.length} date{eventDates.length > 1 ? "s" : ""}</span>
                    )}
                  </div>
                  <Input
                    label="Event / Function Name"
                    value={eventTitle}
                    onChange={(e) => setEventTitle(e.target.value)}
                    placeholder="e.g. Wedding, Haldi, Reception"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="date"
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) return;
                        setEventDates((p) => p.includes(val) ? p.filter((d) => d !== val) : [...p, val].sort());
                        e.target.value = "";
                      }}
                      className="rounded-xl border border-[#c8963e]/40 bg-white px-3 py-2 text-sm text-stone-700 focus:outline-none focus:border-[#6b0f2b] cursor-pointer"
                    />
                    <Input
                      label=""
                      value={eventVenue}
                      onChange={(e) => setEventVenue(e.target.value)}
                      placeholder="Venue (optional)"
                      className="flex-1 min-w-0"
                    />
                  </div>
                  {eventDates.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {eventDates.map((d) => (
                        <span key={d} className="inline-flex items-center gap-1.5 rounded-lg bg-[#6b0f2b]/8 border border-[#c8963e]/30 px-3 py-1.5 text-xs font-medium text-stone-800">
                          <Calendar className="h-3 w-3 text-[#6b0f2b]" />
                          {fmt(d)}
                          <button type="button" onClick={() => setEventDates((p) => p.filter((x) => x !== d))} className="ml-0.5 rounded-full hover:bg-[#6b0f2b]/10 p-0.5 text-stone-400 hover:text-[#6b0f2b]">
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <Textarea label="Internal Notes" value={bookingForm.notes} onChange={(e) => setBookingForm((p) => ({ ...p, notes: e.target.value }))} rows={2} placeholder="Any notes about this booking..." />
              </div>
            )}

            <div className="flex gap-2">
              <Btn type="submit">
                {addBooking ? "Save Client & Booking" : "Save Client"}
              </Btn>
              <Btn variant="ghost" type="button" onClick={resetForm}>Cancel</Btn>
            </div>
          </form>
        </Card>
      )}

      {/* Client grid */}
      {filtered.length === 0 ? (
        <Card className="p-10 text-center">
          <Users className="h-10 w-10 text-stone-300 mx-auto mb-3" />
          <p className="text-stone-500 text-sm">
            {search ? "No clients match your search." : "No clients yet. Add your first client above."}
          </p>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c) => (
            <Card key={c.id} className="p-4">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-full bg-[#6b0f2b]/10 flex items-center justify-center flex-shrink-0">
                  <span className="text-sm font-bold text-[#6b0f2b]">{c.name[0].toUpperCase()}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-stone-900 truncate">{c.name}</p>
                  <p className="text-xs text-stone-500 flex items-center gap-1 mt-0.5">
                    <Phone className="h-3 w-3" />{c.phone}
                  </p>
                  {c.city && (
                    <p className="text-xs text-stone-400 flex items-center gap-1">
                      <MapPin className="h-3 w-3" />{c.city}
                    </p>
                  )}
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-stone-100 flex items-center justify-between">
                <span className="text-xs text-stone-500">
                  {c.bookings.length} booking{c.bookings.length !== 1 ? "s" : ""}
                </span>
                <div className="flex gap-1 flex-wrap justify-end">
                  {c.bookings.slice(0, 2).map((bk) => <Badge key={bk.id} status={bk.status} />)}
                </div>
              </div>
              {c.notes && (
                <p className="mt-2 text-xs text-stone-400 italic border-t border-stone-50 pt-2 truncate">{c.notes}</p>
              )}
              {/* Edit / Delete actions */}
              <div className="mt-3 pt-3 border-t border-stone-100 flex gap-2">
                <button onClick={() => startEdit(c)}
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 py-1.5 text-xs font-semibold text-stone-600 hover:bg-stone-50 transition">
                  <Edit3 className="h-3.5 w-3.5" />Edit
                </button>
                <button onClick={() => setConfirmDelete(c.id)}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-red-100 px-3 py-1.5 text-xs font-semibold text-red-500 hover:bg-red-50 transition">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

// --- CALENDAR TAB -------------------------------------------------------------
function CalendarTab({ calMonth, setCalMonth, calBlocks, calEvents, slot, showToast, reload }: {
  calMonth: Date; setCalMonth: (m: Date) => void; calBlocks: AvailBlock[]; calEvents: CalEvent[]; slot: string | null; showToast: (m: string) => void; reload: () => void;
}) {
  const [blockForm, setBlockForm] = useState({ blockDate: "", reason: "" });
  const [showBlockForm, setShowBlockForm] = useState(false);

  const year = calMonth.getFullYear();
  const month = calMonth.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthName = calMonth.toLocaleDateString("en-IN", { month: "long", year: "numeric" });

  function getDayData(day: number) {
    const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const events = calEvents.filter((e) => e.eventDate.startsWith(dateStr) && e.booking.status === "CONFIRMED");
    const blocks = calBlocks.filter((b) => b.blockDate.startsWith(dateStr));
    return { events, blocks };
  }

  async function addBlock(e: React.FormEvent) {
    e.preventDefault();
    const res = await sf(slot, "/api/availability", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(blockForm) });
    if (!res.ok) { showToast("Could not block date"); return; }
    showToast("Date blocked!"); setShowBlockForm(false); setBlockForm({ blockDate: "", reason: "" }); reload();
  }

  async function removeBlock(blockId: string) {
    const res = await sf(slot, "/api/availability", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ blockId }) });
    if (res.ok) { showToast("Block removed"); reload(); }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <SectionTitle>Calendar</SectionTitle>
        <div className="ml-auto flex items-center gap-2">
          <button onClick={() => setCalMonth(new Date(year, month - 1, 1))} className="rounded-xl border border-stone-200 p-2 hover:bg-stone-50"><ChevronLeft className="h-4 w-4" /></button>
          <span className="text-sm font-semibold text-stone-700 w-32 text-center">{monthName}</span>
          <button onClick={() => setCalMonth(new Date(year, month + 1, 1))} className="rounded-xl border border-stone-200 p-2 hover:bg-stone-50"><ChevronRight className="h-4 w-4" /></button>
          <Btn variant="ghost" onClick={() => setShowBlockForm(!showBlockForm)}><Plus className="h-3.5 w-3.5" />Block Date</Btn>
        </div>
      </div>

      {showBlockForm && (
        <Card className="p-5">
          <p className="text-sm font-bold text-stone-900 mb-4">Mark Unavailable Date</p>
          <form onSubmit={addBlock} className="grid gap-3 sm:grid-cols-2">
            <Input label="Date *" type="date" value={blockForm.blockDate} onChange={(e) => setBlockForm((p) => ({ ...p, blockDate: e.target.value }))} required />
            <Input label="Reason" value={blockForm.reason} onChange={(e) => setBlockForm((p) => ({ ...p, reason: e.target.value }))} placeholder="Personal / Holiday" />
            <div className="flex gap-2 sm:col-span-2">
              <Btn type="submit">Block Date</Btn>
              <Btn variant="ghost" type="button" onClick={() => setShowBlockForm(false)}>Cancel</Btn>
            </div>
          </form>
        </Card>
      )}

      <Card className="p-4">
        {/* Day headers */}
        <div className="grid grid-cols-7 mb-2">
          {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((d) => (
            <div key={d} className="text-center text-xs font-semibold text-stone-400 py-2">{d}</div>
          ))}
        </div>
        {/* Calendar grid */}
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: firstDay }).map((_, i) => <div key={`empty-${i}`} />)}
          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
            const { events, blocks } = getDayData(day);
            const today = new Date(); const isToday = today.getDate() === day && today.getMonth() === month && today.getFullYear() === year;
            const hasConfirmed = events.some((e) => e.booking.status === "CONFIRMED");
            const hasBlock = blocks.length > 0;
            return (
              <div key={day} className={`min-h-[64px] rounded-xl border p-1.5 text-xs cursor-default transition ${isToday ? "border-[#6b0f2b] bg-[#6b0f2b]/5" : hasConfirmed ? "border-emerald-200 bg-emerald-50" : hasBlock ? "border-red-200 bg-red-50" : "border-stone-100 hover:border-stone-200"}`}>
                <span className={`font-bold ${isToday ? "text-[#6b0f2b]" : "text-stone-700"}`}>{day}</span>
                {events.map((e) => (
                  <div key={e.id} className="mt-0.5 truncate rounded bg-emerald-200 px-1 text-emerald-800 text-[10px]">{e.booking.clientName}</div>
                ))}
                {blocks.map((b) => (
                  <div key={b.id} className="mt-0.5 flex items-center justify-between rounded bg-red-200 px-1 text-red-700 text-[10px]">
                    <span className="truncate">{b.reason || "Blocked"}</span>
                    <button onClick={() => removeBlock(b.id)} className="ml-1 hover:text-red-900"><X className="h-2.5 w-2.5" /></button>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </Card>

      <div className="flex flex-wrap gap-4 text-xs">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-emerald-200" />Confirmed Event</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-red-200" />Blocked / Unavailable</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border-2 border-[#6b0f2b]" />Today</span>
      </div>
    </div>
  );
}

// --- SERVICES TAB -------------------------------------------------------------
function ServicesTab({ services, slot, showToast, reload }: { services: ServiceItem[]; slot: string | null; showToast: (m: string) => void; reload: () => void; }) {
  const [showForm, setShowForm] = useState(false);
  const [selCategory, setSelCategory] = useState(INDIAN_WEDDING_SERVICE_CATALOG[0].category);
  const [form, setForm] = useState({
    name: INDIAN_WEDDING_SERVICE_CATALOG[0].items[0].name,
    customName: "",
    price: String(INDIAN_WEDDING_SERVICE_CATALOG[0].items[0].defaultPrice),
    pricingUnit: "per person",
    isCustom: false,
  });

  const catObj = INDIAN_WEDDING_SERVICE_CATALOG.find((c) => c.category === selCategory);

  async function addService(e: React.FormEvent) {
    e.preventDefault();
    const finalName = form.isCustom ? form.customName.trim() : form.name;
    if (!finalName) { showToast("Enter a service name"); return; }
    const res = await sf(slot, "/api/services", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: finalName, price: Number(form.price), pricingUnit: form.pricingUnit, isCustom: form.isCustom }),
    });
    if (!res.ok) { showToast("Could not add service"); return; }
    showToast(`Added "${finalName}"`);
    setShowForm(false);
    reload();
  }

  async function toggleActive(id: string, isActive: boolean) {
    const res = await sf(slot, "/api/services", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ serviceId: id, isActive: !isActive }),
    });
    if (res.ok) { showToast(isActive ? "Service hidden" : "Service made visible"); reload(); }
  }

  // Group services by catalog category, same logic as public profile
  const grouped: Record<string, ServiceItem[]> = {};
  for (const s of services) {
    const cat = getCatalogCategory(s.name);
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(s);
  }
  const orderedCategories = [
    ...CATEGORY_ORDER.filter((c) => grouped[c]?.length),
    ...Object.keys(grouped).filter((c) => !CATEGORY_ORDER.includes(c) && grouped[c]?.length),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-stone-900">My Services &amp; Pricing</h2>
          <p className="text-xs text-stone-400 mt-0.5">Toggle the eye icon to show or hide a service from your public profile.</p>
        </div>
        <Btn onClick={() => setShowForm(!showForm)}>
          <Plus className="h-4 w-4" />Add Service
        </Btn>
      </div>

      {showForm && (
        <Card className="p-5">
          <p className="text-sm font-bold text-stone-900 mb-4">Add New Service</p>
          <form onSubmit={addService} className="space-y-4">
            <div className="flex gap-4">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input type="radio" checked={!form.isCustom} onChange={() => setForm((p) => ({ ...p, isCustom: false }))} className="accent-[#6b0f2b]" />
                <span className="text-sm font-medium text-stone-700">From catalog</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input type="radio" checked={form.isCustom} onChange={() => setForm((p) => ({ ...p, isCustom: true }))} className="accent-[#6b0f2b]" />
                <span className="text-sm font-medium text-stone-700">Custom service</span>
              </label>
            </div>
            {!form.isCustom ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Select label="Category" value={selCategory} onChange={(e) => { setSelCategory(e.target.value); const c = INDIAN_WEDDING_SERVICE_CATALOG.find((x) => x.category === e.target.value); if (c) setForm((p) => ({ ...p, name: c.items[0].name, price: String(c.items[0].defaultPrice) })); }}>
                  {INDIAN_WEDDING_SERVICE_CATALOG.map((c) => <option key={c.category} value={c.category}>{c.category}</option>)}
                </Select>
                <Select label="Service" value={form.name} onChange={(e) => { const item = catObj?.items.find((s) => s.name === e.target.value); setForm((p) => ({ ...p, name: e.target.value, price: String(item?.defaultPrice ?? 0) })); }}>
                  {(catObj?.items ?? []).map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
                </Select>
              </div>
            ) : (
              <Input label="Custom Service Name *" value={form.customName} onChange={(e) => setForm((p) => ({ ...p, customName: e.target.value }))} placeholder="e.g. Airbrush Makeup" />
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Your Price (&#8377;) *" type="number" min="0" value={form.price} onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))} />
              <Select label="Pricing Unit" value={form.pricingUnit} onChange={(e) => setForm((p) => ({ ...p, pricingUnit: e.target.value }))}>
                <option>per person</option>
                <option>per hand</option>
                <option>per figure</option>
                <option>per event</option>
                <option>per hour</option>
              </Select>
            </div>
            <div className="flex gap-2">
              <Btn type="submit">Save Service</Btn>
              <Btn variant="ghost" type="button" onClick={() => setShowForm(false)}>Cancel</Btn>
            </div>
          </form>
        </Card>
      )}

      {services.length === 0 && (
        <Card className="p-10 text-center">
          <Briefcase className="h-10 w-10 text-stone-300 mx-auto mb-3" />
          <p className="text-stone-500 text-sm">No services yet. Add your first service above.</p>
        </Card>
      )}

      {services.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {orderedCategories.map((category) => {
            const items = grouped[category];
            const activeCount = items.filter((s) => s.isActive).length;
            return (
              <div key={category} className="rounded-2xl border border-[#c8963e]/20 bg-white/80 backdrop-blur-sm shadow-sm overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#c8963e]/15 px-5 py-3.5">
                  <h3 className="text-xs font-bold uppercase tracking-widest text-[#6b0f2b]">{category}</h3>
                  <span className="text-xs text-stone-400">{activeCount}/{items.length} visible</span>
                </div>
                <div className="divide-y divide-stone-100">
                  {items.map((s) => (
                    <div key={s.id} className={`flex items-center justify-between gap-3 px-5 py-3.5 transition ${!s.isActive ? "opacity-40" : "hover:bg-stone-50/60"}`}>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-stone-800 leading-snug">{s.name}</p>
                        <p className="mt-0.5 text-xs text-stone-400">{s.isCustom ? "Custom" : "Standard"} {" · "} {s.pricingUnit}</p>
                      </div>
                      <div className="flex items-center gap-3 flex-shrink-0">
                        <span className="text-base font-bold text-[#6b0f2b]">{fmtMoney(s.price)}</span>
                        <button onClick={() => toggleActive(s.id, s.isActive)} title={s.isActive ? "Hide from public profile" : "Show on public profile"} className={`rounded-lg p-1.5 transition ${s.isActive ? "hover:bg-stone-100 text-stone-400 hover:text-stone-600" : "text-stone-300 hover:bg-stone-50"}`}>
                          {s.isActive ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}


// --- COLLABORATIONS TAB -------------------------------------------------------
function CollabTab({ collabs, bookings, slot, showToast, reload }: { collabs: { receivedInvites: CollabItem[]; sentInvites: CollabItem[] }; bookings: BookingItem[]; slot: string | null; showToast: (m: string) => void; reload: () => void; }) {
  const [showInviteForm, setShowInviteForm] = useState(false);
  const [selClientId, setSelClientId] = useState("");
  const [selEventIds, setSelEventIds] = useState<string[]>([]);
  const [helperUsername, setHelperUsername] = useState("");
  const [helperName, setHelperName] = useState<string | null>(null);
  const [helperLookupLoading, setHelperLookupLoading] = useState(false);
  const [assignedWork, setAssignedWork] = useState("");
  const [sending, setSending] = useState(false);

  const confirmedBookings = bookings.filter((b) => ["CONFIRMED", "COMPLETED"].includes(b.status));
  const clientEvents = selClientId ? (confirmedBookings.find((b) => b.id === selClientId)?.events ?? []) : [];
  const allSelected = clientEvents.length > 0 && selEventIds.length === clientEvents.length;

  function toggleEvent(id: string) {
    setSelEventIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  }
  function toggleAll() {
    setSelEventIds(allSelected ? [] : clientEvents.map((e) => e.id));
  }

  async function lookupHelper(username: string) {
    if (username.length < 3) { setHelperName(null); return; }
    setHelperLookupLoading(true);
    try {
      const res = await sf(slot, `/api/artists/${username}/services`);
      if (res.ok) {
        const data = await safeJson<{ displayName?: string }>(res);
        setHelperName(data?.displayName ?? null);
      } else { setHelperName(null); }
    } finally { setHelperLookupLoading(false); }
  }

  async function sendInvite(e: React.FormEvent) {
    e.preventDefault();
    if (selEventIds.length === 0) { showToast("Select at least one event date"); return; }
    if (!helperUsername) { showToast("Enter the helper artist username"); return; }
    if (!assignedWork.trim()) { showToast("Describe the work for this helper"); return; }
    setSending(true);
    let sent = 0; let skipped = 0; let failed = 0;
    for (const eventId of selEventIds) {
      const res = await sf(slot, "/api/collaborations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, helperUsername, assignedWork, agreedPay: 0 }),
      });
      const d = await safeJson<{ error?: string }>(res);
      const errMsg = String(d?.error ?? "");
      if (res.status === 201) {
        sent++;
      } else if (errMsg.includes("already_invited") || errMsg.toLowerCase().includes("already")) {
        skipped++;
      } else if (!res.ok) {
        failed++;
        if (errMsg) showToast(errMsg);
      }
    }
    setSending(false);
    if (sent > 0 || skipped > 0) {
      const parts: string[] = [];
      if (sent > 0) parts.push(`${sent} invitation${sent > 1 ? "s" : ""} sent`);
      if (skipped > 0) parts.push(`${skipped} already invited`);
      showToast(parts.join(" · ") + (failed > 0 ? `, ${failed} failed` : "") + "!");
      setShowInviteForm(false);
      setSelClientId(""); setSelEventIds([]); setHelperUsername(""); setHelperName(null); setAssignedWork("");
      reload();
    } else if (failed > 0) {
      showToast("Could not send invitations. Check the event and helper username.");
    }
    setSending(false);

  }
  // Per-group selection: groupKey -> Set of selected invitation IDs
  const [selectedDayIds, setSelectedDayIds] = useState<Record<string, Set<string>>>({}); 

  function toggleDaySelection(groupKey: string, invId: string, pendingIds: string[]) {
    setSelectedDayIds((prev) => {
      const current = new Set(prev[groupKey] ?? pendingIds); // default: all pending selected
      if (current.has(invId)) { current.delete(invId); } else { current.add(invId); }
      return { ...prev, [groupKey]: current };
    });
  }

  function getGroupSelection(groupKey: string, pendingIds: string[]): Set<string> {
    // Default: all pending days selected
    return selectedDayIds[groupKey] ?? new Set(pendingIds);
  }


  async function respond(invitationId: string, status: "ACCEPTED" | "REJECTED") {
    const res = await sf(slot, "/api/collaborations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "RESPOND", invitationId, status }),
    });
    const d = await safeJson<{ invitation?: unknown }>(res);
    if (!res.ok) { showToast(String((d as Record<string, unknown>)?.error ?? "Could not respond")); return; }
    reload();
  }

  async function respondMultiple(groupKey: string, pendingInvs: CollabItem[], status: "ACCEPTED" | "REJECTED") {
    const sel = getGroupSelection(groupKey, pendingInvs.map((i) => i.id));
    const toProcess = pendingInvs.filter((i) => sel.has(i.id));
    if (toProcess.length === 0) { showToast("Select at least one day"); return; }
    for (const inv of toProcess) {
      await respond(inv.id, status);
    }
    const verb = status === "ACCEPTED" ? "Accepted" : "Declined";
    showToast(`${verb} ${toProcess.length} day${toProcess.length > 1 ? "s" : ""}!`);
    reload();
  }

  // Group sent invitations by client + helper so multiple dates appear under one card
  type HelperKey = string;
  const sentGrouped: Record<HelperKey, { helper: CollabItem["helper"]; clientName: string; invites: CollabItem[] }> = {};
  for (const inv of collabs.sentInvites) {
    const clientName = inv.event.booking?.clientName ?? "Unknown Client";
    const helperKey = `${clientName}___${inv.helper?.username ?? "unknown"}`;
    if (!sentGrouped[helperKey]) sentGrouped[helperKey] = { helper: inv.helper, clientName, invites: [] };
    sentGrouped[helperKey].invites.push(inv);
  }

  function fmtDay(d: string) {
    return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-stone-900">Collaborations &amp; Helpers</h2>
          <p className="text-xs text-stone-400 mt-0.5">Invite another artist to assist on specific days of a confirmed booking.</p>
        </div>
        <Btn onClick={() => setShowInviteForm(!showInviteForm)}>
          <Plus className="h-4 w-4" />Invite Helper
        </Btn>
      </div>

      {/* ── Invite form ─────────────────────────────────────────────── */}
      {showInviteForm && (
        <Card className="p-5">
          <p className="text-sm font-bold text-stone-900 mb-5">Invite a Helper Artist</p>
          <form onSubmit={sendInvite} className="space-y-5">

            {/* Step 1: Choose client */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-stone-600">1. Choose Client *</label>
              <select
                value={selClientId}
                onChange={(e) => { setSelClientId(e.target.value); setSelEventIds([]); }}
                required
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-sm focus:border-[#6b0f2b] focus:outline-none focus:ring-2 focus:ring-[#6b0f2b]/10"
              >
                <option value="">— Select a confirmed client —</option>
                {confirmedBookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.clientName}{b.occasion ? ` — ${b.occasion}` : ""}{b.city ? ` · ${b.city}` : ""}
                  </option>
                ))}
              </select>
            </div>

            {/* Step 2: Choose event days (checkboxes) */}
            {selClientId && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-stone-600">2. Choose Event Days *</label>
                  {clientEvents.length > 1 && (
                    <button type="button" onClick={toggleAll}
                      className="text-xs font-semibold text-[#6b0f2b] hover:underline">
                      {allSelected ? "Deselect All" : "Select All Days"}
                    </button>
                  )}
                </div>
                {clientEvents.length === 0 ? (
                  <p className="text-xs text-amber-600 rounded-xl bg-amber-50 border border-amber-100 px-4 py-2.5">
                    No event dates added yet. Add dates in the Bookings tab first.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {clientEvents
                      .slice()
                      .sort((a, z) => new Date(a.eventDate).getTime() - new Date(z.eventDate).getTime())
                      .map((ev) => {
                        const checked = selEventIds.includes(ev.id);
                        return (
                          <label key={ev.id}
                            className={`flex items-center gap-3 rounded-xl border px-4 py-3 cursor-pointer transition select-none ${checked ? "border-[#6b0f2b] bg-[#6b0f2b]/5" : "border-stone-200 bg-white hover:border-[#c8963e]/50 hover:bg-amber-50/30"}`}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleEvent(ev.id)}
                              className="h-4 w-4 rounded accent-[#6b0f2b] flex-shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-stone-900 leading-snug">{ev.title}</p>
                              <p className="text-xs text-stone-500 mt-0.5">
                                {fmtDay(ev.eventDate)}{ev.venue ? ` · ${ev.venue}` : ""}
                              </p>
                            </div>
                            {checked && <CheckCircle2 className="h-4 w-4 text-[#6b0f2b] flex-shrink-0" />}
                          </label>
                        );
                      })}
                  </div>
                )}
                {selEventIds.length > 0 && (
                  <p className="text-xs text-[#6b0f2b] font-medium">
                    {selEventIds.length} day{selEventIds.length > 1 ? "s" : ""} selected
                  </p>
                )}
              </div>
            )}

            {/* Step 3: Helper username */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-stone-600">3. Helper Artist Username *</label>
              <div className="relative">
                <input
                  type="text"
                  value={helperUsername}
                  onChange={(e) => {
                    const val = e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "");
                    setHelperUsername(val);
                    setHelperName(null);
                  }}
                  onBlur={() => lookupHelper(helperUsername)}
                  placeholder="e.g. priya_artist"
                  required
                  className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 pr-36 text-sm focus:border-[#6b0f2b] focus:outline-none focus:ring-2 focus:ring-[#6b0f2b]/10"
                />
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  {helperLookupLoading && <span className="text-xs text-stone-400">Looking up...</span>}
                  {!helperLookupLoading && helperName && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3 w-3" />{helperName}
                    </span>
                  )}
                  {!helperLookupLoading && helperUsername.length >= 3 && !helperName && (
                    <span className="text-xs text-red-400">Not found</span>
                  )}
                </div>
              </div>
              <p className="text-xs text-stone-400">The other artist must already have a Shringar Book account.</p>
            </div>

            {/* Step 4: Assigned work */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-stone-600">4. Work Assigned *</label>
              <input
                type="text"
                value={assignedWork}
                onChange={(e) => setAssignedWork(e.target.value)}
                placeholder="e.g. Mehndi for 4 people, Hairstyling for Siders"
                required
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-sm focus:border-[#6b0f2b] focus:outline-none focus:ring-2 focus:ring-[#6b0f2b]/10"
              />
            </div>

            <div className="flex gap-2 pt-1">
              <Btn type="submit" disabled={selEventIds.length === 0 || !helperUsername || !assignedWork.trim() || sending}>
                {sending ? "Sending..." : `Send Invitation${selEventIds.length > 1 ? ` (${selEventIds.length} days)` : ""}`}
              </Btn>
              <Btn variant="ghost" type="button" onClick={() => { setShowInviteForm(false); setSelClientId(""); setSelEventIds([]); setHelperUsername(""); setHelperName(null); setAssignedWork(""); }}>
                Cancel
              </Btn>
            </div>
          </form>
        </Card>
      )}

      {/* ── Helpers I invited — grouped by client + helper ──────────── */}
      {collabs.sentInvites.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-stone-500 uppercase tracking-wider mb-3">Helpers on My Events</p>
          <div className="space-y-3">
            {Object.values(sentGrouped).map((group) => (
              <Card key={`${group.clientName}-${group.helper?.username}`} className="overflow-hidden">
                {/* Client header */}
                <div className="border-b border-stone-100 bg-stone-50/60 px-5 py-3 flex items-center justify-between">
                  <p className="text-sm font-bold text-stone-900">{group.clientName}</p>
                  <span className="text-xs text-stone-400">{group.invites.length} day{group.invites.length > 1 ? "s" : ""}</span>
                </div>
                {/* Helper info */}
                <div className="px-5 pt-4 pb-3">
                  <div className="flex items-center gap-2 flex-wrap mb-3">
                    <div className="h-8 w-8 rounded-full bg-[#6b0f2b]/10 flex items-center justify-center flex-shrink-0">
                      <span className="text-xs font-bold text-[#6b0f2b]">
                        {(group.helper?.displayName ?? group.helper?.username ?? "?")[0].toUpperCase()}
                      </span>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-stone-900 leading-none">
                        {group.helper?.displayName ?? `@${group.helper?.username}`}
                      </p>
                      <p className="text-xs text-stone-400 mt-0.5">@{group.helper?.username}</p>
                    </div>
                    {/* Show overall status - if any pending, show pending */}
                    <div className="flex gap-1 flex-wrap ml-1">
                      {Array.from(new Set(group.invites.map((i) => i.status))).map((s) => (
                        <Badge key={s} status={s} />
                      ))}
                    </div>
                  </div>
                  <p className="text-xs text-stone-600 mb-3">
                    Work: <span className="font-semibold text-stone-800">{group.invites[0].assignedWork}</span>
                  </p>
                  {/* Event date chips */}
                  <div className="flex flex-wrap gap-1.5">
                    {group.invites
                      .slice()
                      .sort((a, z) => new Date(a.event.eventDate).getTime() - new Date(z.event.eventDate).getTime())
                      .map((inv) => (
                        <span key={inv.id}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${inv.status === "ACCEPTED" ? "bg-emerald-50 border-emerald-200 text-emerald-700" : inv.status === "REJECTED" ? "bg-red-50 border-red-200 text-red-500 line-through" : "bg-stone-50 border-stone-200 text-stone-600"}`}>
                          <Calendar className="h-3 w-3 flex-shrink-0" />
                          {inv.event.title} {"·"} {fmtDay(inv.event.eventDate)}
                        </span>
                      ))}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* ── Invitations I received as a helper ──────────────────────── */}
      {collabs.receivedInvites.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-stone-500 uppercase tracking-wider mb-3">Events I Was Invited To Help</p>
          <div className="space-y-3">
            {/* Group received invites by client + main artist */}
            {(() => {
              const groups: Record<string, CollabItem[]> = {};
              for (const inv of collabs.receivedInvites) {
                const key = `${inv.event.booking?.clientName ?? "Client"}___${inv.event.mainArtist?.username ?? "unknown"}`;
                if (!groups[key]) groups[key] = [];
                groups[key].push(inv);
              }
              return Object.values(groups).map((grpInvs) => {
                const first = grpInvs[0];
                const clientName = first.event.booking?.clientName ?? "Client";
                const mainArtist = first.event.mainArtist;
                const pendingInvs = grpInvs.filter((i) => i.status === "PENDING");
                const groupKey = `${clientName}___${mainArtist?.username ?? "unknown"}`;
                const sel = getGroupSelection(groupKey, pendingInvs.map((i) => i.id));
                const selCount = pendingInvs.filter((i) => sel.has(i.id)).length;
                const sortedInvs = grpInvs.slice().sort((a, z) => new Date(a.event.eventDate).getTime() - new Date(z.event.eventDate).getTime());
                return (
                  <Card key={groupKey} className="overflow-hidden">
                    {/* Header */}
                    <div className="border-b border-stone-100 bg-stone-50/60 px-5 py-3 flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-bold text-stone-900">{clientName}</p>
                      <div className="flex gap-1 flex-wrap">
                        {Array.from(new Set(grpInvs.map((i) => i.status))).map((s) => <Badge key={s} status={s} />)}
                      </div>
                    </div>
                    <div className="px-5 pt-4 pb-4 space-y-3">
                      <p className="text-xs text-stone-500">
                        Invited by: <span className="font-semibold text-stone-700">{mainArtist?.displayName ?? `@${mainArtist?.username}`}</span>
                        {" "}<span className="text-stone-400">(@{mainArtist?.username})</span>
                      </p>
                      <p className="text-xs text-stone-600">
                        Your work: <span className="font-semibold text-stone-800">{first.assignedWork}</span>
                      </p>

                      {/* Day-by-day selection */}
                      <div className="space-y-2">
                        {pendingInvs.length > 0 && (
                          <p className="text-xs font-semibold text-stone-500">
                            Select the days you want to accept:
                          </p>
                        )}
                        <div className="space-y-1.5">
                          {sortedInvs.map((inv) => {
                            const isPending = inv.status === "PENDING";
                            const isSelected = isPending && sel.has(inv.id);
                            return (
                              <label key={inv.id}
                                className={`flex items-center gap-3 rounded-xl border px-4 py-3 transition select-none ${
                                  !isPending ? "cursor-default opacity-70" :
                                  isSelected ? "cursor-pointer border-[#6b0f2b] bg-[#6b0f2b]/5" :
                                  "cursor-pointer border-stone-200 bg-white hover:border-[#c8963e]/50"
                                }`}
                              >
                                {/* Checkbox — only for pending days */}
                                {isPending ? (
                                  <input type="checkbox" checked={isSelected}
                                    onChange={() => toggleDaySelection(groupKey, inv.id, pendingInvs.map((i) => i.id))}
                                    className="h-4 w-4 rounded accent-[#6b0f2b] flex-shrink-0"
                                  />
                                ) : (
                                  <span className={`h-4 w-4 rounded-full flex-shrink-0 flex items-center justify-center ${inv.status === "ACCEPTED" ? "bg-emerald-500" : "bg-red-400"}`}>
                                    {inv.status === "ACCEPTED" ?
                                      <CheckCircle2 className="h-3 w-3 text-white" /> :
                                      <XCircle className="h-3 w-3 text-white" />
                                    }
                                  </span>
                                )}
                                {/* Day label */}
                                <div className="flex-1 min-w-0">
                                  <p className={`text-sm font-semibold leading-snug ${
                                    inv.status === "REJECTED" ? "line-through text-stone-400" :
                                    inv.status === "ACCEPTED" ? "text-emerald-700" : "text-stone-900"
                                  }`}>
                                    {inv.event.title}
                                  </p>
                                  <p className="text-xs text-stone-400 mt-0.5">{fmtDay(inv.event.eventDate)}</p>
                                </div>
                                {/* Status or conflict badge */}
                                {!isPending && <Badge status={inv.status} />}
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      {/* Accept / Decline buttons */}
                      {pendingInvs.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {/* Accept selected days */}
                          <Btn
                            disabled={selCount === 0}
                            onClick={() => respondMultiple(groupKey, pendingInvs, "ACCEPTED")}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {selCount === pendingInvs.length
                              ? "Accept All"
                              : selCount === 0
                              ? "Accept"
                              : `Accept ${selCount} Day${selCount > 1 ? "s" : ""}`
                            }
                          </Btn>
                          {/* Decline selected days */}
                          <Btn variant="ghost"
                            disabled={selCount === 0}
                            onClick={() => respondMultiple(groupKey, pendingInvs, "REJECTED")}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            {selCount === pendingInvs.length ? "Decline All" : selCount === 0 ? "Decline" : `Decline ${selCount}`}
                          </Btn>
                          {/* Select all / none toggle */}
                          {pendingInvs.length > 1 && (
                            <button type="button"
                              className="text-xs font-semibold text-stone-400 hover:text-[#6b0f2b] transition"
                              onClick={() => {
                                const allSel = pendingInvs.every((i) => sel.has(i.id));
                                setSelectedDayIds((prev) => ({
                                  ...prev,
                                  [groupKey]: allSel ? new Set() : new Set(pendingInvs.map((i) => i.id)),
                                }));
                              }}
                            >
                              {pendingInvs.every((i) => sel.has(i.id)) ? "Deselect All" : "Select All"}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </Card>
                );
              });
            })()}
          </div>
        </div>
      )}

      {collabs.receivedInvites.length === 0 && collabs.sentInvites.length === 0 && (
        <Card className="p-10 text-center">
          <Users className="h-10 w-10 text-stone-300 mx-auto mb-3" />
          <p className="text-stone-500 text-sm font-medium">No collaborations yet.</p>
          <p className="text-xs text-stone-400 mt-1">Invite another registered artist to help at your confirmed events.</p>
        </Card>
      )}
    </div>
  );
}
// --- BILLING TAB --------------------------------------------------------------
function BillingTab({ invoices, bookings, profile, slot, showToast, reload }: { invoices: InvoiceRecord[]; bookings: BookingItem[]; profile: Profile; slot: string | null; showToast: (m: string) => void; reload: () => void; }) {
  const [showCreate, setShowCreate] = useState(false);
  const [selBookingId, setSelBookingId] = useState("");
  const [manualItems, setManualItems] = useState([{ serviceName: "", artistName: profile.displayName, participant: "", quantity: 1, unitPrice: 0 }]);
  const [discount, setDiscount] = useState(0);
  const [travelFee, setTravelFee] = useState(0);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [payForm, setPayForm] = useState({ amount: "", method: "CASH", reference: "", notes: "" });
  const [payFor, setPayFor] = useState<string | null>(null);
  const [waMsg, setWaMsg] = useState<{ message: string; url: string } | null>(null);

  async function createInvoice(e: React.FormEvent) {
    e.preventDefault();
    if (!selBookingId) { showToast("Select a booking"); return; }
    const items = manualItems.filter((i) => i.serviceName && i.unitPrice > 0);
    const res = await sf(slot, "/api/invoices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookingId: selBookingId, items, discount, travelFee }) });
    if (!res.ok) { showToast("Could not create invoice"); return; }
    showToast("Invoice created!"); setShowCreate(false); reload();
  }

  async function recordPayment(invoiceId: string) {
    if (!payForm.amount) { showToast("Enter payment amount"); return; }
    const res = await sf(slot, "/api/invoices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "RECORD_PAYMENT", invoiceId, payment: payForm }) });
    if (!res.ok) { showToast("Could not record payment"); return; }
    showToast("Payment recorded!"); setPayFor(null); setPayForm({ amount: "", method: "CASH", reference: "", notes: "" }); reload();
  }

  async function finalizeInvoice(invoiceId: string) {
    const res = await sf(slot, "/api/invoices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "FINALIZE", invoiceId }) });
    if (res.ok) { showToast("Invoice finalized!"); reload(); }
  }

  async function getWhatsApp(invoiceId: string) {
    const res = await sf(slot, "/api/invoices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "WHATSAPP", invoiceId }) });
    if (res.ok) { const d = await safeJson<{message:string;url:string}>(res); if(d) setWaMsg(d); }
  }

  const confirmedBookings = bookings.filter((b) => ["CONFIRMED","COMPLETED"].includes(b.status));

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <SectionTitle>Billing & Payments</SectionTitle>
        <Btn className="ml-auto" onClick={() => setShowCreate(!showCreate)}><Plus className="h-4 w-4" />New Invoice</Btn>
      </div>

      {/* WhatsApp modal */}
      {waMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <Card className="w-full max-w-lg p-5">
            <div className="flex items-center justify-between mb-4">
              <p className="font-bold text-stone-900">WhatsApp Bill Message</p>
              <button onClick={() => setWaMsg(null)}><X className="h-5 w-5 text-stone-400" /></button>
            </div>
            <pre className="text-xs text-stone-700 whitespace-pre-wrap rounded-xl bg-stone-50 border border-stone-200 p-4 max-h-64 overflow-y-auto">{waMsg.message}</pre>
            <div className="flex gap-3 mt-4">
              <a href={waMsg.url} target="_blank" rel="noopener noreferrer" className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
                <MessageCircle className="h-4 w-4" />Open WhatsApp
              </a>
              <Btn variant="ghost" onClick={() => { navigator.clipboard.writeText(waMsg.message); showToast("Copied!"); }}>Copy Text</Btn>
            </div>
          </Card>
        </div>
      )}

      {showCreate && (
        <Card className="p-5">
          <p className="text-sm font-bold text-stone-900 mb-4">Create New Invoice</p>
          <form onSubmit={createInvoice} className="space-y-4">
            <Select label="Booking *" value={selBookingId} onChange={(e) => setSelBookingId(e.target.value)} required>
              <option value="">— Select booking —</option>
              {confirmedBookings.map((b) => <option key={b.id} value={b.id}>{b.clientName} {" · "} {b.occasion} ({b.city})</option>)}
            </Select>
            <div className="space-y-3">
              {manualItems.map((item, idx) => (
                <div key={idx} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <Input placeholder="Service name" value={item.serviceName} onChange={(e) => setManualItems((p) => p.map((x, i) => i === idx ? { ...x, serviceName: e.target.value } : x))} className="sm:col-span-2" />
                  <Input placeholder="Person (optional)" value={item.participant} onChange={(e) => setManualItems((p) => p.map((x, i) => i === idx ? { ...x, participant: e.target.value } : x))} />
                  <div className="flex gap-1">
                    <Input type="number" placeholder="Qty" value={String(item.quantity)} onChange={(e) => setManualItems((p) => p.map((x, i) => i === idx ? { ...x, quantity: Number(e.target.value) } : x))} />
                    <Input type="number" placeholder="\u20B9" value={String(item.unitPrice)} onChange={(e) => setManualItems((p) => p.map((x, i) => i === idx ? { ...x, unitPrice: Number(e.target.value) } : x))} />
                    {manualItems.length > 1 && <button type="button" onClick={() => setManualItems((p) => p.filter((_, i) => i !== idx))} className="rounded-lg p-2 text-red-400 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>}
                  </div>
                </div>
              ))}
              <button type="button" onClick={() => setManualItems((p) => [...p, { serviceName: "", artistName: profile.displayName, participant: "", quantity: 1, unitPrice: 0 }])} className="text-xs font-semibold text-[#6b0f2b] hover:underline">+ Add Line</button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Discount (?)" type="number" value={String(discount)} onChange={(e) => setDiscount(Number(e.target.value))} />
              <Input label="Travel Fee (?)" type="number" value={String(travelFee)} onChange={(e) => setTravelFee(Number(e.target.value))} />
            </div>
            <div className="flex gap-2">
              <Btn type="submit">Create Invoice</Btn>
              <Btn variant="ghost" type="button" onClick={() => setShowCreate(false)}>Cancel</Btn>
            </div>
          </form>
        </Card>
      )}

      {invoices.length === 0 ? (
        <Card className="p-10 text-center">
          <IndianRupee className="h-10 w-10 text-stone-300 mx-auto mb-3" />
          <p className="text-stone-500 text-sm">No invoices yet. Confirm a booking and create your first invoice.</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {invoices.map((inv) => {
            const bal = inv.balanceDue;
            return (
              <Card key={inv.id} className="overflow-hidden">
                <div className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-start gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-stone-900">{inv.booking.clientName}</p>
                        <Badge status={inv.status} />
                        <span className="text-xs text-stone-400">{inv.invoiceNumber}</span>
                      </div>
                      <p className="text-xs text-stone-500 mt-1">{inv.booking.occasion} {" · "} {inv.booking.city}</p>
                      <div className="mt-2 flex flex-wrap gap-4 text-sm">
                        <span>Total: <strong className="text-stone-900">{fmtMoney(inv.grandTotal)}</strong></span>
                        <span>Paid: <strong className="text-emerald-600">{fmtMoney(inv.amountPaid)}</strong></span>
                        {bal > 0 && <span>Due: <strong className="text-red-500">{fmtMoney(bal)}</strong></span>}
                      </div>
                    </div>
                    <button onClick={() => setExpanded(expanded === inv.id ? null : inv.id)} className="rounded-xl border border-stone-200 p-2 hover:bg-stone-50">
                      {expanded === inv.id ? <ChevronUp className="h-4 w-4 text-stone-500" /> : <ChevronDown className="h-4 w-4 text-stone-500" />}
                    </button>
                  </div>
                </div>
                {expanded === inv.id && (
                  <div className="border-t border-stone-100 bg-stone-50/50 p-4 sm:p-5 space-y-5">
                    {/* Line items */}
                    <div>
                      <p className="text-xs font-semibold text-stone-500 uppercase tracking-wider mb-2">Service Items</p>
                      <div className="rounded-xl border border-stone-200 overflow-hidden">
                        <table className="w-full text-sm">
                          <thead className="bg-stone-50"><tr>{["Service","By","For","Qty","Amount"].map((h)=><th key={h} className="px-3 py-2 text-left text-xs font-semibold text-stone-500">{h}</th>)}</tr></thead>
                          <tbody className="divide-y divide-stone-100">
                            {inv.items.map((item, idx) => (
                              <tr key={idx}><td className="px-3 py-2 text-stone-800">{item.serviceName}</td><td className="px-3 py-2 text-stone-500">{item.artistName}</td><td className="px-3 py-2 text-stone-500">{item.participant || "&middot;"}</td><td className="px-3 py-2 text-stone-500">{item.quantity}</td><td className="px-3 py-2 font-semibold text-stone-900">{fmtMoney(item.totalPrice)}</td></tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="mt-2 flex flex-col items-end gap-1 text-sm">
                        {inv.discount > 0 && <span className="text-red-500">Discount: -{fmtMoney(inv.discount)}</span>}
                        {inv.travelFee > 0 && <span>Travel: {fmtMoney(inv.travelFee)}</span>}
                        <span className="font-bold text-stone-900">Grand Total: {fmtMoney(inv.grandTotal)}</span>
                      </div>
                    </div>
                    {/* Payments */}
                    {inv.payments.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold text-stone-500 uppercase tracking-wider mb-2">Payments Received</p>
                        <div className="space-y-1.5">
                          {inv.payments.map((p) => (
                            <div key={p.id} className="flex items-center justify-between rounded-xl bg-emerald-50 border border-emerald-100 px-3 py-2 text-sm">
                              <span className="text-stone-700">{p.method} {" · "} {fmt(p.paymentDate)}{p.reference ? ` \u00B7 ${p.reference}` : ""}</span>
                              <span className="font-bold text-emerald-700">{fmtMoney(p.amount)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {/* Actions */}
                    <div className="flex flex-wrap gap-2">
                      {inv.status === "DRAFT" && <Btn onClick={() => finalizeInvoice(inv.id)}><FileText className="h-3.5 w-3.5" />Finalize</Btn>}
                      <Btn variant="ghost" onClick={() => setPayFor(payFor === inv.id ? null : inv.id)}><IndianRupee className="h-3.5 w-3.5" />Record Payment</Btn>
                      <Btn variant="gold" onClick={() => getWhatsApp(inv.id)}><MessageCircle className="h-3.5 w-3.5" />WhatsApp Bill</Btn>
                    </div>
                    {payFor === inv.id && (
                      <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
                        <p className="text-sm font-bold text-stone-900">Record Payment</p>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Input label="Amount (?) *" type="number" value={payForm.amount} onChange={(e) => setPayForm((p) => ({ ...p, amount: e.target.value }))} />
                          <Select label="Method" value={payForm.method} onChange={(e) => setPayForm((p) => ({ ...p, method: e.target.value }))}>
                            <option value="CASH">Cash</option><option value="UPI">UPI</option><option value="BANK_TRANSFER">Bank Transfer</option><option value="OTHER">Other</option>
                          </Select>
                          <Input label="Reference / UTR (optional)" value={payForm.reference} onChange={(e) => setPayForm((p) => ({ ...p, reference: e.target.value }))} placeholder="UPI transaction ID" />
                          <Input label="Notes (optional)" value={payForm.notes} onChange={(e) => setPayForm((p) => ({ ...p, notes: e.target.value }))} />
                        </div>
                        <div className="flex gap-2">
                          <Btn onClick={() => recordPayment(inv.id)}>Save Payment</Btn>
                          <Btn variant="ghost" onClick={() => setPayFor(null)}>Cancel</Btn>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

// --- PROFILE TAB --------------------------------------------------------------
function ProfileTab({ profile, slot, showToast, reload }: { profile: Profile; slot: string | null; showToast: (m: string) => void; reload: () => void; }) {
  const [form, setForm] = useState({ displayName: profile.displayName, bio: profile.bio ?? "", city: profile.city ?? "", state: profile.state ?? "", serviceAreas: profile.serviceAreas ?? "", experienceYears: String(profile.experienceYears), isPublished: profile.isPublished, showPhonePublic: profile.showPhonePublic });
  const [pwdForm, setPwdForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [section, setSection] = useState<"info" | "security">("info");

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    const res = await sf(slot, "/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, experienceYears: Number(form.experienceYears) }) });
    if (res.ok) { showToast("Profile saved!"); reload(); } else { showToast("Could not save"); }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pwdForm.newPassword !== pwdForm.confirmPassword) { showToast("Passwords don't match"); return; }
    const res = await sf(slot, "/api/auth/change-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(pwdForm) });
    const d = await safeJson(res);
    if (res.ok) { showToast("Password changed!"); setPwdForm({ currentPassword: "", newPassword: "", confirmPassword: "" }); } else { showToast(String(d?.error ?? "Failed")); }
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <div className="flex gap-2">
        <button onClick={() => setSection("info")} className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${section === "info" ? "bg-[#6b0f2b] text-white" : "border border-stone-200 bg-white text-stone-600 hover:bg-stone-50"}`}>Profile Info</button>
        <button onClick={() => setSection("security")} className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${section === "security" ? "bg-[#6b0f2b] text-white" : "border border-stone-200 bg-white text-stone-600 hover:bg-stone-50"}`}>Security</button>
      </div>

      {section === "info" && (
        <Card className="p-5">
          <p className="text-sm font-bold text-stone-900 mb-4">Public Profile Details</p>
          <form onSubmit={saveProfile} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Display Name *" value={form.displayName} onChange={(e) => setForm((p) => ({ ...p, displayName: e.target.value }))} required />
              <Input label="City" value={form.city} onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))} />
              <Input label="State" value={form.state} onChange={(e) => setForm((p) => ({ ...p, state: e.target.value }))} />
              <Input label="Years of Experience" type="number" min="0" max="50" value={form.experienceYears} onChange={(e) => setForm((p) => ({ ...p, experienceYears: e.target.value }))} />
            </div>
            <Textarea label="Professional Bio (shown on your public profile)" value={form.bio} onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))} rows={4} placeholder="Tell clients about your work, experience and style..." />
            <Input label="Service Areas (cities where you work)" value={form.serviceAreas} onChange={(e) => setForm((p) => ({ ...p, serviceAreas: e.target.value }))} placeholder="e.g. Ahmedabad, Surat, Vadodara" />
            <div className="flex flex-col gap-3 pt-2 border-t border-stone-100">
              <label className="flex items-center gap-3 cursor-pointer">
                <div className={`relative h-6 w-11 rounded-full transition ${form.isPublished ? "bg-emerald-500" : "bg-stone-300"}`} onClick={() => setForm((p) => ({ ...p, isPublished: !p.isPublished }))}>
                  <span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-all ${form.isPublished ? "left-6" : "left-1"}`} />
                </div>
                <div>
                  <p className="text-sm font-semibold text-stone-900">Visible in Public Marketplace</p>
                  <p className="text-xs text-stone-400">Other people can find and view your profile</p>
                </div>
              </label>
              <label className="flex items-center gap-3 cursor-pointer">
                <div className={`relative h-6 w-11 rounded-full transition ${form.showPhonePublic ? "bg-emerald-500" : "bg-stone-300"}`} onClick={() => setForm((p) => ({ ...p, showPhonePublic: !p.showPhonePublic }))}>
                  <span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-all ${form.showPhonePublic ? "left-6" : "left-1"}`} />
                </div>
                <div>
                  <p className="text-sm font-semibold text-stone-900">Show Phone Number Publicly</p>
                  <p className="text-xs text-stone-400">Clients can see your contact number on your profile</p>
                </div>
              </label>
            </div>
            <div className="flex gap-2 items-center">
              <Btn type="submit">Save Changes</Btn>
              {profile.isPublished && (
                <Link href={`/artist/${profile.username}`} target="_blank" className="inline-flex items-center gap-1.5 text-sm font-medium text-[#6b0f2b] hover:underline">
                  <ExternalLink className="h-4 w-4" />View Public Profile
                </Link>
              )}
            </div>
          </form>
        </Card>
      )}

      {section === "security" && (
        <Card className="p-5">
          <p className="text-sm font-bold text-stone-900 mb-1">Account Details</p>
          <div className="text-sm text-stone-500 mb-5 space-y-1">
            <p>Email: <span className="font-medium text-stone-700">{profile.user.email}</span></p>
            <p>Phone: <span className="font-medium text-stone-700">{profile.user.phone}</span></p>
            <p>Username: <span className="font-medium text-stone-700">@{profile.username}</span></p>
          </div>
          <p className="text-sm font-bold text-stone-900 mb-4">Change Password</p>
          <form onSubmit={changePassword} className="space-y-3 max-w-sm">
            <Input label="Current Password" type="password" value={pwdForm.currentPassword} onChange={(e) => setPwdForm((p) => ({ ...p, currentPassword: e.target.value }))} required />
            <Input label="New Password" type="password" value={pwdForm.newPassword} onChange={(e) => setPwdForm((p) => ({ ...p, newPassword: e.target.value }))} required />
            <Input label="Confirm New Password" type="password" value={pwdForm.confirmPassword} onChange={(e) => setPwdForm((p) => ({ ...p, confirmPassword: e.target.value }))} required />
            <Btn type="submit">Change Password</Btn>
          </form>
        </Card>
      )}
    </div>
  );
}


export default function ArtistDashboardPage() {
  return (
    <Suspense fallback={
      <div className="flex min-h-screen items-center justify-center bg-shringar-pattern">
        <div className="text-center space-y-3">
          <Sparkles className="h-10 w-10 text-[#c8963e] mx-auto animate-pulse" />
          <p className="text-stone-500 text-sm">Loading your CRM...</p>
        </div>
      </div>
    }>
      <ArtistDashboardInner />
    </Suspense>
  );
}
