"use client";
import { useEffect, useState, useCallback, useRef, Suspense } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Sparkles, LogOut, Home, Calendar, Users, IndianRupee, Briefcase,
  MessageCircle, UserCog, Bell, Plus,
  Copy, Check, Eye, EyeOff, ExternalLink, X, ChevronDown, ChevronUp,
  CheckCircle2, XCircle, FileText, AlertCircle, TrendingUp, Link2, UserPlus,
} from "lucide-react";
import { INDIAN_WEDDING_SERVICE_CATALOG, getCatalogCategory, CATEGORY_ORDER } from "@/lib/serviceCatalog";
import { authFetch, clearTabToken, hasTabToken, UNAUTHORIZED_EVENT } from "@/lib/session";
import BookingsTab from "./_components/BookingsTab";
import ClientsTab from "./_components/ClientsTab";
import CalendarTab from "./_components/CalendarTab";
import {
  api, errMsg, fmt, fmtDay, fmtMoney, todayKey, Badge, Btn, Card, Input, SameDayList, SectionTitle, Select, Textarea,
  type AvailBlock, type BookingItem, type CalEvent, type ClientItem, type CollabData, type CollabItem,
  type InvoiceRecord, type NavSection, type Notification, type Profile, type ServiceItem,
} from "./_lib/ui";

/** Safely parse JSON — returns null on empty body or parse error */
async function safeJson<T = Record<string, unknown>>(res: Response): Promise<T | null> {
  try { const t = await res.text(); return t.trim() ? (JSON.parse(t) as T) : null; } catch { return null; }
}

const NAV: [NavSection, string, typeof Home][] = [
  ["overview", "Overview", Home],
  ["bookings", "Bookings", Calendar],
  ["clients", "Clients", Users],
  ["calendar", "Calendar", Calendar],
  ["services", "Services", Briefcase],
  ["collaborations", "Helpers", Users],
  ["billing", "Billing", IndianRupee],
  ["profile", "Profile", UserCog],
];

// --- Main Component -----------------------------------------------------------
function ArtistDashboardInner() {
  const router = useRouter();
  const [nav, setNav] = useState<NavSection>("overview");
  const [focusBookingId, setFocusBookingId] = useState<string | null>(null);
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [collabs, setCollabs] = useState<CollabData>({ receivedInvites: [], sentInvites: [], sameDay: [] });
  const [calBlocks, setCalBlocks] = useState<AvailBlock[]>([]);
  const [calEvents, setCalEvents] = useState<CalEvent[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [copied, setCopied] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [calMonth, setCalMonth] = useState<Date>(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });
  const loadingRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  }, []);

  const goToLogin = useCallback(() => router.replace("/login"), [router]);

  const loadAll = useCallback(async (silent = false) => {
    if (loadingRef.current) return; // never run two refreshes at once
    loadingRef.current = true;
    if (!silent) setLoading(true);
    try {
      const me = await api<{ profile: Profile }>("/api/auth/me");
      if (!me.ok || !me.data?.profile) {
        if (me.status === 401 || me.status === 403) goToLogin();
        return;
      }
      setProfile(me.data.profile);
      const [b, c, s, i, col, n] = await Promise.all([
        api<{ bookings: BookingItem[] }>("/api/bookings"),
        api<{ clients: ClientItem[] }>("/api/clients"),
        api<{ services: ServiceItem[] }>("/api/services"),
        api<{ invoices: InvoiceRecord[] }>("/api/invoices"),
        api<CollabData>("/api/collaborations"),
        api<{ notifications: Notification[] }>("/api/notifications"),
      ]);
      if (b.ok) setBookings(b.data?.bookings ?? []);
      if (c.ok) setClients(c.data?.clients ?? []);
      if (s.ok) setServices(s.data?.services ?? []);
      if (i.ok) setInvoices(i.data?.invoices ?? []);
      if (col.ok && col.data) setCollabs({ receivedInvites: col.data.receivedInvites ?? [], sentInvites: col.data.sentInvites ?? [], sameDay: col.data.sameDay ?? [] });
      if (n.ok) setNotifications(n.data?.notifications ?? []);
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [goToLogin]);

  const loadCalendar = useCallback(async (month: Date) => {
    const r = await api<{ blocks: AvailBlock[]; events: CalEvent[] }>(`/api/availability?year=${month.getFullYear()}&month=${month.getMonth() + 1}`);
    if (r.ok && r.data) { setCalBlocks(r.data.blocks ?? []); setCalEvents(r.data.events ?? []); }
  }, []);

  const reloadEverything = useCallback(() => {
    void loadAll(true);
    void loadCalendar(calMonth);
  }, [loadAll, loadCalendar, calMonth]);

  // Initial load — this tab must have its own login, otherwise go to /login.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!(await hasTabToken())) { if (!cancelled) goToLogin(); return; }
      if (!cancelled) void loadAll();
    })();
    return () => { cancelled = true; };
  }, [loadAll, goToLogin]);

  // Any request answered 401 (logged out, password changed, suspended) → login.
  useEffect(() => {
    window.addEventListener(UNAUTHORIZED_EVENT, goToLogin);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, goToLogin);
  }, [goToLogin]);

  // Calendar data when the calendar is open / month changes.
  useEffect(() => {
    if (nav !== "calendar") return;
    let cancelled = false;
    (async () => {
      const r = await api<{ blocks: AvailBlock[]; events: CalEvent[] }>(`/api/availability?year=${calMonth.getFullYear()}&month=${calMonth.getMonth() + 1}`);
      if (!cancelled && r.ok && r.data) { setCalBlocks(r.data.blocks ?? []); setCalEvents(r.data.events ?? []); }
    })();
    return () => { cancelled = true; };
  }, [nav, calMonth]);

  // Live-ish updates: refresh every 60s while this tab is visible, and right
  // away when the user comes back to the tab.
  useEffect(() => {
    const tick = () => { if (document.visibilityState === "visible") void loadAll(true); };
    const id = setInterval(tick, 60000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, [loadAll]);

  const openBooking = useCallback((bookingId: string) => {
    setFocusBookingId(bookingId);
    setNav("bookings");
    window.scrollTo({ top: 0 });
  }, []);

  async function logout() {
    await authFetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    await clearTabToken();
    router.replace("/login");
  }

  async function openNotifications() {
    const next = !showNotifs;
    setShowNotifs(next);
    if (next && notifications.some((n) => !n.isRead)) {
      const r = await api("/api/notifications", "PATCH", { markAllRead: true });
      if (r.ok) setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    }
  }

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
  const liveInvoices = invoices.filter((i) => i.status !== "CANCELLED");
  const totalRevenue = liveInvoices.reduce((s, i) => s + i.grandTotal, 0);
  const totalCollected = liveInvoices.reduce((s, i) => s + i.amountPaid, 0);
  const pendingHelperInvites = collabs.receivedInvites.filter((c) => c.status === "PENDING");

  return (
    <div className="min-h-screen bg-shringar-pattern text-[#2a181d]">
      {toast && (
        <div role="status" className="fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 rounded-2xl bg-[#6b0f2b] px-5 py-3 text-sm font-semibold text-white shadow-xl max-w-[90vw] text-center">
          {toast}
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-[#c8963e]/30 bg-[#6b0f2b]/95 backdrop-blur-md text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-2 font-bold text-amber-100">
            <Sparkles className="h-5 w-5 text-[#c8963e]" />
            <span className="hidden sm:inline">Shringar Book</span>
          </Link>
          <nav className="hidden md:flex items-center gap-1">
            {NAV.map(([k, label, Icon]) => (
              <button key={k} onClick={() => { setNav(k); setFocusBookingId(null); }}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${nav === k ? "bg-white/20 text-white" : "text-amber-100/70 hover:bg-white/10 hover:text-white"}`}>
                <Icon className="h-3.5 w-3.5" />{label}
              </button>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            {/* Which account THIS tab is using */}
            <span className="rounded-lg bg-white/10 px-2 py-1 text-xs text-amber-100" title={profile.user.email}>@{profile.username}</span>
            <button
              onClick={() => window.open("/login", "_blank", "noopener")}
              title="Log in another account in a new tab"
              className="hidden sm:flex items-center gap-1 rounded-xl border border-white/20 px-2.5 py-1.5 text-xs font-semibold text-amber-100 hover:bg-white/10">
              <UserPlus className="h-3.5 w-3.5" />Account
            </button>
            <div className="relative">
              <button onClick={openNotifications} aria-label="Notifications" className="relative rounded-xl p-2 hover:bg-white/10">
                <Bell className="h-4 w-4 text-amber-100" />
                {unreadCount > 0 && <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 px-1 rounded-full bg-red-500 text-[10px] font-bold text-white flex items-center justify-center">{unreadCount}</span>}
              </button>
              {showNotifs && (
                <div className="absolute right-0 top-10 w-80 rounded-2xl border border-stone-200 bg-white shadow-xl z-50 text-stone-900">
                  <div className="p-3 border-b border-stone-100 flex items-center justify-between">
                    <span className="text-sm font-bold">Notifications</span>
                    <button aria-label="Close" onClick={() => setShowNotifs(false)}><X className="h-4 w-4 text-stone-400" /></button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-stone-50">
                    {notifications.length === 0 ? <p className="p-4 text-xs text-stone-400 text-center">All caught up!</p> : notifications.map((n) => (
                      <div key={n.id} className={`px-4 py-3 ${!n.isRead ? "bg-amber-50" : ""}`}>
                        <p className="text-xs font-semibold text-stone-800">{n.title}</p>
                        <p className="text-xs text-stone-500 mt-0.5">{n.message}</p>
                        <p className="text-[10px] text-stone-400 mt-0.5">{fmt(n.createdAt)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <button onClick={logout} title="Log out this tab only"
              className="flex items-center gap-1.5 rounded-xl border border-white/20 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-white/10">
              <LogOut className="h-3.5 w-3.5" /><span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
        <div className="flex overflow-x-auto gap-1 px-4 pb-2 md:hidden">
          {NAV.map(([k, label, Icon]) => (
            <button key={k} onClick={() => { setNav(k); setFocusBookingId(null); }}
              className={`flex-shrink-0 flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${nav === k ? "bg-white/20 text-white" : "text-amber-100/60 hover:bg-white/10"}`}>
              <Icon className="h-3.5 w-3.5" />{label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 space-y-6">
        {nav === "overview" && <OverviewTab profile={profile} bookings={bookings} pendingHelperInvites={pendingHelperInvites} newEnquiries={newEnquiries} confirmedBookings={confirmedBookings} totalRevenue={totalRevenue} totalCollected={totalCollected} bookingUrl={bookingUrl} copied={copied} setCopied={setCopied} setNav={setNav} openBooking={openBooking} showToast={showToast} />}
        {nav === "bookings" && <BookingsTab key={focusBookingId ?? "all"} bookings={bookings} services={services} myArtistId={profile.id} artistName={profile.displayName} showToast={showToast} reload={reloadEverything} focusBookingId={focusBookingId} />}
        {nav === "clients" && <ClientsTab clients={clients} receivedInvites={collabs.receivedInvites} services={services} myArtistId={profile.id} showToast={showToast} reload={reloadEverything} openBooking={openBooking} />}
        {nav === "calendar" && <CalendarTab calMonth={calMonth} setCalMonth={setCalMonth} calBlocks={calBlocks} calEvents={calEvents} showToast={showToast} reload={() => loadCalendar(calMonth)} openBooking={openBooking} />}
        {nav === "services" && <ServicesTab services={services} showToast={showToast} reload={() => loadAll(true)} />}
        {nav === "collaborations" && <CollabTab collabs={collabs} bookings={bookings} showToast={showToast} reload={() => loadAll(true)} goToHelperJobs={() => setNav("clients")} />}
        {nav === "billing" && <BillingTab invoices={invoices} bookings={bookings} profile={profile} showToast={showToast} reload={() => loadAll(true)} />}
        {nav === "profile" && <ProfileTab profile={profile} showToast={showToast} reload={() => loadAll(true)} />}
      </main>
    </div>
  );
}

// --- OVERVIEW TAB -------------------------------------------------------------
function OverviewTab({ profile, bookings, pendingHelperInvites, newEnquiries, confirmedBookings, totalRevenue, totalCollected, bookingUrl, copied, setCopied, setNav, openBooking, showToast }: {
  profile: Profile; bookings: BookingItem[]; pendingHelperInvites: CollabItem[]; newEnquiries: BookingItem[]; confirmedBookings: BookingItem[]; totalRevenue: number; totalCollected: number; bookingUrl: string; copied: boolean; setCopied: (v: boolean) => void; setNav: (n: NavSection) => void; openBooking: (id: string) => void; showToast: (m: string) => void;
}) {
  const today = todayKey();
  const upcoming = bookings
    .filter((b) => b.status === "CONFIRMED")
    .flatMap((b) => b.events.filter((e) => e.eventDate.slice(0, 10) >= today).map((e) => ({ b, e })))
    .sort((x, y) => x.e.eventDate.localeCompare(y.e.eventDate))
    .slice(0, 6);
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
          {([["bookings","View Enquiries",Calendar,"sky"],["clients","Add Client",Users,"teal"],["billing","Create Invoice",IndianRupee,"amber"],["services","Manage Services",Briefcase,"purple"]] as const).map(([section, label, Icon]) => (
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
            {upcoming.map(({ b, e }) => (
                  <button key={e.id} onClick={() => openBooking(b.id)} className="w-full text-left flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="flex-shrink-0 rounded-xl bg-emerald-50 border border-emerald-100 p-2">
                      <Calendar className="h-4 w-4 text-emerald-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-stone-900 leading-snug">
                        {b.clientName} {" · "} {e.title}
                      </p>
                      <p className="text-xs text-stone-500 mt-0.5">
                        {fmtDay(e.eventDate)}{e.venue ? " · " + e.venue : ""}{e._count?.serviceRecords ? ` · ${e._count.serviceRecords} people/services` : ""}
                      </p>
                    </div>
                    <Badge status="CONFIRMED" />
                  </button>
            ))}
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
                <button onClick={() => openBooking(b.id)} className="text-xs font-semibold text-sky-700 hover:underline">Review →</button>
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
                  <p className="text-xs text-stone-500">{fmtDay(inv.event.eventDate)} {" · "} {inv.assignedWork}</p>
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

// --- SERVICES TAB -------------------------------------------------------------
function ServicesTab({ services, showToast, reload }: { services: ServiceItem[]; showToast: (m: string) => void; reload: () => void; }) {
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
    const res = await authFetch("/api/services", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: finalName, price: Number(form.price), pricingUnit: form.pricingUnit, isCustom: form.isCustom }),
    });
    if (!res.ok) { const d = await safeJson<{ error?: string }>(res); showToast(d?.error ?? "Could not add service"); return; }
    showToast(`Added "${finalName}"`);
    setShowForm(false);
    reload();
  }

  async function toggleActive(id: string, isActive: boolean) {
    const res = await authFetch("/api/services", {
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
function CollabTab({ collabs, bookings, showToast, reload, goToHelperJobs }: {
  collabs: CollabData; bookings: BookingItem[]; showToast: (m: string) => void; reload: () => void; goToHelperJobs: () => void;
}) {
  const [showInviteForm, setShowInviteForm] = useState(false);
  const [selBookingId, setSelBookingId] = useState("");
  const [selEventIds, setSelEventIds] = useState<string[]>([]);
  const [helperUsername, setHelperUsername] = useState("");
  const [helperName, setHelperName] = useState<string | null>(null);
  const [lookupState, setLookupState] = useState<"idle" | "loading" | "found" | "missing">("idle");
  const [assignedWork, setAssignedWork] = useState("");
  const [agreedPay, setAgreedPay] = useState("");
  const [sending, setSending] = useState(false);
  const [selected, setSelected] = useState<Record<string, string[]>>({});

  const eligible = bookings.filter((b) => !["CANCELLED", "REJECTED", "COMPLETED"].includes(b.status) && b.events.length > 0);
  const bookingEvents = eligible.find((b) => b.id === selBookingId)?.events ?? [];

  function resetForm() {
    setShowInviteForm(false); setSelBookingId(""); setSelEventIds([]); setHelperUsername("");
    setHelperName(null); setLookupState("idle"); setAssignedWork(""); setAgreedPay("");
  }

  async function lookupHelper(username: string) {
    if (username.length < 3) { setLookupState("idle"); setHelperName(null); return; }
    setLookupState("loading");
    const res = await fetch(`/api/artists/${encodeURIComponent(username)}/services`);
    const data = res.ok ? await safeJson<{ displayName?: string }>(res) : null;
    setHelperName(data?.displayName ?? null);
    setLookupState(data?.displayName ? "found" : "missing");
  }

  async function sendInvite(e: React.FormEvent) {
    e.preventDefault();
    if (selEventIds.length === 0) { showToast("Select at least one event day"); return; }
    setSending(true);
    let sent = 0, skipped = 0, failed = 0;
    let lastError = "";
    for (const eventId of selEventIds) {
      const r = await api<{ error?: string }>("/api/collaborations", "POST", {
        eventId, helperUsername, assignedWork, agreedPay: agreedPay ? Math.max(0, Math.round(Number(agreedPay))) : 0,
      });
      if (r.status === 201) sent++;
      else if (r.data?.error === "already_invited") skipped++;
      else { failed++; lastError = errMsg(r, "Could not send"); }
    }
    setSending(false);
    if (sent || skipped) {
      showToast([sent && `${sent} invitation${sent > 1 ? "s" : ""} sent`, skipped && `${skipped} already invited`, failed && `${failed} failed`].filter(Boolean).join(" · "));
      resetForm();
      reload();
    } else {
      showToast(lastError || "Could not send invitations");
    }
  }

  async function act(body: Record<string, unknown>, ok: string) {
    const r = await api("/api/collaborations", "POST", body);
    if (!r.ok) { showToast(errMsg(r, "Could not update")); return false; }
    if (ok) showToast(ok);
    return true;
  }

  async function respondGroup(groupKey: string, ids: string[], status: "ACCEPTED" | "REJECTED") {
    if (ids.length === 0) { showToast("Select at least one day"); return; }
    for (const id of ids) await act({ action: "RESPOND", invitationId: id, status }, "");
    showToast(`${status === "ACCEPTED" ? "Accepted" : "Declined"} ${ids.length} day${ids.length > 1 ? "s" : ""}`);
    setSelected((p) => ({ ...p, [groupKey]: [] }));
    reload();
  }

  type Group = { key: string; title: string; subtitle: string; invites: CollabItem[] };
  const group = (list: CollabItem[], who: (i: CollabItem) => string, subtitle: (i: CollabItem) => string): Group[] => {
    const map = new Map<string, Group>();
    for (const inv of list) {
      const key = `${inv.event.booking?.id ?? inv.event.id}::${who(inv)}`;
      const g = map.get(key) ?? { key, title: inv.event.booking?.clientName ?? "Client", subtitle: subtitle(inv), invites: [] };
      g.invites.push(inv);
      map.set(key, g);
    }
    return [...map.values()].map((g) => ({ ...g, invites: g.invites.sort((a, z) => a.event.eventDate.localeCompare(z.event.eventDate)) }));
  };
  const sentGroups = group(collabs.sentInvites, (i) => i.helper?.username ?? "", (i) => `Helper: ${i.helper?.displayName ?? ""} (@${i.helper?.username ?? ""})`);
  const receivedGroups = group(collabs.receivedInvites, (i) => i.event.mainArtist?.username ?? "", (i) => `Invited by ${i.event.mainArtist?.displayName ?? ""} (@${i.event.mainArtist?.username ?? ""})`);
  const sameDayFor = (date: string) => collabs.sameDay.filter((s) => s.date === date.slice(0, 10));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-stone-900">Helpers</h2>
          <p className="text-xs text-stone-400 mt-0.5">Invite another artist to help on some days of a booking, or answer invitations you received.</p>
        </div>
        <Btn onClick={() => (showInviteForm ? resetForm() : setShowInviteForm(true))}><Plus className="h-4 w-4" />Invite helper</Btn>
      </div>

      {showInviteForm && (
        <Card className="p-5">
          <form onSubmit={sendInvite} className="space-y-4">
            <Select label="1. Booking *" value={selBookingId} onChange={(e) => { setSelBookingId(e.target.value); setSelEventIds([]); }} required>
              <option value="">— Choose a booking —</option>
              {eligible.map((b) => <option key={b.id} value={b.id}>{b.clientName}{b.occasion ? ` — ${b.occasion}` : ""}{b.city ? ` · ${b.city}` : ""}</option>)}
            </Select>
            {selBookingId && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-stone-600">2. Days *</p>
                  {bookingEvents.length > 1 && (
                    <button type="button" className="text-xs font-semibold text-[#6b0f2b] hover:underline"
                      onClick={() => setSelEventIds(selEventIds.length === bookingEvents.length ? [] : bookingEvents.map((e) => e.id))}>
                      {selEventIds.length === bookingEvents.length ? "Deselect all" : "Select all"}
                    </button>
                  )}
                </div>
                {bookingEvents.map((ev) => {
                  const checked = selEventIds.includes(ev.id);
                  return (
                    <label key={ev.id} className={`flex items-center gap-3 rounded-xl border px-4 py-2.5 cursor-pointer ${checked ? "border-[#6b0f2b] bg-[#6b0f2b]/5" : "border-stone-200 bg-white"}`}>
                      <input type="checkbox" checked={checked} onChange={() => setSelEventIds((p) => (checked ? p.filter((x) => x !== ev.id) : [...p, ev.id]))} className="h-4 w-4 accent-[#6b0f2b]" />
                      <span className="text-sm"><strong>{ev.title}</strong> · {fmtDay(ev.eventDate)}{ev.venue ? ` · ${ev.venue}` : ""}</span>
                    </label>
                  );
                })}
              </div>
            )}
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-stone-600">3. Helper artist username *</label>
              <div className="relative">
                <input value={helperUsername} required placeholder="e.g. priya_artist"
                  onChange={(e) => { setHelperUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "")); setLookupState("idle"); }}
                  onBlur={() => lookupHelper(helperUsername)}
                  className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 pr-36 text-sm focus:border-[#6b0f2b] focus:outline-none" />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs">
                  {lookupState === "loading" && <span className="text-stone-400">Looking up…</span>}
                  {lookupState === "found" && <span className="text-emerald-700 font-semibold">✓ {helperName}</span>}
                  {lookupState === "missing" && <span className="text-red-500">Not found</span>}
                </span>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Input className="sm:col-span-2" label="4. Work assigned *" required value={assignedWork} onChange={(e) => setAssignedWork(e.target.value)} placeholder="e.g. Makeup for 4 siders" />
              <Input label="Agreed pay (₹)" type="number" min={0} value={agreedPay} onChange={(e) => setAgreedPay(e.target.value)} />
            </div>
            <div className="flex gap-2">
              <Btn type="submit" disabled={sending || selEventIds.length === 0 || !helperUsername || !assignedWork.trim()}>
                {sending ? "Sending…" : `Send invitation${selEventIds.length > 1 ? ` (${selEventIds.length} days)` : ""}`}
              </Btn>
              <Btn variant="ghost" onClick={resetForm}>Cancel</Btn>
            </div>
          </form>
        </Card>
      )}

      {/* Invitations I received */}
      {receivedGroups.length > 0 && (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <p className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Invitations I received</p>
            <button onClick={goToHelperJobs} className="text-xs font-semibold text-[#6b0f2b] hover:underline">Add the people you made ready → Clients · Helper jobs</button>
          </div>
          <div className="space-y-3">
            {receivedGroups.map((g) => {
              const pending = g.invites.filter((i) => i.status === "PENDING");
              const sel = selected[g.key] ?? pending.map((i) => i.id);
              return (
                <Card key={g.key} className="p-4 space-y-3">
                  <div>
                    <p className="font-bold text-stone-900">{g.title}</p>
                    <p className="text-xs text-stone-500">{g.subtitle} · Work: <span className="font-semibold text-stone-700">{g.invites[0].assignedWork}</span>{g.invites[0].agreedPay ? ` · Pay ${fmtMoney(g.invites[0].agreedPay)}` : ""}</p>
                  </div>
                  <div className="space-y-1.5">
                    {g.invites.map((inv) => {
                      const isPending = inv.status === "PENDING";
                      const others = isPending ? sameDayFor(inv.event.eventDate) : [];
                      return (
                        <div key={inv.id} className="rounded-xl border border-stone-200 bg-white px-3 py-2">
                          <div className="flex items-center gap-3">
                            {isPending ? (
                              <input type="checkbox" checked={sel.includes(inv.id)} className="h-4 w-4 accent-[#6b0f2b]"
                                onChange={() => setSelected((p) => ({ ...p, [g.key]: sel.includes(inv.id) ? sel.filter((x) => x !== inv.id) : [...sel, inv.id] }))} />
                            ) : inv.status === "ACCEPTED" ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <XCircle className="h-4 w-4 text-stone-400" />}
                            <span className="flex-1 text-sm"><strong>{inv.event.title}</strong> · {fmtDay(inv.event.eventDate)}{inv.event.venue ? ` · ${inv.event.venue}` : ""}</span>
                            <Badge status={inv.status} />
                            {inv.status === "ACCEPTED" && (
                              <button className="text-xs text-red-500 hover:underline" onClick={async () => { if (confirm("Withdraw from this day? The main artist will be told.")) { if (await act({ action: "WITHDRAW", invitationId: inv.id }, "Withdrawn")) reload(); } }}>Withdraw</button>
                            )}
                          </div>
                          {others.length > 0 && <div className="mt-2"><p className="text-[11px] text-stone-500 mb-1">You also have that day:</p><SameDayList items={others} /></div>}
                        </div>
                      );
                    })}
                  </div>
                  {pending.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      <Btn disabled={sel.length === 0} onClick={() => respondGroup(g.key, sel, "ACCEPTED")}><CheckCircle2 className="h-3.5 w-3.5" />Accept {sel.length === pending.length ? "all" : sel.length}</Btn>
                      <Btn variant="ghost" disabled={sel.length === 0} onClick={() => respondGroup(g.key, sel, "REJECTED")}><XCircle className="h-3.5 w-3.5" />Decline {sel.length === pending.length ? "all" : sel.length}</Btn>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Helpers on my events */}
      {sentGroups.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-stone-500 uppercase tracking-wider mb-3">Helpers on my bookings</p>
          <div className="space-y-3">
            {sentGroups.map((g) => (
              <Card key={g.key} className="p-4">
                <p className="font-bold text-stone-900">{g.title}</p>
                <p className="text-xs text-stone-500 mb-2">{g.subtitle} · Work: <span className="font-semibold text-stone-700">{g.invites[0].assignedWork}</span></p>
                <div className="flex flex-wrap gap-1.5">
                  {g.invites.map((inv) => (
                    <span key={inv.id} className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs ${inv.status === "ACCEPTED" ? "bg-emerald-50 border-emerald-200 text-emerald-800" : inv.status === "PENDING" ? "bg-amber-50 border-amber-200 text-amber-800" : "bg-stone-50 border-stone-200 text-stone-400 line-through"}`}>
                      {inv.event.title} · {fmtDay(inv.event.eventDate)}
                      {(inv.status === "PENDING" || inv.status === "ACCEPTED") && (
                        <button aria-label="Cancel invitation" title="Cancel invitation" className="hover:text-red-600"
                          onClick={async () => { if (confirm("Cancel this helper for this day?")) { if (await act({ action: "CANCEL", invitationId: inv.id }, "Invitation cancelled")) reload(); } }}>
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </Card>
            ))}
          </div>
          <p className="mt-2 text-xs text-stone-500">People your helpers made ready appear on each client (Clients) and booking (Bookings) for you to approve.</p>
        </div>
      )}

      {collabs.receivedInvites.length === 0 && collabs.sentInvites.length === 0 && (
        <Card className="p-10 text-center">
          <Users className="h-10 w-10 text-stone-300 mx-auto mb-3" />
          <p className="text-stone-500 text-sm font-medium">No helpers yet.</p>
          <p className="text-xs text-stone-400 mt-1">Invite another registered artist to help on your bookings.</p>
        </Card>
      )}
    </div>
  );
}

// --- BILLING TAB --------------------------------------------------------------
function BillingTab({ invoices, bookings, profile, showToast, reload }: { invoices: InvoiceRecord[]; bookings: BookingItem[]; profile: Profile; showToast: (m: string) => void; reload: () => void; }) {
  const [showCreate, setShowCreate] = useState(false);
  const [selBookingId, setSelBookingId] = useState("");
  const [source, setSource] = useState<"people" | "manual">("people");
  const [manualItems, setManualItems] = useState([{ serviceName: "", artistName: profile.displayName, participant: "", quantity: 1, unitPrice: 0 }]);
  const [discount, setDiscount] = useState(0);
  const [travelFee, setTravelFee] = useState(0);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [payForm, setPayForm] = useState({ amount: "", method: "CASH", reference: "", notes: "", paymentDate: todayKey() });
  const [payFor, setPayFor] = useState<string | null>(null);
  const [waMsg, setWaMsg] = useState<{ message: string; url: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function createInvoice(e: React.FormEvent) {
    e.preventDefault();
    if (!selBookingId) { showToast("Select a booking"); return; }
    const items = source === "manual"
      ? manualItems.filter((i) => i.serviceName.trim() && i.unitPrice > 0).map((i) => ({ ...i, quantity: Math.max(1, Math.round(i.quantity)), unitPrice: Math.round(i.unitPrice) }))
      : [];
    if (source === "manual" && items.length === 0) { showToast("Add at least one line with a price"); return; }
    setSaving(true);
    const r = await api("/api/invoices", "POST", { bookingId: selBookingId, items, discount, travelFee });
    setSaving(false);
    if (!r.ok) { showToast(errMsg(r, "Could not create invoice")); return; }
    showToast("Invoice created");
    setShowCreate(false);
    reload();
  }

  async function invoiceAction(invoiceId: string, action: "FINALIZE" | "CANCEL", ok: string) {
    const r = await api("/api/invoices", "POST", { action, invoiceId });
    if (!r.ok) { showToast(errMsg(r, "Could not update invoice")); return; }
    showToast(ok);
    reload();
  }

  async function recordPayment(invoiceId: string) {
    const amount = Math.round(Number(payForm.amount));
    if (!amount || amount <= 0) { showToast("Enter a payment amount"); return; }
    const r = await api("/api/invoices", "POST", { action: "RECORD_PAYMENT", invoiceId, payment: { ...payForm, amount } });
    if (!r.ok) { showToast(errMsg(r, "Could not record payment")); return; }
    showToast("Payment recorded");
    setPayFor(null);
    setPayForm({ amount: "", method: "CASH", reference: "", notes: "", paymentDate: todayKey() });
    reload();
  }

  async function getWhatsApp(invoiceId: string) {
    const r = await api<{ message: string; url: string }>("/api/invoices", "POST", { action: "WHATSAPP", invoiceId });
    if (r.ok && r.data) setWaMsg(r.data); else showToast(errMsg(r, "Could not build message"));
  }

  const billable = bookings.filter((b) => !["CANCELLED", "REJECTED"].includes(b.status));

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <SectionTitle>Billing & Payments</SectionTitle>
        <Btn className="ml-auto" onClick={() => setShowCreate(!showCreate)}><Plus className="h-4 w-4" />New invoice</Btn>
      </div>

      {waMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm" onClick={() => setWaMsg(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg">
            <Card className="p-5 bg-white">
              <div className="flex items-center justify-between mb-4">
                <p className="font-bold text-stone-900">WhatsApp bill message</p>
                <button aria-label="Close" onClick={() => setWaMsg(null)}><X className="h-5 w-5 text-stone-400" /></button>
              </div>
              <pre className="text-xs text-stone-700 whitespace-pre-wrap rounded-xl bg-stone-50 border border-stone-200 p-4 max-h-64 overflow-y-auto">{waMsg.message}</pre>
              <div className="flex gap-3 mt-4">
                <a href={waMsg.url} target="_blank" rel="noopener noreferrer" className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
                  <MessageCircle className="h-4 w-4" />Open WhatsApp
                </a>
                <Btn variant="ghost" onClick={() => { navigator.clipboard.writeText(waMsg.message); showToast("Copied!"); }}>Copy text</Btn>
              </div>
            </Card>
          </div>
        </div>
      )}

      {showCreate && (
        <Card className="p-5">
          <form onSubmit={createInvoice} className="space-y-4">
            <Select label="Booking *" value={selBookingId} onChange={(e) => setSelBookingId(e.target.value)} required>
              <option value="">— Select booking —</option>
              {billable.map((b) => <option key={b.id} value={b.id}>{b.clientName}{b.occasion ? ` · ${b.occasion}` : ""}{b.city ? ` (${b.city})` : ""}</option>)}
            </Select>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="radio" checked={source === "people"} onChange={() => setSource("people")} className="accent-[#6b0f2b]" />From approved people & services (you + helpers)</label>
              <label className="flex items-center gap-2"><input type="radio" checked={source === "manual"} onChange={() => setSource("manual")} className="accent-[#6b0f2b]" />Type lines myself</label>
            </div>
            {source === "manual" && (
              <div className="space-y-2">
                {manualItems.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2">
                    <input placeholder="Service" value={item.serviceName} onChange={(e) => setManualItems((p) => p.map((x, i) => (i === idx ? { ...x, serviceName: e.target.value } : x)))} className="col-span-12 sm:col-span-5 rounded-xl border border-stone-200 px-3 py-2 text-sm" />
                    <input placeholder="For whom" value={item.participant} onChange={(e) => setManualItems((p) => p.map((x, i) => (i === idx ? { ...x, participant: e.target.value } : x)))} className="col-span-5 sm:col-span-3 rounded-xl border border-stone-200 px-3 py-2 text-sm" />
                    <input type="number" min={1} aria-label="Quantity" value={item.quantity} onChange={(e) => setManualItems((p) => p.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) } : x)))} className="col-span-2 sm:col-span-1 rounded-xl border border-stone-200 px-2 py-2 text-sm" />
                    <input type="number" min={0} aria-label="Price" value={item.unitPrice} onChange={(e) => setManualItems((p) => p.map((x, i) => (i === idx ? { ...x, unitPrice: Number(e.target.value) } : x)))} className="col-span-4 sm:col-span-2 rounded-xl border border-stone-200 px-2 py-2 text-sm" />
                    <button type="button" aria-label="Remove line" disabled={manualItems.length === 1} onClick={() => setManualItems((p) => p.filter((_, i) => i !== idx))} className="col-span-1 text-red-400 disabled:opacity-30">×</button>
                  </div>
                ))}
                <button type="button" onClick={() => setManualItems((p) => [...p, { serviceName: "", artistName: profile.displayName, participant: "", quantity: 1, unitPrice: 0 }])} className="text-xs font-semibold text-[#6b0f2b] hover:underline">+ Add line</button>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Discount (₹)" type="number" min={0} value={String(discount)} onChange={(e) => setDiscount(Math.max(0, Number(e.target.value)))} />
              <Input label="Travel fee (₹)" type="number" min={0} value={String(travelFee)} onChange={(e) => setTravelFee(Math.max(0, Number(e.target.value)))} />
            </div>
            <div className="flex gap-2">
              <Btn type="submit" disabled={saving}>{saving ? "Creating…" : "Create invoice"}</Btn>
              <Btn variant="ghost" onClick={() => setShowCreate(false)}>Cancel</Btn>
            </div>
          </form>
        </Card>
      )}

      {invoices.length === 0 ? (
        <Card className="p-10 text-center">
          <IndianRupee className="h-10 w-10 text-stone-300 mx-auto mb-3" />
          <p className="text-stone-500 text-sm">No invoices yet.</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {invoices.map((inv) => (
            <Card key={inv.id} className={`overflow-hidden ${inv.status === "CANCELLED" ? "opacity-60" : ""}`}>
              <button className="w-full text-left p-4 sm:p-5" onClick={() => setExpanded(expanded === inv.id ? null : inv.id)}>
                <div className="flex flex-wrap items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-stone-900">{inv.booking.clientName}</p>
                      <Badge status={inv.status} />
                      <span className="text-xs text-stone-400">{inv.invoiceNumber}</span>
                    </div>
                    <p className="text-xs text-stone-500 mt-1">{[inv.booking.occasion, inv.booking.city].filter(Boolean).join(" · ")}</p>
                    <div className="mt-2 flex flex-wrap gap-4 text-sm">
                      <span>Total <strong className="text-stone-900">{fmtMoney(inv.grandTotal)}</strong></span>
                      <span>Paid <strong className="text-emerald-600">{fmtMoney(inv.amountPaid)}</strong></span>
                      {inv.balanceDue > 0 && inv.status !== "CANCELLED" && <span>Due <strong className="text-red-500">{fmtMoney(inv.balanceDue)}</strong></span>}
                    </div>
                  </div>
                  {expanded === inv.id ? <ChevronUp className="h-4 w-4 text-stone-400" /> : <ChevronDown className="h-4 w-4 text-stone-400" />}
                </div>
              </button>
              {expanded === inv.id && (
                <div className="border-t border-stone-100 bg-stone-50/50 p-4 sm:p-5 space-y-5">
                  <div className="rounded-xl border border-stone-200 overflow-x-auto bg-white">
                    <table className="w-full text-sm">
                      <thead className="bg-stone-50"><tr>{["Service", "By", "For", "Qty", "Amount"].map((h) => <th key={h} className="px-3 py-2 text-left text-xs font-semibold text-stone-500">{h}</th>)}</tr></thead>
                      <tbody className="divide-y divide-stone-100">
                        {inv.items.map((item, idx) => (
                          <tr key={idx}><td className="px-3 py-2 text-stone-800">{item.serviceName}</td><td className="px-3 py-2 text-stone-500">{item.artistName}</td><td className="px-3 py-2 text-stone-500">{item.participant || "—"}</td><td className="px-3 py-2 text-stone-500">{item.quantity}</td><td className="px-3 py-2 font-semibold text-stone-900">{fmtMoney(item.totalPrice)}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex flex-col items-end gap-1 text-sm">
                    {inv.discount > 0 && <span className="text-red-500">Discount: -{fmtMoney(inv.discount)}</span>}
                    {inv.travelFee > 0 && <span>Travel: {fmtMoney(inv.travelFee)}</span>}
                    <span className="font-bold text-stone-900">Grand total: {fmtMoney(inv.grandTotal)}</span>
                  </div>
                  {inv.payments.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Payments received</p>
                      {inv.payments.map((p) => (
                        <div key={p.id} className="flex items-center justify-between rounded-xl bg-emerald-50 border border-emerald-100 px-3 py-2 text-sm">
                          <span className="text-stone-700">{p.method} · {fmtDay(p.paymentDate)}{p.reference ? ` · ${p.reference}` : ""}</span>
                          <span className="font-bold text-emerald-700">{fmtMoney(p.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {inv.status !== "CANCELLED" && (
                    <div className="flex flex-wrap gap-2">
                      {inv.status === "DRAFT" && <Btn onClick={() => invoiceAction(inv.id, "FINALIZE", "Invoice finalized")}><FileText className="h-3.5 w-3.5" />Finalize</Btn>}
                      {inv.status !== "PAID" && <Btn variant="ghost" onClick={() => setPayFor(payFor === inv.id ? null : inv.id)}><IndianRupee className="h-3.5 w-3.5" />Record payment</Btn>}
                      <Btn variant="gold" onClick={() => getWhatsApp(inv.id)}><MessageCircle className="h-3.5 w-3.5" />WhatsApp bill</Btn>
                      {inv.payments.length === 0 && (
                        <Btn variant="ghost" className="text-red-500" onClick={() => { if (confirm("Cancel this invoice? It stays in your records as cancelled.")) void invoiceAction(inv.id, "CANCEL", "Invoice cancelled"); }}>Cancel invoice</Btn>
                      )}
                    </div>
                  )}
                  {payFor === inv.id && (
                    <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Input label="Amount (₹) *" type="number" min={1} value={payForm.amount} onChange={(e) => setPayForm((p) => ({ ...p, amount: e.target.value }))} placeholder={inv.balanceDue ? String(inv.balanceDue) : ""} />
                        <Input label="Date" type="date" value={payForm.paymentDate} onChange={(e) => setPayForm((p) => ({ ...p, paymentDate: e.target.value }))} />
                        <Select label="Method" value={payForm.method} onChange={(e) => setPayForm((p) => ({ ...p, method: e.target.value }))}>
                          <option value="CASH">Cash</option><option value="UPI">UPI</option><option value="BANK_TRANSFER">Bank transfer</option><option value="OTHER">Other</option>
                        </Select>
                        <Input label="Reference / UTR" value={payForm.reference} onChange={(e) => setPayForm((p) => ({ ...p, reference: e.target.value }))} placeholder="UPI transaction ID" />
                        <Textarea label="Notes" className="sm:col-span-2" rows={2} value={payForm.notes} onChange={(e) => setPayForm((p) => ({ ...p, notes: e.target.value }))} />
                      </div>
                      <div className="flex gap-2">
                        <Btn onClick={() => recordPayment(inv.id)}>Save payment</Btn>
                        <Btn variant="ghost" onClick={() => setPayFor(null)}>Cancel</Btn>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

// --- PROFILE TAB --------------------------------------------------------------
function ProfileTab({ profile, showToast, reload }: { profile: Profile; showToast: (m: string) => void; reload: () => void; }) {
  const [form, setForm] = useState({ displayName: profile.displayName, bio: profile.bio ?? "", city: profile.city ?? "", state: profile.state ?? "", serviceAreas: profile.serviceAreas ?? "", experienceYears: String(profile.experienceYears), isPublished: profile.isPublished, showPhonePublic: profile.showPhonePublic });
  const [pwdForm, setPwdForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [section, setSection] = useState<"info" | "security">("info");

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    const res = await authFetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, experienceYears: Number(form.experienceYears) }) });
    if (res.ok) { showToast("Profile saved!"); reload(); } else { const d = await safeJson<{ error?: string }>(res); showToast(d?.error ?? "Could not save"); }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pwdForm.newPassword !== pwdForm.confirmPassword) { showToast("Passwords don't match"); return; }
    const res = await authFetch("/api/auth/change-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(pwdForm) });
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
