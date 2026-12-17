"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck, LogOut } from "lucide-react";
import { authFetch, clearTabToken, UNAUTHORIZED_EVENT } from "@/lib/session";
import { onSectionChange, pushSection } from "@/lib/backStack";
import { Btn, Card, Segmented } from "../dashboard/_lib/ui";
import ErrorsTab from "../dashboard/_components/ErrorsTab";
import type { AdminCtx } from "./_lib/admin";
import OverviewTab from "./_components/OverviewTab";
import ArtistsTab, { type ArtistStats } from "./_components/ArtistsTab";
import ClientsTab from "./_components/ClientsTab";
import ActivityTab from "./_components/ActivityTab";

type Tab = "overview" | "artists" | "clients" | "activity" | "errors";

export default function AdminPage() {
  const router = useRouter();
  const [tab, setTabState] = useState<Tab>("overview");
  // Tabs live in the address (/admin#artists): back/forward and refresh keep the tab.
  const tabRef = useRef<Tab>("overview");
  useEffect(() => { tabRef.current = tab; }, [tab]);
  const setTab = useCallback((t: Tab) => {
    if (tabRef.current === t) return;
    tabRef.current = t;
    setTabState(t);
    setTimeout(() => pushSection({ bmaTab: t }, t === "overview" ? window.location.pathname : `#${t}`), 0);
  }, []);
  useEffect(() => {
    const fromHash = (): Tab => {
      const h = window.location.hash.slice(1);
      return (["overview", "artists", "clients", "activity", "errors"] as string[]).includes(h) ? (h as Tab) : "overview";
    };
    onSectionChange(() => setTabState(fromHash()));
    const t = setTimeout(() => setTabState(fromHash()), 0);
    return () => { clearTimeout(t); onSectionChange(null); };
  }, []);
  const [denied, setDenied] = useState<"" | "signin" | "forbidden">("");
  const [toast, setToast] = useState("");
  const [stats, setStats] = useState<ArtistStats | null>(null);
  // Overview → "open this artist" lands on the Artists tab with that search filled in.
  const [artistSearch, setArtistSearch] = useState({ q: "", key: 0 });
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

  async function logout() {
    await authFetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    await clearTabToken();
    router.replace("/login");
  }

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
    { key: "clients", label: "Clients" },
    { key: "activity", label: "Activity log" },
    { key: "errors", label: "App errors" },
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
          <div>
            <p className="text-sm font-semibold text-[#6b0f2b]">Shringar Book</p>
            <h1 className="text-2xl font-bold text-stone-900">Admin panel</h1>
            {stats && (
              <p className="mt-0.5 text-xs text-stone-500">
                {stats.active} active · {stats.suspended} suspended · {stats.published} published on the marketplace
              </p>
            )}
          </div>
          <Btn size="sm" variant="ghost" onClick={logout}><LogOut className="h-3.5 w-3.5" /> Log out</Btn>
        </header>

        <Segmented value={tab} onChange={setTab} options={tabs} />

        {tab === "overview" && (
          <OverviewTab ctx={ctx} onOpenArtist={(username) => { setArtistSearch((s) => ({ q: username, key: s.key + 1 })); setTab("artists"); }} />
        )}
        {tab === "artists" && (
          <ArtistsTab
            key={artistSearch.key}
            ctx={ctx}
            initialQuery={artistSearch.q}
            onStats={setStats}
            onShowActivity={(id, label) => { setActivityTarget({ id, label }); setTab("activity"); }}
          />
        )}
        {tab === "clients" && <ClientsTab ctx={ctx} />}
        {tab === "activity" && <ActivityTab ctx={ctx} target={activityTarget} onClearTarget={() => setActivityTarget(null)} />}
        {tab === "errors" && <ErrorsTab showToast={showToast} endpoint="/api/admin/errors" />}
      </div>
    </div>
  );
}
