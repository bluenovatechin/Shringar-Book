"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck, LogOut, UserCog } from "lucide-react";
import { authFetch, clearTabToken, UNAUTHORIZED_EVENT } from "@/lib/session";
import { onSectionChange, pushSection } from "@/lib/backStack";
import { adminPath, adminTabFromUrl, type AdminTabKey } from "@/lib/appPaths";
import { api, Btn, Card, Segmented } from "../dashboard/_lib/ui";
import ErrorsTab from "../dashboard/_components/ErrorsTab";
import type { AdminCtx } from "./_lib/admin";
import OverviewTab from "./_components/OverviewTab";
import ArtistsTab, { type ArtistStats, type ArtistView } from "./_components/ArtistsTab";
import SubscriptionsTab from "./_components/SubscriptionsTab";
import FeedbackAdminTab from "./_components/FeedbackAdminTab";
import ClientsTab from "./_components/ClientsTab";
import BookingsTab from "./_components/BookingsTab";
import ActivityTab from "./_components/ActivityTab";
import SettingsTab from "./_components/SettingsTab";
import AccountTab from "./_components/AccountTab";

type Tab = AdminTabKey;

/** The tab in the address (/admin/artists). Old #links and unknown addresses show the clean address. */
function tabFromUrl(): Tab {
  const { tab, known } = adminTabFromUrl(window.location);
  if (!known) window.history.replaceState(window.history.state, "", adminPath(tab) + window.location.search);
  return tab;
}

export default function AdminApp() {
  const router = useRouter();
  const [tab, setTabState] = useState<Tab>("overview");
  // Tabs live in the address (/admin/artists): back/forward and refresh keep the tab.
  const tabRef = useRef<Tab>("overview");
  useEffect(() => { tabRef.current = tab; }, [tab]);
  const setTab = useCallback((t: Tab) => {
    if (tabRef.current === t) return;
    tabRef.current = t;
    setTabState(t);
    setTimeout(() => pushSection({ bmaTab: t }, adminPath(t)), 0);
  }, []);
  useEffect(() => {
    onSectionChange(() => setTabState(tabFromUrl()));
    const t = setTimeout(() => setTabState(tabFromUrl()), 0);
    return () => { clearTimeout(t); onSectionChange(null); };
  }, []);
  const [denied, setDenied] = useState<"" | "signin" | "forbidden">("");
  const [toast, setToast] = useState("");
  const [stats, setStats] = useState<ArtistStats | null>(null);
  const [me, setMe] = useState<{ fullName: string; email: string } | null>(null);
  // Overview → "open this artist" lands on the Artists tab with that search (or view) filled in.
  const [artistSearch, setArtistSearch] = useState<{ q: string; view: ArtistView; key: number }>({ q: "", view: "", key: 0 });
  const [activityTarget, setActivityTarget] = useState<{ id: string; label: string } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 3500);
  }, []);
  const onDenied = useCallback((status: number) => setDenied(status === 401 ? "signin" : "forbidden"), []);
  const ctx = useMemo<AdminCtx>(() => ({ showToast, onDenied }), [showToast, onDenied]);

  useEffect(() => {
    const onUnauthorized = () => setDenied("signin");
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void api<{ admin: { fullName: string; email: string } }>("/api/admin/me").then((r) => {
      if (cancelled) return;
      if (r.status === 401 || r.status === 403) { onDenied(r.status); return; }
      if (r.ok && r.data) setMe(r.data.admin);
    });
    return () => { cancelled = true; };
  }, [onDenied]);

  async function logout() {
    await authFetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    await clearTabToken();
    router.replace("/login");
  }

  const openArtists = (q: string, view: ArtistView = "") => {
    setArtistSearch((s) => ({ q, view, key: s.key + 1 }));
    setTab("artists");
  };

  if (denied) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-shringar-pattern px-4">
        <Card className="max-w-md p-6 text-center">
          <ShieldCheck className="mx-auto h-10 w-10 text-[#6b0f2b]" />
          <h1 className="mt-3 text-lg font-bold text-stone-900">Admin panel</h1>
          <p className="mt-1 text-sm text-stone-600">
            {denied === "signin"
              ? "Please sign in with an admin account."
              : "This account isn't an admin. Sign in with an admin account in this tab."}
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <Link href="/login" className="inline-flex min-h-11 items-center rounded-xl bg-[#6b0f2b] px-4 text-sm font-semibold text-white">Sign in</Link>
            {denied === "forbidden" && (
              <Link href="/dashboard" className="inline-flex min-h-11 items-center rounded-xl border border-stone-200 px-4 text-sm font-semibold text-stone-700">Go to my dashboard</Link>
            )}
          </div>
        </Card>
      </div>
    );
  }

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: "overview", label: "Overview" },
    { key: "artists", label: "Artists", count: stats?.total },
    { key: "subscriptions", label: "Subscriptions" },
    { key: "clients", label: "Clients" },
    { key: "bookings", label: "Bookings" },
    { key: "feedback", label: "Feedback" },
    { key: "activity", label: "Activity log" },
    { key: "errors", label: "App errors" },
    { key: "settings", label: "Site settings" },
    { key: "account", label: "Admins & my account" },
  ];

  return (
    <div className="min-h-screen bg-shringar-pattern px-4 py-5 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-6xl space-y-5">
        {toast && (
          <div role="status" className="fixed bottom-6 left-1/2 z-[80] max-w-[90vw] -translate-x-1/2 rounded-2xl bg-stone-900 px-5 py-3 text-center text-sm font-semibold text-white shadow-xl">
            {toast}
          </div>
        )}

        <header className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#6b0f2b]">Shringar Book</p>
            <h1 className="text-2xl font-bold text-stone-900">Admin panel</h1>
            {stats && (
              <p className="mt-0.5 text-xs text-stone-500">
                {stats.active} active · {stats.suspended} suspended · {stats.published} published
                {stats.pending > 0 ? ` · ${stats.pending} waiting for approval` : ""}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Btn size="sm" variant="ghost" onClick={() => setTab("account")} title={me ? `${me.fullName} · ${me.email}` : "My account"}>
              <UserCog className="h-3.5 w-3.5" /> <span className="max-w-[9rem] truncate">{me?.fullName ?? "My account"}</span>
            </Btn>
            <Btn size="sm" variant="ghost" onClick={logout}><LogOut className="h-3.5 w-3.5" /> Log out</Btn>
          </div>
        </header>

        <Segmented value={tab} onChange={setTab} options={tabs} />

        {tab === "overview" && (
          <OverviewTab ctx={ctx} onOpenArtist={(username) => openArtists(username)} onShowPending={() => openArtists("", "PENDING")} />
        )}
        {tab === "artists" && (
          <ArtistsTab
            key={artistSearch.key}
            ctx={ctx}
            initialQuery={artistSearch.q}
            initialView={artistSearch.view}
            onStats={setStats}
            onShowActivity={(id, label) => { setActivityTarget({ id, label }); setTab("activity"); }}
          />
        )}
        {tab === "subscriptions" && <SubscriptionsTab ctx={ctx} />}
        {tab === "clients" && <ClientsTab ctx={ctx} />}
        {tab === "bookings" && <BookingsTab ctx={ctx} />}
        {tab === "feedback" && <FeedbackAdminTab ctx={ctx} />}
        {tab === "activity" && <ActivityTab ctx={ctx} target={activityTarget} onClearTarget={() => setActivityTarget(null)} />}
        {tab === "errors" && <ErrorsTab showToast={showToast} endpoint="/api/admin/errors" />}
        {tab === "settings" && <SettingsTab ctx={ctx} onShowPending={() => openArtists("", "PENDING")} />}
        {tab === "account" && <AccountTab ctx={ctx} onLogout={logout} />}
      </div>
    </div>
  );
}
