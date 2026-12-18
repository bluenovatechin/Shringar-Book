"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, ChevronDown, Monitor, RotateCcw, Server, Smartphone } from "lucide-react";
import { api, errMsg, fmt, Btn, Card } from "../_lib/ui";

interface ErrorItem {
  id: string; source: "server" | "client"; message: string; stack: string | null; path: string | null;
  userId: string | null; userAgent: string | null; count: number; createdAt: string; lastSeenAt: string;
  /** Filled in by the admin endpoint: who hit the error. */
  userName?: string | null;
}

const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return fmt(iso);
};

/**
 * List of app errors (built-in error tracking).
 * Used by the owner in the dashboard (/api/errors) and by admins in the admin panel (/api/admin/errors).
 */
export default function ErrorsTab({ showToast, endpoint = "/api/errors" }: { showToast: (m: string) => void; endpoint?: string }) {
  const [items, setItems] = useState<ErrorItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await api<{ errors: ErrorItem[] }>(endpoint);
      if (cancelled) return;
      if (r.ok && r.data) { setItems(r.data.errors); setFailed(""); } else setFailed(errMsg(r, "Could not load errors"));
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [version, endpoint]);

  async function resolve(id?: string) {
    if (!id && !confirm("Clear the whole list?")) return;
    const r = await api(endpoint, "DELETE", id ? { id } : { all: true });
    if (!r.ok) { showToast(errMsg(r, "Could not clear")); return; }
    setItems((list) => (id ? list.filter((x) => x.id !== id) : []));
    showToast(id ? "Marked as fixed" : "List cleared");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-stone-500">Errors from the server and from artists&apos; phones. Same problem = one row with a count. Kept 30 days.</p>
        <div className="flex gap-2">
          <Btn size="sm" variant="ghost" onClick={reload}><RotateCcw className="h-3.5 w-3.5" />Refresh</Btn>
          {items.length > 0 && <Btn size="sm" variant="ghost" onClick={() => resolve()}>Clear all</Btn>}
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-stone-200/70" />)}</div>
      ) : failed ? (
        <Card className="p-6 text-center text-sm text-red-600">{failed}</Card>
      ) : items.length === 0 ? (
        <Card className="p-10 text-center">
          <Check className="mx-auto mb-2 h-8 w-8 text-emerald-700" />
          <p className="font-semibold text-stone-800">No errors</p>
          <p className="text-sm text-stone-500">Everything is running smoothly.</p>
        </Card>
      ) : (
        <ul className="space-y-2">
          {items.map((e) => {
            const isOpen = open === e.id;
            const Icon = e.source === "server" ? Server : /Mobile|Android|iPhone/i.test(e.userAgent ?? "") ? Smartphone : Monitor;
            return (
              <li key={e.id} className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
                <button onClick={() => setOpen(isOpen ? null : e.id)} aria-expanded={isOpen} className="flex w-full items-start gap-3 p-3 text-left hover:bg-stone-50">
                  <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${e.source === "server" ? "text-red-600" : "text-amber-700"}`} />
                  <span className="min-w-0 flex-1">
                    <span className={`block break-words text-sm font-semibold text-stone-900 ${isOpen ? "" : "line-clamp-2"}`}>{e.message}</span>
                    <span className="mt-0.5 block text-xs text-stone-500">
                      {e.source === "server" ? "Server" : "Browser"} · {e.path ?? "—"} · last {ago(e.lastSeenAt)}
                    </span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${e.count > 10 ? "bg-red-50 text-red-700" : "bg-stone-100 text-stone-600"}`}>×{e.count}</span>
                  <ChevronDown className={`mt-0.5 h-4 w-4 shrink-0 text-stone-500 transition ${isOpen ? "rotate-180" : ""}`} />
                </button>
                {isOpen && (
                  <div className="space-y-2 border-t border-stone-100 bg-stone-50 p-3 text-xs text-stone-600">
                    <p>First seen {fmt(e.createdAt)} · {e.userName ?? (e.userId ? `user ${e.userId}` : "no login")}</p>
                    {e.userAgent && <p className="break-words text-stone-500">{e.userAgent}</p>}
                    {e.stack && <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-white p-2 font-mono text-[11px] text-stone-700">{e.stack}</pre>}
                    <Btn size="sm" onClick={() => resolve(e.id)}><Check className="h-3.5 w-3.5" />Mark as fixed</Btn>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
