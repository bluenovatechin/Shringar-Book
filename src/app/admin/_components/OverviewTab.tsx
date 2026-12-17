"use client";

import { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { api, errMsg, fmt, fmtMoney, Btn, Card, STATUS_META } from "../../dashboard/_lib/ui";
import type { AdminCtx } from "../_lib/admin";

interface TopArtist { artistId: string; displayName: string; username: string; value: number }
interface Overview {
  artists: { total: number; last7: number; last30: number; published: number; pending: number };
  clients: { total: number };
  bookings: { total: number; last7: number; last30: number; byStatus: Record<string, number> };
  money: {
    collectedAllTime: number; collectedThisMonth: number; collectedLastMonth: number;
    invoicedAllTime: number; outstanding: number; openInvoices: number;
  };
  monthly: { month: string; signups: number; bookings: number; collected: number }[];
  topByBookings: TopArtist[];
  topByCollected: TopArtist[];
  recentSignups: { id: string; fullName: string; createdAt: string; artistProfile: { username: string; city: string | null } | null }[];
}

const STATUS_ORDER = [
  "NEW_ENQUIRY", "UNDER_REVIEW", "AVAILABILITY_APPROVED", "QUOTATION_DRAFT", "QUOTATION_SENT",
  "NEGOTIATION", "AWAITING_CONFIRMATION", "CONFIRMED", "COMPLETED", "CANCELLED", "REJECTED",
];

const monthLabel = (ym: string) =>
  new Date(`${ym}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });

/** "+12% vs last month" style comparison; nothing when there is no base to compare with. */
function change(now: number, before: number): string | null {
  if (!before) return null;
  const pct = Math.round(((now - before) / before) * 100);
  return `${pct >= 0 ? "+" : ""}${pct}% vs last month`;
}

export default function OverviewTab({ ctx, onOpenArtist, onShowPending }: { ctx: AdminCtx; onOpenArtist: (username: string) => void; onShowPending: () => void }) {
  const [data, setData] = useState<Overview | null>(null);
  const [failed, setFailed] = useState("");
  const [version, setVersion] = useState(0);
  const { onDenied } = ctx;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await api<Overview>("/api/admin/overview");
      if (cancelled) return;
      if (r.status === 401 || r.status === 403) { onDenied(r.status); return; }
      if (r.ok && r.data) { setData(r.data); setFailed(""); } else setFailed(errMsg(r, "Could not load the overview"));
    })();
    return () => { cancelled = true; };
  }, [version, onDenied]);

  if (failed) {
    return (
      <Card className="p-6 text-center text-sm text-red-600">
        {failed}
        <div className="mt-3"><Btn size="sm" variant="ghost" onClick={() => setVersion((v) => v + 1)}><RotateCcw className="h-3.5 w-3.5" /> Try again</Btn></div>
      </Card>
    );
  }
  if (!data) {
    return <div className="space-y-3" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-stone-200/70" />)}</div>;
  }

  const statusRows = STATUS_ORDER.map((s) => ({ status: s, count: data.bookings.byStatus[s] ?? 0 })).filter((r) => r.count > 0);
  const maxStatus = Math.max(1, ...statusRows.map((r) => r.count));
  const vsLast = change(data.money.collectedThisMonth, data.money.collectedLastMonth);

  return (
    <div className="space-y-5">
      {data.artists.pending > 0 && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span className="flex-1"><strong>{data.artists.pending} new artist{data.artists.pending === 1 ? " is" : "s are"} waiting for approval.</strong> They can&apos;t be seen or booked until you approve them.</span>
          <Btn size="sm" onClick={onShowPending}>Review</Btn>
        </div>
      )}
      {/* Headline figures */}
      <Card className="grid grid-cols-2 divide-stone-100 lg:grid-cols-4 lg:divide-x">
        <Figure label="Artists" value={data.artists.total.toLocaleString("en-IN")} note={`${data.artists.published} published · +${data.artists.last7} this week`} />
        <Figure label="Bookings" value={data.bookings.total.toLocaleString("en-IN")} note={`+${data.bookings.last7} this week · +${data.bookings.last30} in 30 days`} />
        <Figure label="Collected this month" value={fmtMoney(data.money.collectedThisMonth)} note={vsLast ?? `Last month ${fmtMoney(data.money.collectedLastMonth)}`} />
        <Figure label="Still to collect" value={fmtMoney(data.money.outstanding)} note={`${data.money.openInvoices} unpaid invoice${data.money.openInvoices === 1 ? "" : "s"}`} />
      </Card>

      <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
        {/* Month by month */}
        <Card className="p-4 sm:p-5">
          <h2 className="text-sm font-bold text-stone-900">Last 6 months</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[22rem] text-sm">
              <thead>
                <tr className="border-b border-stone-100 text-left text-xs text-stone-500">
                  <th scope="col" className="py-2 font-medium">Month</th>
                  <th scope="col" className="py-2 text-right font-medium">New artists</th>
                  <th scope="col" className="py-2 text-right font-medium">Bookings</th>
                  <th scope="col" className="py-2 text-right font-medium">Collected</th>
                </tr>
              </thead>
              <tbody>
                {[...data.monthly].reverse().map((m) => (
                  <tr key={m.month} className="border-b border-stone-50 last:border-0">
                    <th scope="row" className="py-2 text-left font-medium text-stone-700">{monthLabel(m.month)}</th>
                    <td className="py-2 text-right tabular-nums text-stone-700">{m.signups}</td>
                    <td className="py-2 text-right tabular-nums text-stone-700">{m.bookings}</td>
                    <td className="py-2 text-right tabular-nums text-stone-900">{fmtMoney(m.collected)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-stone-500">
            All time: {fmtMoney(data.money.collectedAllTime)} collected of {fmtMoney(data.money.invoicedAllTime)} invoiced · {data.clients.total.toLocaleString("en-IN")} clients
          </p>
        </Card>

        {/* Bookings by stage */}
        <Card className="p-4 sm:p-5">
          <h2 className="text-sm font-bold text-stone-900">Bookings by stage</h2>
          {statusRows.length === 0 ? (
            <p className="mt-6 text-center text-sm text-stone-400">No bookings yet.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {statusRows.map((r) => (
                <li key={r.status} className="grid grid-cols-[8.5rem_1fr_2.5rem] items-center gap-2 text-xs" title={`${STATUS_META[r.status]?.label ?? r.status}: ${r.count}`}>
                  <span className="truncate text-stone-600">{STATUS_META[r.status]?.label ?? r.status}</span>
                  <span className="h-2.5 rounded-r bg-stone-100">
                    <span className="block h-full rounded-r bg-[#6b0f2b]" style={{ width: `${Math.max(2, (r.count / maxStatus) * 100)}%` }} />
                  </span>
                  <span className="text-right tabular-nums text-stone-800">{r.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        <TopList title="Most bookings, last 30 days" rows={data.topByBookings} format={(v) => `${v} booking${v === 1 ? "" : "s"}`} onOpen={onOpenArtist} />
        <TopList title="Most collected, last 30 days" rows={data.topByCollected} format={fmtMoney} onOpen={onOpenArtist} />
        <Card className="p-4 sm:p-5">
          <h2 className="text-sm font-bold text-stone-900">Newest artists</h2>
          {data.recentSignups.length === 0 ? (
            <p className="mt-4 text-sm text-stone-400">No artists yet.</p>
          ) : (
            <ul className="mt-2 divide-y divide-stone-50">
              {data.recentSignups.map((u) => (
                <li key={u.id} className="flex items-baseline justify-between gap-2 py-2 text-sm">
                  <button
                    className="min-w-0 truncate text-left font-medium text-stone-800 hover:text-[#6b0f2b] hover:underline disabled:hover:no-underline"
                    disabled={!u.artistProfile}
                    onClick={() => u.artistProfile && onOpenArtist(u.artistProfile.username)}
                  >
                    {u.fullName}
                    {u.artistProfile?.city && <span className="font-normal text-stone-500"> · {u.artistProfile.city}</span>}
                  </button>
                  <span className="shrink-0 text-xs text-stone-500">{fmt(u.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function Figure({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="border-stone-100 p-4 sm:p-5 [&:nth-child(-n+2)]:border-b lg:[&:nth-child(-n+2)]:border-b-0 [&:nth-child(odd)]:border-r lg:[&:nth-child(odd)]:border-r-0">
      <p className="text-xs font-medium text-stone-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-stone-900">{value}</p>
      <p className="mt-1 text-xs text-stone-500">{note}</p>
    </div>
  );
}

function TopList({ title, rows, format, onOpen }: { title: string; rows: TopArtist[]; format: (v: number) => string; onOpen: (username: string) => void }) {
  return (
    <Card className="p-4 sm:p-5">
      <h2 className="text-sm font-bold text-stone-900">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-stone-400">Nothing in the last 30 days.</p>
      ) : (
        <ol className="mt-2 divide-y divide-stone-50">
          {rows.map((r, i) => (
            <li key={r.artistId} className="flex items-baseline gap-2 py-2 text-sm">
              <span className="w-4 shrink-0 text-xs tabular-nums text-stone-400">{i + 1}</span>
              <button className="min-w-0 flex-1 truncate text-left font-medium text-stone-800 hover:text-[#6b0f2b] hover:underline" onClick={() => onOpen(r.username)}>
                {r.displayName}
              </button>
              <span className="shrink-0 tabular-nums text-stone-700">{format(r.value)}</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
