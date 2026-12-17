"use client";
import { useEffect, useState, useCallback, useRef, useSyncExternalStore, Suspense } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Sparkles, LogOut, Home, Calendar, Users, IndianRupee, Briefcase, Menu, ChevronLeft, ChevronRight,
  MessageCircle, UserCog, Bell, Plus, Eye, EyeOff, ExternalLink, X, ChevronDown, ChevronUp,
  CheckCircle2, XCircle, FileText, UserPlus, HandHelping, Pencil, Trash2, WifiOff, RotateCcw, Bug, Compass, Share2,
} from "lucide-react";
import { categoryOf, cleanCategory, groupServices, sameCategory } from "@/lib/serviceGroups";
import { authFetch, clearTabToken, hasTabToken, UNAUTHORIZED_EVENT } from "@/lib/session";
import HomeTab, { helperJobs } from "./_components/HomeTab";
import BookingSheet from "./_components/BookingSheet";
import HelperJobSheet from "./_components/HelperJobSheet";
import ClientsTab from "./_components/ClientsTab";
import CalendarTab from "./_components/CalendarTab";
import InstallApp from "./_components/InstallApp";
import ProfilePhotos from "./_components/ProfilePhotos";
import ErrorsTab from "./_components/ErrorsTab";
import Tour from "./_components/Tour";
import SetupChecklist from "./_components/SetupChecklist";
import { WELCOME_LATER_KEY } from "./_lib/onboarding";
import { onSectionChange, pushSection, useBackToClose } from "@/lib/backStack";
import {
  api, errMsg, fmt, fmtDay, fmtMoney, todayKey, Badge, Btn, Card, fieldCls, Input, labelCls, Modal, SameDayList, PRICING_UNITS, SectionTitle, Segmented, Select, Switch, Textarea, useUnsavedGuard,
  type AvailBlock, type BookingItem, type CalEvent, type ClientItem, type CollabData, type CollabItem,
  type InvoiceRecord, type NavSection, type Notification, type Profile, type ServiceItem,
} from "./_lib/ui";
import { useUsernameCheck } from "./_lib/useUsernameCheck";

/** Safely parse JSON — returns null on empty body or parse error */
async function safeJson<T = Record<string, unknown>>(res: Response): Promise<T | null> {
  try { const t = await res.text(); return t.trim() ? (JSON.parse(t) as T) : null; } catch { return null; }
}

// --- Main Component -----------------------------------------------------------
const ALL_SECTIONS: NavSection[] = ["home", "calendar", "clients", "more", "services", "collaborations", "billing", "profile", "errors"];
/** The section in the address (/dashboard#clients), so back/forward and refresh keep the screen. */
function sectionFromHash(): NavSection {
  const h = typeof window === "undefined" ? "" : window.location.hash.slice(1);
  return (ALL_SECTIONS as string[]).includes(h) ? (h as NavSection) : "home";
}
const BOTTOM_NAV: [NavSection, string, typeof Home][] = [
  ["home", "Home", Home],
  ["calendar", "Calendar", Calendar],
  ["clients", "Clients", Users],
  ["more", "More", Menu],
];
const MORE_SECTIONS: NavSection[] = ["more", "services", "collaborations", "billing", "profile", "errors"];
// Tablets & laptops: every section visible in the sidebar.
const SIDE_NAV: [NavSection, string, typeof Home][] = [
  ["home", "Home", Home],
  ["calendar", "Calendar", Calendar],
  ["clients", "Clients", Users],
  ["collaborations", "Helpers", HandHelping],
  ["billing", "Billing", IndianRupee],
  ["services", "Services", Briefcase],
  ["profile", "Profile", UserCog],
];
const SECTION_TITLES: Record<NavSection, string> = {
  home: "Home", calendar: "Calendar", clients: "Clients", more: "More",
  services: "Services & prices", collaborations: "Helpers", billing: "Bills & payments", profile: "Profile & settings",
  errors: "App errors",
};

function ArtistDashboardInner() {
  const router = useRouter();
  const [nav, setNav] = useState<NavSection>("home");
  const [sheet, setSheet] = useState<{ bookingId: string } | null>(null);
  const [helperSheet, setHelperSheet] = useState<string | null>(null);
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
  const [loadError, setLoadError] = useState("");
  const [isOwner, setIsOwner] = useState(false);
  const [supportView, setSupportView] = useState(false);
  const online = useOnline();
  const [toast, setToast] = useState("");
  const [showNotifs, setShowNotifs] = useState(false);
  const [calMonth, setCalMonth] = useState<Date>(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });
  const loadingRef = useRef(false);
  const [tourOpen, setTourOpen] = useState(false);
  /** Set by a Home quick action so the next section opens ready to use. */
  const [intent, setIntent] = useState<"block" | "invoice" | null>(null);
  const firstRunChecked = useRef(false);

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
      // All requests start together: waiting for /me first added a full round trip to every load.
      const mePromise = api<{ profile: Profile; isOwner?: boolean; supportView?: boolean }>("/api/auth/me");
      const listsPromise = Promise.all([
        api<{ bookings: BookingItem[] }>("/api/bookings"),
        api<{ clients: ClientItem[] }>("/api/clients"),
        api<{ services: ServiceItem[] }>("/api/services"),
        api<{ invoices: InvoiceRecord[] }>("/api/invoices"),
        api<CollabData>("/api/collaborations"),
        api<{ notifications: Notification[] }>("/api/notifications"),
      ]);
      const me = await mePromise;
      if (!me.ok || !me.data?.profile) {
        // 403 = logged in without an artist profile (an admin account): the admin panel is their home.
        if (me.status === 403) router.replace("/admin");
        else if (me.status === 401) goToLogin();
        else setLoadError(errMsg(me, "Could not load your dashboard."));
        return;
      }
      setLoadError("");
      setIsOwner(!!me.data.isOwner);
      setSupportView(!!me.data.supportView);
      setProfile(me.data.profile);
      const [b, c, s, i, col, n] = await listsPromise;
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
  }, [goToLogin, router]);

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
      if (cancelled) return;
      setNav(sectionFromHash());
      void loadAll();
    })();
    return () => { cancelled = true; };
  }, [loadAll, goToLogin]);

  // Any request answered 401 (logged out, password changed, suspended) → login.
  useEffect(() => {
    window.addEventListener(UNAUTHORIZED_EVENT, goToLogin);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, goToLogin);
  }, [goToLogin]);

  useEffect(() => {
    if (nav !== "calendar") return;
    let cancelled = false;
    (async () => {
      const r = await api<{ blocks: AvailBlock[]; events: CalEvent[] }>(`/api/availability?year=${calMonth.getFullYear()}&month=${calMonth.getMonth() + 1}`);
      if (!cancelled && r.ok && r.data) { setCalBlocks(r.data.blocks ?? []); setCalEvents(r.data.events ?? []); }
    })();
    return () => { cancelled = true; };
  }, [nav, calMonth]);

  // Back online → refresh straight away.
  useEffect(() => {
    const onOnline = () => void loadAll(true);
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [loadAll]);

  // Refresh every 60s while this tab is visible, and when the user returns to it.
  useEffect(() => {
    const tick = () => { if (document.visibilityState === "visible") void loadAll(true); };
    const id = setInterval(tick, 60000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, [loadAll]);

  // First visit: unfinished setup opens /welcome (unless "Finish later" was picked in this tab),
  // and the tour runs once. A read-only support view never gets either.
  useEffect(() => {
    if (!profile || supportView || firstRunChecked.current) return;
    firstRunChecked.current = true;
    // Only a definite null means "not done". A missing field (an out-of-date server) must never
    // send an artist who is already set up back to setup.
    if (profile.onboardedAt === null && sessionStorage.getItem(WELCOME_LATER_KEY) !== "1") { router.replace("/welcome"); return; }
    if (profile.tourDoneAt === null) {
      const t = setTimeout(() => { setNav("home"); setTourOpen(true); }, 400);
      return () => clearTimeout(t);
    }
  }, [profile, supportView, router]);

  const endTour = useCallback(() => {
    setTourOpen(false);
    if (profile && profile.tourDoneAt === null) {
      setProfile((p) => (p ? { ...p, tourDoneAt: new Date().toISOString() } : p));
      void api("/api/onboarding", "PATCH", { tourDone: true });
    }
  }, [profile]);

  function quickAction(action: "block" | "invoice") {
    if (action === "block") {
      const n = new Date();
      setCalMonth(new Date(n.getFullYear(), n.getMonth(), 1));
      go("calendar", "block");
    } else {
      go("billing", "invoice");
    }
  }

  function startTour() {
    go("home");
    setTimeout(() => setTourOpen(true), 150);
  }

  // Back/forward between sections (when no sheet is open to close first).
  useEffect(() => {
    onSectionChange(() => { setNav(sectionFromHash()); setIntent(null); setShowNotifs(false); });
    return () => onSectionChange(null);
  }, []);
  useBackToClose(showNotifs, () => setShowNotifs(false));

  const openBooking = useCallback((bookingId: string) => setSheet({ bookingId }), []);
  const closeSheet = useCallback(() => setSheet(null), []);
  const closeHelperSheet = useCallback(() => setHelperSheet(null), []);

  async function logout() {
    await authFetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    await clearTabToken();
    router.replace("/login");
  }

  /** End the admin's read-only visit, close this tab, or fall back to the admin panel. */
  async function closeSupportView() {
    await authFetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    await clearTabToken();
    window.close();
    router.replace("/admin");
  }

  async function openNotifications() {
    const next = !showNotifs;
    setShowNotifs(next);
    if (next && notifications.some((n) => !n.isRead)) {
      const r = await api("/api/notifications", "PATCH", { markAllRead: true });
      if (r.ok) setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    }
  }

  function go(section: NavSection, withIntent: "block" | "invoice" | null = null) {
    setIntent(withIntent);
    setShowNotifs(false);
    window.scrollTo({ top: 0 });
    if (section === nav) return;
    setNav(section);
    // Each section is a back step. After this tick, so a sheet closing now removes its own step first.
    const url = section === "home" ? window.location.pathname + window.location.search : `#${section}`;
    setTimeout(() => pushSection({ bmaNav: section }, url), 0);
  }

  if (!profile && loadError && !loading) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-shringar-pattern px-6">
        <div className="max-w-sm space-y-3 text-center">
          {online ? <Sparkles className="mx-auto h-10 w-10 text-[#c8963e]" /> : <WifiOff className="mx-auto h-10 w-10 text-stone-400" />}
          <p className="font-semibold text-stone-800">{online ? "Couldn't open your dashboard" : "You're offline"}</p>
          <p className="text-sm text-stone-500">{online ? loadError : "Connect to the internet — it will load by itself once you're back online."}</p>
          <Btn onClick={() => void loadAll()}><RotateCcw className="h-4 w-4" />Try again</Btn>
        </div>
      </div>
    );
  }
  if (loading || !profile) return <DashboardSkeleton />;

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const bookingUrl = typeof window !== "undefined" ? `${window.location.origin}/book/${profile.username}` : `/book/${profile.username}`;
  const sheetBooking = sheet ? bookings.find((b) => b.id === sheet.bookingId) : undefined;
  const jobs = helperJobs(collabs);
  const sheetJob = helperSheet ? jobs.find((j) => j.key === helperSheet) : undefined;
  const pendingInvites = collabs.receivedInvites.filter((i) => i.status === "PENDING").length;
  const activeBottom = MORE_SECTIONS.includes(nav) ? "more" : nav;

  return (
    <div className="min-h-[100dvh] bg-shringar-pattern text-[#2a181d]">
      {toast && (
        <div role="status" className="fixed left-1/2 z-[80] -translate-x-1/2 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] md:bottom-6 md:left-[calc(50%+2.5rem)] lg:left-[calc(50%+8rem)] rounded-2xl bg-stone-900 px-5 py-3 text-sm font-semibold text-white shadow-xl max-w-[90vw] text-center">
          {toast}
        </div>
      )}

      {/* Sidebar — tablets (icons) and laptops/desktops (icons + labels) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-20 flex-col bg-[#6b0f2b] text-amber-50 md:flex lg:w-64">
        <button onClick={() => go("home")} className="flex h-16 items-center justify-center gap-2 px-4 lg:justify-start">
          <Sparkles className="h-6 w-6 text-[#c8963e]" />
          <span className="hidden text-lg font-bold text-amber-100 lg:inline">Shringar Book</span>
        </button>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2" aria-label="Main">
          {[...SIDE_NAV, ...(isOwner ? [["errors", "App errors", Bug] as [NavSection, string, typeof Home]] : [])].map(([k, label, Icon]) => {
            const active = nav === k || (k === "home" && nav === "more");
            const badge = k === "collaborations" ? pendingInvites : 0;
            return (
              <button key={k} data-tour={`nav-${k}`} onClick={() => go(k)} title={label} aria-current={active ? "page" : undefined}
                className={`relative flex w-full flex-col items-center gap-1 rounded-xl px-2 py-2.5 text-[11px] font-semibold transition lg:flex-row lg:gap-3 lg:px-3 lg:text-sm ${active ? "bg-white/15 text-white" : "text-amber-100/70 hover:bg-white/10 hover:text-white"}`}>
                <Icon className="h-5 w-5 shrink-0" />
                <span className="lg:flex-1 lg:text-left">{label}</span>
                {badge > 0 && <span className="absolute right-2 top-1.5 rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white lg:static">{badge}</span>}
              </button>
            );
          })}
        </nav>
        <div className="space-y-1 border-t border-white/10 p-3">
          <InstallApp variant="sidebar" />
          <div className="hidden items-center gap-3 rounded-xl px-3 py-2 lg:flex">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 font-bold">{profile.displayName[0]?.toUpperCase()}</div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">{profile.displayName}</p>
              <p className="truncate text-xs text-amber-100/70">@{profile.username}</p>
            </div>
          </div>
          {!supportView && (
            <button onClick={startTour} title="A quick tour of the app"
              className="flex w-full flex-col items-center gap-1 rounded-xl px-2 py-2 text-[11px] font-semibold text-amber-100/70 hover:bg-white/10 hover:text-white lg:flex-row lg:gap-3 lg:px-3 lg:text-sm">
              <Compass className="h-5 w-5" /><span>Take the tour</span>
            </button>
          )}
          <button onClick={() => window.open("/login", "_blank", "noopener")} title="Log in another account (new tab)"
            className="flex w-full flex-col items-center gap-1 rounded-xl px-2 py-2 text-[11px] font-semibold text-amber-100/70 hover:bg-white/10 hover:text-white lg:flex-row lg:gap-3 lg:px-3 lg:text-sm">
            <UserPlus className="h-5 w-5" /><span>Add account</span>
          </button>
          <button onClick={logout} title="Log out of this tab"
            className="flex w-full flex-col items-center gap-1 rounded-xl px-2 py-2 text-[11px] font-semibold text-amber-100/70 hover:bg-white/10 hover:text-white lg:flex-row lg:gap-3 lg:px-3 lg:text-sm">
            <LogOut className="h-5 w-5" /><span>Log out</span>
          </button>
        </div>
      </aside>

      <div className="md:pl-20 lg:pl-64">
        {/* Top bar: brand on phones, section title on larger screens */}
        <header className="sticky top-0 z-30 bg-[#6b0f2b] pt-[env(safe-area-inset-top)] text-white shadow-sm md:border-b md:border-stone-200 md:bg-[#fdf8f3]/90 md:text-stone-900 md:shadow-none md:backdrop-blur">
          <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 md:h-16 md:px-6 lg:px-8">
            <button onClick={() => go("home")} className="flex items-center gap-2 font-bold text-amber-100 md:hidden">
              <Sparkles className="h-5 w-5 text-[#c8963e]" />
              <span className="text-base">Shringar</span>
            </button>
            <h1 className="hidden text-xl font-bold md:block">{SECTION_TITLES[nav]}</h1>
            <div className="ml-auto flex items-center gap-1 md:gap-2">
              <span className="max-w-[9rem] truncate rounded-full bg-white/10 px-3 py-1 text-xs text-amber-100 md:bg-stone-100 md:text-stone-600" title={`This tab is logged in as ${profile.user.email}`}>@{profile.username}</span>
              <div className="relative">
                <button onClick={openNotifications} aria-label="Notifications" className="relative flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10 md:hover:bg-stone-100">
                  <Bell className="h-5 w-5 text-amber-100 md:text-stone-600" />
                  {unreadCount > 0 && <span className="absolute top-1.5 right-1.5 h-4 min-w-4 px-1 rounded-full bg-red-500 text-[10px] font-bold text-white flex items-center justify-center">{unreadCount}</span>}
                </button>
                {showNotifs && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowNotifs(false)} />
                    <div className="fixed left-3 right-3 top-[calc(3.75rem+env(safe-area-inset-top))] sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-96 z-50 rounded-2xl border border-stone-200 bg-white text-stone-900 shadow-xl">
                      <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
                        <span className="text-sm font-bold">Notifications</span>
                        <button aria-label="Close" onClick={() => setShowNotifs(false)} className="flex h-9 w-9 items-center justify-center"><X className="h-4 w-4 text-stone-400" /></button>
                      </div>
                      <div className="max-h-[60dvh] overflow-y-auto divide-y divide-stone-50">
                        {notifications.length === 0 ? <p className="p-6 text-center text-sm text-stone-400">All caught up!</p> : notifications.map((n) => (
                          <div key={n.id} className={`px-4 py-3 ${!n.isRead ? "bg-amber-50" : ""}`}>
                            <p className="text-sm font-semibold text-stone-800">{n.title}</p>
                            <p className="mt-0.5 text-xs text-stone-500">{n.message}</p>
                            <p className="mt-0.5 text-[10px] text-stone-400">{fmt(n.createdAt)}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl space-y-5 px-4 pt-4 pb-bottom-nav md:px-6 md:pt-6 lg:px-8">
          {supportView && (
            <div role="status" className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[#6b0f2b]/30 bg-[#6b0f2b]/5 px-4 py-3 text-sm text-[#4a081c]">
              <Eye className="h-4 w-4 shrink-0" />
              <span className="flex-1"><strong>Support view of {profile.displayName}.</strong> You see what they see. Nothing can be changed, and this visit is logged. It ends after 30 minutes.</span>
              <button onClick={closeSupportView} className="min-h-9 rounded-xl border border-[#6b0f2b]/30 bg-white px-3 text-xs font-semibold text-[#6b0f2b]">Close support view</button>
            </div>
          )}
          {!online && (
            <div role="status" className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span><strong>You&apos;re offline.</strong> You can look around, but changes won&apos;t save until you&apos;re back online.</span>
            </div>
          )}
          {nav === "home" && !supportView && <SetupChecklist profile={profile} services={services} onGo={go} />}
          {nav === "home" && (
            <HomeTab profile={profile} bookings={bookings} collabs={collabs} bookingUrl={bookingUrl} showToast={showToast} reload={reloadEverything}
              openBooking={openBooking} openHelperJob={setHelperSheet} onQuickAction={quickAction} />
          )}
          {nav === "calendar" && <CalendarTab startOnToday={intent === "block"} calMonth={calMonth} setCalMonth={setCalMonth} calBlocks={calBlocks} calEvents={calEvents} showToast={showToast} reload={() => loadCalendar(calMonth)} openBooking={openBooking} />}
          {nav === "clients" && <ClientsTab clients={clients} receivedInvites={collabs.receivedInvites} services={services} myArtistId={profile.id} showToast={showToast} reload={reloadEverything} openBooking={openBooking} />}
          {nav === "more" && (
            <MoreMenu profile={profile} pendingInvites={pendingInvites} isOwner={isOwner} onGo={go} onTour={supportView ? undefined : startTour} onAddAccount={() => window.open("/login", "_blank", "noopener")} onLogout={logout} showToast={showToast} />
          )}
          {nav !== "more" && MORE_SECTIONS.includes(nav) && (
            <button onClick={() => go("more")} className="-mt-1 flex min-h-9 items-center gap-1 text-sm font-semibold text-[#6b0f2b] md:hidden"><ChevronLeft className="h-4 w-4" />More</button>
          )}
          {nav === "services" && <ServicesTab services={services} categoryOrder={profile.serviceCategoryOrder ?? []} showToast={showToast} reload={() => loadAll(true)} />}
          {nav === "collaborations" && <CollabTab collabs={collabs} bookings={bookings} showToast={showToast} reload={() => loadAll(true)} goToHelperJobs={() => go("home")} />}
          {nav === "billing" && <BillingTab startCreating={intent === "invoice"} invoices={invoices} bookings={bookings} profile={profile} showToast={showToast} reload={() => loadAll(true)} />}
          {nav === "profile" && <ProfileTab profile={profile} showToast={showToast} reload={() => loadAll(true)} />}
          {nav === "errors" && isOwner && <ErrorsTab showToast={showToast} />}
        </main>
      </div>

      {/* Bottom navigation (phones) */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/95 backdrop-blur md:hidden pb-[env(safe-area-inset-bottom)]" aria-label="Main">
        <div className="grid grid-cols-4">
          {BOTTOM_NAV.map(([k, label, Icon]) => {
            const active = activeBottom === k;
            const badge = k === "more" && pendingInvites > 0 ? pendingInvites : 0;
            return (
              <button key={k} data-tour={`nav-${k}`} onClick={() => go(k)} aria-current={active ? "page" : undefined} className={`relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold ${active ? "text-[#6b0f2b]" : "text-stone-500"}`}>
                <span className={`flex h-8 w-14 items-center justify-center rounded-full transition ${active ? "bg-[#6b0f2b]/10" : ""}`}><Icon className="h-5 w-5" /></span>
                {label}
                {badge > 0 && <span className="absolute top-2 right-[calc(50%-1.5rem)] h-4 min-w-4 rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">{badge}</span>}
              </button>
            );
          })}
        </div>
      </nav>

      {sheetBooking && (
        <BookingSheet key={sheetBooking.id} b={sheetBooking} services={services} myArtistId={profile.id} artistName={profile.displayName}
          sentInvites={collabs.sentInvites} showToast={showToast} reload={reloadEverything} onClose={closeSheet} />
      )}
      {sheetJob && (
        <HelperJobSheet key={sheetJob.key} job={sheetJob} services={services} myArtistId={profile.id} showToast={showToast} reload={reloadEverything} onClose={closeHelperSheet} />
      )}
      {tourOpen && <Tour onDone={endTour} />}
    </div>
  );
}

// --- MORE MENU ----------------------------------------------------------------
function MoreMenu({ profile, pendingInvites, isOwner, onGo, onTour, onAddAccount, onLogout, showToast }: {
  profile: Profile; pendingInvites: number; isOwner: boolean; onGo: (s: NavSection) => void; onTour?: () => void;
  onAddAccount: () => void; onLogout: () => void; showToast: (m: string) => void;
}) {
  type Item = { key: NavSection; label: string; hint: string; icon: typeof Home; badge?: number };
  const business: Item[] = [
    { key: "services", label: "My services & prices", hint: "What you offer and your rates", icon: Briefcase },
    { key: "billing", label: "All bills & payments", hint: "Every invoice in one list", icon: IndianRupee },
    { key: "collaborations", label: "Helpers", hint: "Invitations you sent and received", icon: Users, badge: pendingInvites },
  ];
  const account: Item[] = [
    { key: "profile", label: "Profile & password", hint: "Photos, public profile, username, security", icon: UserCog },
    ...(isOwner ? [{ key: "errors" as NavSection, label: "App errors", hint: "Problems artists ran into (owner only)", icon: Bug }] : []),
  ];
  const bookingUrl = typeof window !== "undefined" ? `${window.location.origin}/book/${profile.username}` : `/book/${profile.username}`;

  async function shareLink() {
    if (typeof navigator.share === "function") {
      try { await navigator.share({ title: profile.displayName, text: "Book me for your function:", url: bookingUrl }); return; }
      catch (err) { if ((err as Error)?.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(bookingUrl); showToast("Booking link copied"); }
    catch { showToast(bookingUrl); }
  }

  const row = (it: Item) => (
    <li key={it.key}>
      <button onClick={() => onGo(it.key)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-stone-50">
        <it.icon className="h-5 w-5 shrink-0 text-[#6b0f2b]" />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-stone-900">{it.label}</span>
          <span className="block truncate text-xs text-stone-500">{it.hint}</span>
        </span>
        {!!it.badge && <span className="rounded-full bg-red-500 px-2 py-0.5 text-xs font-bold text-white">{it.badge}</span>}
        <ChevronRight className="h-5 w-5 text-stone-300" />
      </button>
    </li>
  );
  const groupTitle = (t: string) => <h2 className="px-1 pb-2 text-[11px] font-semibold uppercase tracking-wider text-stone-500">{t}</h2>;
  const version = process.env.NEXT_PUBLIC_APP_VERSION;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-stone-200 bg-white p-4">
        <div className="flex items-center gap-3">
          {profile.profileImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profile.profileImage} alt="" className="h-12 w-12 rounded-full object-cover" />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#6b0f2b]/10 text-lg font-bold text-[#6b0f2b]">{profile.displayName[0]?.toUpperCase()}</div>
          )}
          <div className="min-w-0">
            <p className="truncate font-bold text-stone-900">{profile.displayName}</p>
            <p className="truncate text-xs text-stone-500">@{profile.username} · {profile.user.phone}</p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {profile.isPublished ? (
            <Link href={`/artist/${profile.username}`} target="_blank"
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-stone-200 text-sm font-semibold text-stone-700 active:bg-stone-50">
              <ExternalLink className="h-4 w-4" />Public page
            </Link>
          ) : (
            <button onClick={() => onGo("profile")}
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-stone-200 text-sm font-semibold text-stone-700 active:bg-stone-50">
              <Eye className="h-4 w-4" />Go public
            </button>
          )}
          <button onClick={() => void shareLink()}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#6b0f2b] text-sm font-semibold text-white active:bg-[#4a081c]">
            <Share2 className="h-4 w-4" />Share link
          </button>
        </div>
      </div>

      <section>
        {groupTitle("Your business")}
        <ul className="divide-y divide-stone-100 overflow-hidden rounded-2xl border border-stone-200 bg-white">{business.map(row)}</ul>
      </section>

      <section>
        {groupTitle("Account & app")}
        <ul className="divide-y divide-stone-100 overflow-hidden rounded-2xl border border-stone-200 bg-white">
          {account.map(row)}
          {onTour && (
            <li>
              <button onClick={onTour} className="flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-stone-50">
                <Compass className="h-5 w-5 shrink-0 text-[#6b0f2b]" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-stone-900">Take the tour</span>
                  <span className="block text-xs text-stone-500">A quick look at where everything is</span>
                </span>
              </button>
            </li>
          )}
          <li className="empty:hidden"><InstallApp /></li>
          <li>
            <button onClick={onAddAccount} className="flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-stone-50">
              <UserPlus className="h-5 w-5 shrink-0 text-stone-500" />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-stone-900">Log in another account</span>
                <span className="block text-xs text-stone-500">Opens a new tab. This one stays logged in.</span>
              </span>
            </button>
          </li>
          <li>
            <button onClick={onLogout} className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-red-600 active:bg-red-50">
              <LogOut className="h-5 w-5 shrink-0" /><span className="text-[15px] font-semibold">Log out of this tab</span>
            </button>
          </li>
        </ul>
      </section>

      <p className="pb-2 text-center text-[11px] text-stone-400">Shringar Book{version ? ` · v${version}` : ""}</p>
    </div>
  );
}

// --- SERVICES TAB -------------------------------------------------------------

const NEW_GROUP = "__new_group__";

/** Pick one of the artist's own groups from a dropdown, or choose "+ New group…" and type a name. */
function GroupPicker({ value, onChange, groups, label = "Group *" }: { value: string; onChange: (v: string) => void; groups: string[]; label?: string }) {
  const match = groups.find((g) => sameCategory(g, value));
  // Typing a new name: when asked to, when there are no groups yet, or when the value isn't one of them.
  const [creating, setCreating] = useState(groups.length === 0 || (!!value.trim() && !match));
  // Once the typed name exists as a group (e.g. right after saving), go back to the dropdown.
  const typing = groups.length === 0 || (creating && !match);

  return (
    <div className="space-y-2">
      {groups.length > 0 && (
        <Select label={label} value={typing ? NEW_GROUP : match ?? groups[0]}
          onChange={(e) => {
            if (e.target.value === NEW_GROUP) { setCreating(true); onChange(""); }
            else { setCreating(false); onChange(e.target.value); }
          }}>
          {groups.map((g) => <option key={g} value={g}>{g}</option>)}
          <option value={NEW_GROUP}>+ New group…</option>
        </Select>
      )}
      {typing && (
        <Input label={groups.length === 0 ? label : "New group name *"} value={value} maxLength={60} required autoFocus={groups.length > 0}
          onChange={(e) => onChange(e.target.value)} placeholder="e.g. Bridal Makeup, Mehndi, Hair" />
      )}
    </div>
  );
}

function ServicesTab({ services, categoryOrder, showToast, reload }: {
  services: ServiceItem[]; categoryOrder: string[]; showToast: (m: string) => void; reload: () => void;
}) {
  // Eye toggle flips at once; undone if the save fails.
  const [visOverride, setVisOverride] = useState<Record<string, { to: boolean; from: boolean }>>({});
  const shownActive = (sv: ServiceItem) => (visOverride[sv.id]?.from === sv.isActive ? visOverride[sv.id].to : sv.isActive);
  // Group order moves at once too, then is saved.
  const [orderOverride, setOrderOverride] = useState<string[] | null>(null);
  const order = orderOverride ?? categoryOrder;
  const groups = groupServices(services.map((sv) => ({ ...sv, isActive: shownActive(sv) })), order);
  const groupNames = groups.map((g) => g.category);

  // ── Add a service ──
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ category: "", name: "", price: "", pricingUnit: "per person" });
  const [adding, setAdding] = useState(false);
  useUnsavedGuard(showForm && (form.name !== "" || form.price !== ""));

  function openAdd(category = groupNames[0] ?? "") {
    setForm({ category, name: "", price: "", pricingUnit: "per person" });
    setShowForm(true);
  }

  async function addService(e: React.FormEvent) {
    e.preventDefault();
    if (adding) return;
    const category = cleanCategory(form.category);
    const name = form.name.trim();
    const price = Math.round(Number(form.price));
    if (!category) { showToast("Enter a group name"); return; }
    if (name.length < 2) { showToast("Enter a service name"); return; }
    if (form.price === "" || !Number.isFinite(price) || price < 0) { showToast("Enter a valid price"); return; }
    setAdding(true);
    const r = await api("/api/services", "POST", { name, category, price, pricingUnit: form.pricingUnit, isCustom: true });
    setAdding(false);
    if (!r.ok) { showToast(errMsg(r, "Could not add service")); return; }
    showToast(`Added "${name}" to ${category}`);
    // Ready for the next one in the same group.
    setForm({ category, name: "", price: "", pricingUnit: form.pricingUnit });
    reload();
  }

  // ── Edit a service: rename, move group, change price / unit, or delete ──
  const [editing, setEditing] = useState<ServiceItem | null>(null);
  const [editForm, setEditForm] = useState({ name: "", category: "", price: "", pricingUnit: "per person" });
  const [savingEdit, setSavingEdit] = useState(false);
  const startEdit = (s: ServiceItem) => {
    setEditing(s);
    setEditForm({ name: s.name, category: categoryOf(s), price: String(s.price), pricingUnit: s.pricingUnit || "per person" });
  };

  async function saveEdit() {
    if (!editing) return;
    const name = editForm.name.trim();
    const category = cleanCategory(editForm.category);
    const price = Math.round(Number(editForm.price));
    if (name.length < 2) { showToast("Enter a service name"); return; }
    if (!category) { showToast("Enter a group name"); return; }
    if (editForm.price === "" || !Number.isFinite(price) || price < 0) { showToast("Enter a valid price"); return; }
    setSavingEdit(true);
    const r = await api("/api/services", "PATCH", { serviceId: editing.id, name, category, price, pricingUnit: editForm.pricingUnit });
    setSavingEdit(false);
    if (!r.ok) { showToast(errMsg(r, "Could not save service")); return; }
    showToast(sameCategory(category, categoryOf(editing)) ? "Service updated" : `Moved to ${category}`);
    setEditing(null);
    reload();
  }

  async function deleteService() {
    if (!editing || !confirm(`Delete "${editing.name}"? Old quotes and bills keep it as written.`)) return;
    const r = await api(`/api/services?id=${encodeURIComponent(editing.id)}`, "DELETE");
    if (!r.ok) { showToast(errMsg(r, "Could not delete service")); return; }
    showToast("Service deleted");
    setEditing(null);
    reload();
  }

  async function toggleActive(id: string, isActive: boolean) {
    setVisOverride((o) => ({ ...o, [id]: { to: !isActive, from: isActive } }));
    const r = await api("/api/services", "PATCH", { serviceId: id, isActive: !isActive });
    if (!r.ok) {
      setVisOverride((o) => { const next = { ...o }; delete next[id]; return next; });
      showToast(errMsg(r, "Could not change visibility"));
      return;
    }
    showToast(isActive ? "Service hidden" : "Service made visible");
    reload();
  }

  // ── Groups: reorder and rename ──
  async function moveGroup(index: number, by: -1 | 1) {
    const next = [...groupNames];
    const to = index + by;
    if (to < 0 || to >= next.length) return;
    [next[index], next[to]] = [next[to], next[index]];
    setOrderOverride(next);
    const r = await api("/api/services/categories", "PATCH", { order: next });
    if (!r.ok) { setOrderOverride(null); showToast(errMsg(r, "Could not save the order")); return; }
    reload();
  }

  const [renaming, setRenaming] = useState<{ from: string; to: string } | null>(null);
  const [savingRename, setSavingRename] = useState(false);

  async function saveRename(e: React.FormEvent) {
    e.preventDefault();
    if (!renaming || savingRename) return;
    const to = cleanCategory(renaming.to);
    if (!to) { showToast("Enter a group name"); return; }
    if (to === renaming.from) { setRenaming(null); return; }
    const joining = groupNames.some((g) => g !== renaming.from && sameCategory(g, to));
    if (joining && !confirm(`You already have a group called "${to}". Move all services from "${renaming.from}" into it?`)) return;
    setSavingRename(true);
    const r = await api("/api/services/categories", "PATCH", { rename: { from: renaming.from, to } });
    setSavingRename(false);
    if (!r.ok) { showToast(errMsg(r, "Could not rename the group")); return; }
    showToast(joining ? `Moved into ${to}` : `Renamed to ${to}`);
    setRenaming(null);
    setOrderOverride(null);
    reload();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-stone-900 md:hidden">My Services &amp; Pricing</h2>
          <p className="mt-0.5 text-xs text-stone-500">You name the groups. Use the arrows to change their order, the pencil to edit, and the eye to show or hide a service on your public profile.</p>
        </div>
        {!showForm && <Btn onClick={() => openAdd()}><Plus className="h-4 w-4" />Add Service</Btn>}
      </div>

      {showForm && (
        <Card className="p-5">
          <p className="mb-4 text-sm font-bold text-stone-900">Add a service</p>
          <form onSubmit={addService} className="space-y-4">
            <GroupPicker value={form.category} onChange={(v) => setForm((p) => ({ ...p, category: v }))} groups={groupNames} />
            <Input label="Service name *" required value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} placeholder="e.g. HD Bridal Makeup" />
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Your price (₹) *" type="number" inputMode="numeric" min="0" required value={form.price} onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))} />
              <Select label="Pricing unit" value={form.pricingUnit} onChange={(e) => setForm((p) => ({ ...p, pricingUnit: e.target.value }))}>
                {PRICING_UNITS.map((u) => <option key={u}>{u}</option>)}
              </Select>
            </div>
            <div className="flex gap-2">
              <Btn type="submit" disabled={adding}>{adding ? "Saving…" : "Save service"}</Btn>
              <Btn variant="ghost" onClick={() => setShowForm(false)}>Done</Btn>
            </div>
          </form>
        </Card>
      )}

      {services.length === 0 && !showForm && (
        <Card className="p-10 text-center">
          <Briefcase className="mx-auto mb-3 h-10 w-10 text-stone-300" />
          <p className="font-semibold text-stone-700">No services yet</p>
          <p className="mt-1 text-sm text-stone-500">Add what you offer and your prices. Put them in groups with names you choose, like &ldquo;Bridal Makeup&rdquo; or &ldquo;Mehndi&rdquo;.</p>
          <Btn className="mt-4" onClick={() => openAdd()}><Plus className="h-4 w-4" />Add your first service</Btn>
        </Card>
      )}

      {groups.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {groups.map(({ category, items }, gi) => {
            const activeCount = items.filter((s) => s.isActive).length;
            return (
              <section key={category} aria-label={category} className="overflow-hidden rounded-2xl border border-[#c8963e]/20 bg-white/80 shadow-sm">
                <div className="flex items-center gap-1 border-b border-[#c8963e]/15 py-2 pl-5 pr-2">
                  <h3 className="min-w-0 flex-1 truncate text-sm font-bold text-[#6b0f2b]">{category}</h3>
                  <span className="mr-1 shrink-0 text-xs text-stone-500">{activeCount}/{items.length} visible</span>
                  {groups.length > 1 && (
                    <>
                      <button onClick={() => moveGroup(gi, -1)} disabled={gi === 0} aria-label={`Move ${category} up`} title="Move up"
                        className="flex h-9 w-9 items-center justify-center rounded-full text-stone-500 transition hover:bg-stone-100 disabled:opacity-30 disabled:hover:bg-transparent">
                        <ChevronUp className="h-4 w-4" />
                      </button>
                      <button onClick={() => moveGroup(gi, 1)} disabled={gi === groups.length - 1} aria-label={`Move ${category} down`} title="Move down"
                        className="flex h-9 w-9 items-center justify-center rounded-full text-stone-500 transition hover:bg-stone-100 disabled:opacity-30 disabled:hover:bg-transparent">
                        <ChevronDown className="h-4 w-4" />
                      </button>
                    </>
                  )}
                  <button onClick={() => setRenaming({ from: category, to: category })} aria-label={`Rename ${category}`} title="Rename group"
                    className="flex h-9 w-9 items-center justify-center rounded-full text-stone-500 transition hover:bg-stone-100 hover:text-[#6b0f2b]">
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="divide-y divide-stone-100">
                  {items.map((s) => (
                    <div key={s.id} className={`flex items-center justify-between gap-2 py-2.5 pl-4 pr-2 transition sm:pl-5 ${s.isActive ? "hover:bg-stone-50/60" : "bg-stone-50/60"}`}>
                      <div className={`min-w-0 flex-1 ${s.isActive ? "" : "opacity-50"}`}>
                        <p className="text-sm font-semibold leading-snug text-stone-800">{s.name}</p>
                        <p className="mt-0.5 text-xs text-stone-500">{s.pricingUnit}</p>
                      </div>
                      <div className="flex flex-shrink-0 items-center gap-1">
                        <span className="mr-1 text-base font-bold text-[#6b0f2b]">{fmtMoney(s.price)}</span>
                        <button onClick={() => startEdit(s)} aria-label={`Edit ${s.name}`} title="Edit name, group or price"
                          className="flex h-10 w-10 items-center justify-center rounded-full text-stone-500 transition hover:bg-stone-100 hover:text-[#6b0f2b]">
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button onClick={() => toggleActive(s.id, s.isActive)} aria-label={s.isActive ? "Hide from public profile" : "Show on public profile"} title={s.isActive ? "Hide from public profile" : "Show on public profile"} className={`flex h-10 w-10 items-center justify-center rounded-full transition ${s.isActive ? "text-stone-400 hover:bg-stone-100 hover:text-stone-600" : "text-stone-300 hover:bg-stone-50"}`}>
                          {s.isActive ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <button onClick={() => openAdd(category)} className="flex min-h-11 w-full items-center gap-1.5 border-t border-stone-100 px-5 text-xs font-semibold text-[#6b0f2b] hover:bg-[#6b0f2b]/5">
                  <Plus className="h-3.5 w-3.5" />Add to {category}
                </button>
              </section>
            );
          })}
        </div>
      )}

      {editing && (
        <Modal onClose={() => setEditing(null)} label={`Edit ${editing.name}`}>
          <p className="text-lg font-bold text-stone-900">Edit service</p>
          <p className="mb-4 text-xs text-stone-500">New quotes use the new name and price. Old quotes and bills stay as they were.</p>
          <div className="space-y-3">
            <Input label="Service name" value={editForm.name} onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))} />
            <GroupPicker label="Group" value={editForm.category} onChange={(v) => setEditForm((p) => ({ ...p, category: v }))} groups={groupNames} />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Price (₹)" type="number" inputMode="numeric" min="0" value={editForm.price} onChange={(e) => setEditForm((p) => ({ ...p, price: e.target.value }))} />
              <Select label="Pricing unit" value={editForm.pricingUnit} onChange={(e) => setEditForm((p) => ({ ...p, pricingUnit: e.target.value }))}>
                {[...new Set([...PRICING_UNITS, editForm.pricingUnit])].map((u) => <option key={u}>{u}</option>)}
              </Select>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <Btn disabled={savingEdit} onClick={saveEdit}>{savingEdit ? "Saving…" : "Save"}</Btn>
            <Btn variant="ghost" onClick={() => setEditing(null)}>Cancel</Btn>
          </div>
          <button onClick={deleteService} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold text-red-600 hover:bg-red-50">
            <Trash2 className="h-4 w-4" />Delete this service
          </button>
        </Modal>
      )}

      {renaming && (
        <Modal onClose={() => setRenaming(null)} label={`Rename ${renaming.from}`}>
          <p className="text-lg font-bold text-stone-900">Rename group</p>
          <p className="mb-4 text-xs text-stone-500">All services in &ldquo;{renaming.from}&rdquo; move to the new name. Use the name of another group to join them together.</p>
          <form onSubmit={saveRename} className="space-y-4">
            <Input label="Group name" autoFocus maxLength={60} required value={renaming.to} onChange={(e) => setRenaming((r) => (r ? { ...r, to: e.target.value } : r))} />
            <div className="grid grid-cols-2 gap-2">
              <Btn type="submit" disabled={savingRename}>{savingRename ? "Saving…" : "Save"}</Btn>
              <Btn variant="ghost" onClick={() => setRenaming(null)}>Cancel</Btn>
            </div>
          </form>
        </Modal>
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
          <h2 className="text-lg font-bold text-stone-900 md:hidden">Helpers</h2>
          <p className="text-xs text-stone-400 mt-0.5">Invite another artist to help on some days of a booking, or answer invitations you received.</p>
        </div>
        <Btn onClick={() => (showInviteForm ? resetForm() : setShowInviteForm(true))}><Plus className="h-4 w-4" />Invite helper</Btn>
      </div>

      {showInviteForm && (
        <Card className="p-5">
          <form onSubmit={sendInvite} className="space-y-4">
            <Select label="1. Booking *" placeholder="Choose a booking" value={selBookingId} onChange={(e) => { setSelBookingId(e.target.value); setSelEventIds([]); }} required>
              {eligible.map((b) => <option key={b.id} value={b.id}>{b.clientName}{b.occasion ? ` — ${b.occasion}` : ""}{b.city ? ` · ${b.city}` : ""}</option>)}
            </Select>
            {selBookingId && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className={labelCls}>2. Days *</p>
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
            <div className="space-y-1.5">
              <label htmlFor="helper-username" className={labelCls}>3. Helper artist username *</label>
              <div className="relative">
                <input id="helper-username" value={helperUsername} required placeholder="e.g. priya_artist" autoCapitalize="none" autoCorrect="off"
                  onChange={(e) => { setHelperUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "")); setLookupState("idle"); }}
                  onBlur={() => lookupHelper(helperUsername)}
                  className={`${fieldCls} pr-36`} />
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
function BillingTab({ invoices, bookings, profile, showToast, reload, startCreating = false }: { invoices: InvoiceRecord[]; bookings: BookingItem[]; profile: Profile; showToast: (m: string) => void; reload: () => void; startCreating?: boolean }) {
  const [showCreate, setShowCreate] = useState(startCreating);
  const [selBookingId, setSelBookingId] = useState("");
  const [source, setSource] = useState<"people" | "manual">("people");
  const [manualItems, setManualItems] = useState([{ serviceName: "", artistName: profile.displayName, participant: "", quantity: 1, unitPrice: 0 }]);
  const [discount, setDiscount] = useState(0);
  const [travelFee, setTravelFee] = useState(0);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [payForm, setPayForm] = useState({ amount: "", method: "CASH", reference: "", notes: "", paymentDate: todayKey() });
  const [payFor, setPayFor] = useState<string | null>(null);
  const [waMsg, setWaMsg] = useState<{ message: string; url: string } | null>(null);
  useBackToClose(!!waMsg, () => setWaMsg(null));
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
            <Select label="Booking *" placeholder="Choose a booking" value={selBookingId} onChange={(e) => setSelBookingId(e.target.value)} required>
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
                    <input placeholder="Service" value={item.serviceName} onChange={(e) => setManualItems((p) => p.map((x, i) => (i === idx ? { ...x, serviceName: e.target.value } : x)))} className={`${fieldCls} col-span-12 sm:col-span-5`} />
                    <input placeholder="For whom" value={item.participant} onChange={(e) => setManualItems((p) => p.map((x, i) => (i === idx ? { ...x, participant: e.target.value } : x)))} className={`${fieldCls} col-span-5 sm:col-span-3`} />
                    <input type="number" min={1} aria-label="Quantity" value={item.quantity} onChange={(e) => setManualItems((p) => p.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) } : x)))} className={`${fieldCls} col-span-2 sm:col-span-1 px-2`} />
                    <input type="number" min={0} aria-label="Price" value={item.unitPrice} onChange={(e) => setManualItems((p) => p.map((x, i) => (i === idx ? { ...x, unitPrice: Number(e.target.value) } : x)))} className={`${fieldCls} col-span-4 sm:col-span-2 px-2`} />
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
  const [section, setSection] = useState<"info" | "account">("info");
  const [saving, setSaving] = useState<"" | "profile" | "password">("");
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((p) => ({ ...p, [k]: v }));

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving("profile");
    const res = await authFetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, experienceYears: Number(form.experienceYears) }) });
    setSaving("");
    if (res.ok) { showToast("Profile saved!"); reload(); } else { const d = await safeJson<{ error?: string }>(res); showToast(d?.error ?? "Could not save"); }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (pwdForm.newPassword !== pwdForm.confirmPassword) { showToast("Passwords don't match"); return; }
    setSaving("password");
    const res = await authFetch("/api/auth/change-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(pwdForm) });
    setSaving("");
    const d = await safeJson(res);
    if (res.ok) { showToast("Password changed!"); setPwdForm({ currentPassword: "", newPassword: "", confirmPassword: "" }); } else { showToast(String(d?.error ?? "Failed")); }
  }

  return (
    <div className="max-w-2xl space-y-4">
      {/* Who you are and whether clients can see you, at a glance. */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="truncate text-base font-bold text-stone-900">{profile.displayName}</p>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-stone-500">
            <span>@{profile.username}</span>
            <span aria-hidden>·</span>
            <span className={profile.isPublished ? "text-emerald-700" : "text-stone-500"}>{profile.isPublished ? "Visible to clients" : "Hidden from marketplace"}</span>
          </p>
        </div>
        {profile.isPublished && (
          <Link href={`/artist/${profile.username}`} target="_blank" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-[#6b0f2b] hover:underline">
            <ExternalLink className="h-4 w-4" />View public profile
          </Link>
        )}
      </div>

      <Segmented value={section} onChange={setSection} options={[{ key: "info", label: "Public profile" }, { key: "account", label: "Login & security" }]} />

      {section === "info" && (
        <>
          <ProfilePhotos showToast={showToast} onChanged={reload} />

          <form onSubmit={saveProfile} className="space-y-4">
            <ProfileSection title="About you" note="Shown on your public profile.">
              <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
                <Input label="Display name *" value={form.displayName} onChange={(e) => set("displayName", e.target.value)} required />
                <Input label="Years of experience" type="number" inputMode="numeric" min="0" max="50" value={form.experienceYears} onChange={(e) => set("experienceYears", e.target.value)} />
              </div>
              <Textarea label="Bio" value={form.bio} onChange={(e) => set("bio", e.target.value)} rows={4} placeholder="Tell clients about your work, experience and style…" />
            </ProfileSection>

            <ProfileSection title="Where you work" note="Helps clients in your area find you.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="City" value={form.city} onChange={(e) => set("city", e.target.value)} autoComplete="address-level2" />
                <Input label="State" value={form.state} onChange={(e) => set("state", e.target.value)} autoComplete="address-level1" />
              </div>
              <Input label="Service areas" hint="Cities you travel to, separated by commas." value={form.serviceAreas} onChange={(e) => set("serviceAreas", e.target.value)} placeholder="e.g. Ahmedabad, Surat, Vadodara" />
            </ProfileSection>

            <ProfileSection title="Visibility">
              <div className="divide-y divide-stone-100">
                <div className="pb-3">
                  <Switch checked={form.isPublished} onChange={(v) => set("isPublished", v)} label="Show me in the public marketplace" description="People can find and view your profile." />
                </div>
                <div className="pt-3">
                  <Switch checked={form.showPhonePublic} onChange={(v) => set("showPhonePublic", v)} label="Show my phone number publicly" description="Clients see your number on your profile." />
                </div>
              </div>
            </ProfileSection>

            <div className="flex justify-end">
              <Btn type="submit" disabled={saving === "profile"} className="w-full sm:w-auto">{saving === "profile" ? "Saving…" : "Save changes"}</Btn>
            </div>
          </form>
        </>
      )}

      {section === "account" && (
        <>
          <ProfileSection title="Login details" note="You can log in with your email or phone number.">
            <dl className="divide-y divide-stone-100 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 pb-3">
                <dt className={labelCls}>Email</dt>
                <dd className="min-w-0 break-all font-medium text-stone-800">{profile.user.email}</dd>
              </div>
              <UsernameRow username={profile.username} showToast={showToast} reload={reload} />
              <PhoneRow phone={profile.user.phone} showToast={showToast} reload={reload} />
            </dl>
          </ProfileSection>

          <ProfileSection title="Change password">
            <form onSubmit={changePassword} className="max-w-sm space-y-4">
              <Input label="Current password" type="password" autoComplete="current-password" value={pwdForm.currentPassword} onChange={(e) => setPwdForm((p) => ({ ...p, currentPassword: e.target.value }))} required />
              <Input label="New password" type="password" autoComplete="new-password" value={pwdForm.newPassword} onChange={(e) => setPwdForm((p) => ({ ...p, newPassword: e.target.value }))} required />
              <Input label="Confirm new password" type="password" autoComplete="new-password" value={pwdForm.confirmPassword} onChange={(e) => setPwdForm((p) => ({ ...p, confirmPassword: e.target.value }))} required />
              <Btn type="submit" disabled={saving === "password"}>{saving === "password" ? "Changing…" : "Change password"}</Btn>
            </form>
          </ProfileSection>
        </>
      )}
    </div>
  );
}

/** One titled block of the profile page. */
function ProfileSection({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <Card className="p-4 sm:p-5">
      <h3 className="text-sm font-bold text-stone-900">{title}</h3>
      {note && <p className="mt-0.5 text-xs text-stone-500">{note}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </Card>
  );
}

/** Change the username. Old links keep working: they redirect to the new name. */
function UsernameRow({ username, showToast, reload }: { username: string; showToast: (m: string) => void; reload: () => void }) {
  const [editing, setEditing] = useState(false);
  const { value, setValue, check, reset } = useUsernameCheck(username);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useUnsavedGuard(editing && value !== "");

  function close() {
    reset();
    setEditing(false);
    setError("");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy || check.state !== "ok") return;
    setBusy(true);
    setError("");
    const r = await api<{ username: string }>("/api/auth/username", "POST", { username: value });
    setBusy(false);
    if (!r.ok) { setError(errMsg(r, "Could not change your username")); return; }
    showToast(`Your username is now @${r.data?.username ?? value}`);
    close();
    reload();
  }

  const origin = typeof window !== "undefined" ? window.location.host : "";
  return (
    <div className="py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <dt className={labelCls}>Username</dt>
        <dd className="flex items-center gap-2 font-medium text-stone-800">
          @{username}
          {!editing && <Btn size="sm" variant="subtle" onClick={() => setEditing(true)}><Pencil className="h-3.5 w-3.5" />Change</Btn>}
        </dd>
      </div>
      {editing && (
        <form onSubmit={save} className="mt-3 max-w-sm space-y-3 rounded-xl bg-stone-50 p-3 sm:p-4">
          <label className="block space-y-1">
            <span className={labelCls}>New username</span>
            <span className="relative block">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400">@</span>
              <input autoFocus value={value} onChange={(e) => { setValue(e.target.value); setError(""); }} placeholder={username}
                autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" maxLength={24}
                aria-invalid={check.state === "bad"} aria-describedby="username-status" className={`${fieldCls} pl-8`} />
            </span>
          </label>
          <p id="username-status" aria-live="polite" className="min-h-5 text-xs">
            {check.state === "checking" && <span className="text-stone-500">Checking…</span>}
            {check.state === "ok" && <span className="font-semibold text-emerald-700">✓ @{value} is available</span>}
            {check.state === "bad" && <span className="text-red-600">{check.reason}</span>}
            {check.state === "idle" && <span className="text-stone-500">Lowercase letters, numbers, - and _ only.</span>}
          </p>
          {check.state === "ok" && (
            <p className="text-xs text-stone-600">
              Your booking link becomes <span className="break-all font-semibold text-stone-800">{origin}/book/{value}</span>.
              Links with @{username} keep working and open your new page.
            </p>
          )}
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2">
            <Btn type="submit" disabled={busy || check.state !== "ok"}>{busy ? "Saving…" : "Save username"}</Btn>
            <Btn type="button" variant="ghost" onClick={close}>Cancel</Btn>
          </div>
          <p className="text-[11px] text-stone-400">You can change it twice in 14 days.</p>
        </form>
      )}
    </div>
  );
}

/** The account's phone number: shown to clients (if allowed), used for reminders, and a login ID. */
function PhoneRow({ phone, showToast, reload }: { phone: string; showToast: (m: string) => void; reload: () => void }) {
  const [editing, setEditing] = useState(false);
  const [newPhone, setNewPhone] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useUnsavedGuard(editing && (newPhone !== "" || currentPassword !== ""));

  function close() {
    setEditing(false);
    setNewPhone("");
    setCurrentPassword("");
    setError("");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const r = await api<{ phone: string }>("/api/auth/change-phone", "POST", { newPhone: newPhone.trim(), currentPassword });
    setBusy(false);
    if (!r.ok) { setError(errMsg(r, "Could not change your phone number")); return; }
    showToast(`Phone number changed to ${r.data?.phone ?? newPhone}`);
    close();
    reload();
  }

  return (
    <div className="pt-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <dt className={labelCls}>Phone</dt>
        <dd className="flex items-center gap-2 font-medium text-stone-800">
          {phone}
          {!editing && <Btn size="sm" variant="subtle" onClick={() => setEditing(true)}><Pencil className="h-3.5 w-3.5" />Change</Btn>}
        </dd>
      </div>
      {editing && (
        <form onSubmit={save} className="mt-3 max-w-sm space-y-4 rounded-xl bg-stone-50 p-3 sm:p-4">
          <Input label="New phone number" type="tel" inputMode="tel" autoComplete="tel" required value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="10-digit mobile number" />
          <Input label="Current password" type="password" autoComplete="current-password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2">
            <Btn type="submit" disabled={busy}>{busy ? "Saving…" : "Save number"}</Btn>
            <Btn type="button" variant="ghost" onClick={close}>Cancel</Btn>
          </div>
        </form>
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

// --- Connection status ---------------------------------------------------------
function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => { window.removeEventListener("online", cb); window.removeEventListener("offline", cb); };
}
function useOnline() {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}

// --- First-load skeleton (shaped like the dashboard, so nothing jumps) --------
function DashboardSkeleton() {
  const bar = "rounded-lg bg-stone-200/80 animate-pulse";
  return (
    <div className="min-h-[100dvh] bg-shringar-pattern" aria-busy="true" aria-label="Loading your dashboard">
      <div className="fixed inset-y-0 left-0 hidden w-20 bg-[#6b0f2b] md:block lg:w-64" />
      <div className="h-14 bg-[#6b0f2b] md:ml-20 md:bg-transparent lg:ml-64" />
      <div className="mx-auto max-w-6xl space-y-4 px-4 pt-5 md:pl-24 lg:pl-72">
        <div className={`${bar} h-7 w-48`} />
        <div className="grid grid-cols-3 gap-2">
          {[0, 1, 2].map((i) => <div key={i} className={`${bar} h-20 rounded-2xl`} />)}
        </div>
        <div className={`${bar} h-11 w-full rounded-xl`} />
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-2 rounded-2xl border border-stone-200 bg-white/70 p-4">
            <div className={`${bar} h-4 w-2/3`} />
            <div className={`${bar} h-3 w-1/3`} />
            <div className={`${bar} h-3 w-1/2`} />
          </div>
        ))}
      </div>
    </div>
  );
}
