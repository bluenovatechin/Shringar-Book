"use client";

import { useEffect, useState } from "react";
import { Search, X, ChevronDown } from "lucide-react";
import { api, errMsg, Card, Input } from "../../dashboard/_lib/ui";
import { ago, Pager, type AdminCtx, type Paging } from "../_lib/admin";

interface Entry {
  id: string;
  createdAt: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string | null;
  summary: string;
  details: Record<string, { from: unknown; to: unknown }> | Record<string, unknown> | null;
}

const ACTION_LABEL: Record<string, string> = {
  "artist.update": "Edited artist",
  "artist.suspend": "Suspended artist",
  "artist.reset_password": "Reset password",
  "artist.delete": "Deleted artist",
  "artist.sign_out_all": "Signed out devices",
  "artist.support_view": "Support view",
  "client.update": "Edited client",
  "client.delete": "Deleted client",
  "client.merge": "Merged clients",
  // Older entries, from before artists named their own service groups.
  "category.create": "Added category",
  "category.update": "Edited category",
  "category.hide": "Hid category",
  "error.resolve": "Fixed error",
  "error.clear_all": "Cleared errors",
};

const show = (v: unknown) => (v === null || v === undefined || v === "" ? "(empty)" : typeof v === "object" ? JSON.stringify(v) : String(v));

/** Everything admins changed, newest first. Can be narrowed to one artist or client. */
export default function ActivityTab({ ctx, target, onClearTarget }: { ctx: AdminCtx; target: { id: string; label: string } | null; onClearTarget: () => void }) {
  const { showToast, onDenied } = ctx;
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [paging, setPaging] = useState<Paging | null>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);

  const q = query.trim();
  const targetId = target?.id ?? "";
  useEffect(() => {
    let cancelled = false;
    const id = window.setTimeout(async () => {
      const p = new URLSearchParams({ page: String(page) });
      if (q) p.set("q", q);
      if (targetId) p.set("targetId", targetId);
      const r = await api<{ entries: Entry[]; paging: Paging }>(`/api/admin/audit?${p}`);
      if (cancelled) return;
      if (r.status === 401 || r.status === 403) { onDenied(r.status); return; }
      if (!r.ok || !r.data) { showToast(errMsg(r, "Could not load activity")); setEntries((e) => e ?? []); return; }
      setEntries(r.data.entries);
      setPaging(r.data.paging);
    }, 250);
    return () => { cancelled = true; window.clearTimeout(id); };
  }, [q, targetId, page, onDenied, showToast]);

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
        <Input value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} placeholder="Search by name, email or admin" aria-label="Search activity" className="pl-9" />
      </div>
      {target && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-stone-700">
          Showing changes to <strong>{target.label}</strong>
          <button onClick={() => { onClearTarget(); setPage(1); }} className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 text-xs font-semibold text-stone-600 hover:bg-stone-50">
            <X className="h-3 w-3" /> Show everything
          </button>
        </p>
      )}

      {entries === null ? (
        <div className="space-y-2" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-stone-200/70" />)}</div>
      ) : entries.length === 0 ? (
        <p className="py-8 text-center text-sm text-stone-400">{q || target ? "Nothing matches." : "No admin changes recorded yet."}</p>
      ) : (
        <ul className="divide-y divide-stone-100">
          {entries.map((e) => {
            const hasDetails = !!e.details && Object.keys(e.details).length > 0;
            const isOpen = open === e.id;
            return (
              <li key={e.id} className="py-2.5">
                <button
                  className="flex w-full items-start gap-3 text-left disabled:cursor-default"
                  onClick={() => setOpen(isOpen ? null : e.id)}
                  disabled={!hasDetails}
                  aria-expanded={hasDetails ? isOpen : undefined}
                >
                  <span className="w-28 shrink-0 text-xs font-semibold text-[#6b0f2b]">{ACTION_LABEL[e.action] ?? e.action}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-stone-800">{e.summary}</span>
                    <span className="block text-xs text-stone-500" title={new Date(e.createdAt).toLocaleString("en-IN")}>
                      {e.adminEmail} · {ago(e.createdAt)}
                    </span>
                  </span>
                  {hasDetails && <ChevronDown className={`mt-0.5 h-4 w-4 shrink-0 text-stone-400 transition ${isOpen ? "rotate-180" : ""}`} />}
                </button>
                {isOpen && e.details && (
                  <dl className="ml-0 mt-2 space-y-1 rounded-xl bg-stone-50 p-3 text-xs sm:ml-31">
                    {Object.entries(e.details).map(([k, v]) => (
                      <div key={k} className="flex flex-wrap gap-x-2">
                        <dt className="font-semibold text-stone-600">{k}</dt>
                        <dd className="break-all text-stone-700">
                          {v && typeof v === "object" && "from" in v && "to" in v
                            ? <>{show((v as { from: unknown }).from)} → {show((v as { to: unknown }).to)}</>
                            : show(v)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Pager paging={paging} onPage={setPage} />
    </Card>
  );
}
