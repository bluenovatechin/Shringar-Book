"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock, CreditCard, Lock, RotateCcw, Unlock, XCircle } from "lucide-react";
import { api, errMsg, fmt, fmtMoney, Badge, Btn, Card, Input, Modal, SearchInput, Select, type SubscriptionInfo } from "../../dashboard/_lib/ui";
import type { AdminCtx } from "../_lib/admin";

interface ArtistSubRow {
  artistId: string;
  userId: string;
  username: string;
  displayName: string;
  fullName: string;
  email: string;
  phone: string;
  accountStatus: "ACTIVE" | "SUSPENDED";
  subscription: SubscriptionInfo;
}

interface SubPaymentAdmin {
  id: string;
  plan: "TRIAL_30" | "MONTHLY" | "QUARTERLY_3M" | "YEARLY";
  durationDays: number;
  amount: number;
  method: string;
  reference: string | null;
  notes: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewNote: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  createdAt: string;
  artist: {
    id: string;
    userId: string;
    username: string;
    displayName: string;
    user: { email: string; phone: string };
  };
}

interface SubCounts {
  pendingPayments: number;
  trial: number;
  active: number;
  expiringSoon: number;
  expiredOrClosed: number;
}

const PLAN_LABELS: Record<string, string> = {
  TRIAL_30: "30d Trial",
  MONTHLY: "Monthly (30d)",
  QUARTERLY_3M: "3 Months (90d)",
  YEARLY: "Yearly (365d)",
};

export default function SubscriptionsTab({ ctx }: { ctx: AdminCtx }) {
  const { showToast, onDenied } = ctx;
  const [artists, setArtists] = useState<ArtistSubRow[]>([]);
  const [payments, setPayments] = useState<SubPaymentAdmin[]>([]);
  const [counts, setCounts] = useState<SubCounts | null>(null);
  const [pricing, setPricing] = useState({ monthlyPrice: 299, quarterlyPrice: 799, yearlyPrice: 2999 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"ALL" | "EXPIRING" | "BLOCKED" | "TRIAL" | "ACTIVE">("ALL");
  const [busy, setBusy] = useState("");
  const [version, setVersion] = useState(0);

  const [grantFor, setGrantFor] = useState<ArtistSubRow | null>(null);
  const [grantForm, setGrantForm] = useState<{ plan: "TRIAL_30" | "MONTHLY" | "QUARTERLY_3M" | "YEARLY"; customDays: string; amount: string; reference: string }>({
    plan: "MONTHLY",
    customDays: "",
    amount: "299",
    reference: "",
  });

  const [closeFor, setCloseFor] = useState<ArtistSubRow | null>(null);
  const [closeReason, setCloseReason] = useState("");

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const r = await api<{ artists: ArtistSubRow[]; payments: SubPaymentAdmin[]; counts: SubCounts; pricing: typeof pricing }>("/api/admin/subscriptions");
      if (cancelled) return;
      setLoading(false);
      if (r.status === 401 || r.status === 403) { onDenied(r.status); return; }
      if (!r.ok || !r.data) { showToast(errMsg(r, "Could not load subscriptions")); return; }
      setArtists(r.data.artists);
      setPayments(r.data.payments);
      setCounts(r.data.counts);
      setPricing(r.data.pricing);
    })();
    return () => { cancelled = true; };
  }, [version, onDenied, showToast]);

  async function act(body: Record<string, unknown>, okMsg: string, key: string) {
    setBusy(key);
    const r = await api("/api/admin/subscriptions", "POST", body);
    setBusy("");
    if (!r.ok) { showToast(errMsg(r, "Action failed")); return false; }
    showToast(okMsg);
    reload();
    return true;
  }

  async function rejectPayment(p: SubPaymentAdmin) {
    const note = window.prompt("Optional reason to show the artist:", "Transaction ID could not be matched");
    if (note === null) return;
    await act({ action: "REJECT_PAYMENT", paymentId: p.id, reviewNote: note.trim() || null }, "Payment rejected", `rej:${p.id}`);
  }

  function openGrant(a: ArtistSubRow) {
    setGrantFor(a);
    setGrantForm({ plan: "MONTHLY", customDays: "", amount: String(pricing.monthlyPrice), reference: "Admin approved" });
  }

  async function submitGrant(e: React.FormEvent) {
    e.preventDefault();
    if (!grantFor) return;
    const customDays = grantForm.customDays.trim() ? Number(grantForm.customDays) : undefined;
    const amount = grantForm.amount.trim() ? Number(grantForm.amount) : undefined;
    const ok = await act(
      {
        action: "GRANT_PLAN",
        artistId: grantFor.artistId,
        plan: grantForm.plan,
        ...(customDays ? { customDays } : {}),
        ...(amount !== undefined ? { amount } : {}),
        reference: grantForm.reference.trim() || "Admin approved",
      },
      `Activated ${PLAN_LABELS[grantForm.plan]} for @${grantFor.username}`,
      "grant",
    );
    if (ok) setGrantFor(null);
  }

  async function submitClose(e: React.FormEvent) {
    e.preventDefault();
    if (!closeFor) return;
    const ok = await act(
      { action: "CLOSE_ACCESS", artistId: closeFor.artistId, reason: closeReason.trim() || null },
      `Closed access for @${closeFor.username}`,
      "close",
    );
    if (ok) { setCloseFor(null); setCloseReason(""); }
  }

  const pendingPayments = payments.filter((p) => p.status === "PENDING");
  const recentReviewed = payments.filter((p) => p.status !== "PENDING").slice(0, 20);

  const filteredArtists = useMemo(() => {
    const q = search.trim().toLowerCase();
    return artists.filter((a) => {
      if (filter === "EXPIRING" && !a.subscription.isExpiringSoon) return false;
      if (filter === "BLOCKED" && !a.subscription.isBlocked) return false;
      if (filter === "TRIAL" && a.subscription.status !== "TRIAL") return false;
      if (filter === "ACTIVE" && a.subscription.status !== "ACTIVE") return false;
      if (!q) return true;
      return (
        a.displayName.toLowerCase().includes(q) ||
        a.username.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.phone.includes(q)
      );
    });
  }, [artists, filter, search]);

  if (loading && artists.length === 0) {
    return <div className="space-y-3" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-stone-200/70" />)}</div>;
  }

  return (
    <div className="space-y-5">
      {/* Counts */}
      {counts && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {[
            { label: "Pending Approvals", val: counts.pendingPayments, cls: counts.pendingPayments > 0 ? "text-amber-700" : "text-stone-900" },
            { label: "30d Trial", val: counts.trial, cls: "text-sky-700" },
            { label: "Active Paid", val: counts.active, cls: "text-emerald-700" },
            { label: "Ending <= 5 Days", val: counts.expiringSoon, cls: counts.expiringSoon > 0 ? "text-amber-700" : "text-stone-700" },
            { label: "Expired / Closed", val: counts.expiredOrClosed, cls: counts.expiredOrClosed > 0 ? "text-red-600" : "text-stone-700" },
          ].map((c) => (
            <Card key={c.label} className="p-3.5">
              <p className="text-[11px] font-medium text-stone-500">{c.label}</p>
              <p className={`mt-1 text-2xl font-bold ${c.cls}`}>{c.val}</p>
            </Card>
          ))}
        </div>
      )}

      {/* Pending Payment Approvals */}
      <Card className="divide-y divide-stone-100 overflow-hidden border-amber-200">
        <div className="flex items-center justify-between bg-amber-50 px-4 py-3">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-amber-700" />
            <h2 className="text-sm font-bold text-amber-950">Pending Payment Approvals ({pendingPayments.length})</h2>
          </div>
          <Btn size="sm" variant="ghost" onClick={reload}><RotateCcw className="h-3.5 w-3.5" /></Btn>
        </div>
        {pendingPayments.length === 0 ? (
          <p className="p-6 text-center text-sm text-stone-500">No payments waiting for approval.</p>
        ) : (
          pendingPayments.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-bold text-stone-900">
                  {p.artist.displayName} <span className="font-normal text-stone-500">@{p.artist.username}</span>
                </p>
                <p className="mt-0.5 text-xs text-stone-600">
                  {PLAN_LABELS[p.plan] ?? p.plan} · <strong>{fmtMoney(p.amount)}</strong> · {p.method}
                  {p.reference ? ` · Ref: ${p.reference}` : ""}
                </p>
                <p className="mt-0.5 text-[11px] text-stone-400">
                  Submitted {fmt(p.createdAt)} · {p.artist.user.phone}{p.notes ? ` · "${p.notes}"` : ""}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Btn size="sm" disabled={busy === `app:${p.id}`}
                  onClick={() => void act({ action: "APPROVE_PAYMENT", paymentId: p.id }, `Approved ${p.durationDays} days for @${p.artist.username}`, `app:${p.id}`)}>
                  <CheckCircle2 className="h-3.5 w-3.5" />Approve ({p.durationDays}d)
                </Btn>
                <Btn size="sm" variant="ghost" disabled={busy === `rej:${p.id}`} onClick={() => void rejectPayment(p)}>
                  <XCircle className="h-3.5 w-3.5 text-red-600" />Reject
                </Btn>
              </div>
            </div>
          ))
        )}
      </Card>

      {/* Artist Countdowns & Manual Controls */}
      <Card className="space-y-4 p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-[1fr_13rem]">
          <SearchInput value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search artist name, @username, phone" />
          <Select aria-label="Filter subscriptions" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
            <option value="ALL">All artists ({artists.length})</option>
            <option value="EXPIRING">Ending in &lt;= 5 days</option>
            <option value="BLOCKED">Expired / Closed</option>
            <option value="TRIAL">30-Day Trial</option>
            <option value="ACTIVE">Active Paid</option>
          </Select>
        </div>

        <ul className="divide-y divide-stone-100">
          {filteredArtists.map((a) => {
            const s = a.subscription;
            return (
              <li key={a.artistId} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-stone-900">{a.displayName}</p>
                    <span className="text-xs text-stone-500">@{a.username}</span>
                    <Badge status={s.status} />
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      s.isBlocked ? "bg-red-100 text-red-700"
                        : s.isExpiringSoon ? "bg-amber-100 text-amber-800"
                        : "bg-emerald-50 text-emerald-700"
                    }`}>
                      {s.isBlocked ? "0 days left" : `${s.daysLeft} ${s.daysLeft === 1 ? "day" : "days"} left`}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-stone-500">
                    {s.planLabel} · Starts {fmt(s.startAt)} · Ends {fmt(s.endsAt)} · {a.phone}
                  </p>
                  {s.closedReason && s.status === "CLOSED" && (
                    <p className="mt-0.5 text-xs text-red-600">Closed reason: {s.closedReason}</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Btn size="sm" variant="ghost" onClick={() => openGrant(a)}>
                    <CreditCard className="h-3.5 w-3.5" />Approve / Grant Plan
                  </Btn>
                  {s.status === "CLOSED" ? (
                    <Btn size="sm" variant="ghost" disabled={busy === `reopen:${a.artistId}`}
                      onClick={() => void act({ action: "REOPEN_ACCESS", artistId: a.artistId }, `Reopened @${a.username}`, `reopen:${a.artistId}`)}>
                      <Unlock className="h-3.5 w-3.5 text-emerald-700" />Reopen
                    </Btn>
                  ) : (
                    <Btn size="sm" variant="ghost" onClick={() => { setCloseFor(a); setCloseReason(""); }}>
                      <Lock className="h-3.5 w-3.5 text-red-600" />Close Access
                    </Btn>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      {/* Recent Approved / Rejected History */}
      {recentReviewed.length > 0 && (
        <Card className="divide-y divide-stone-100 overflow-hidden">
          <div className="bg-stone-50/70 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-stone-500">
            Recent Reviewed Subscription Payments
          </div>
          {recentReviewed.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
              <div>
                <p className="font-semibold text-stone-800">@{p.artist.username} · {PLAN_LABELS[p.plan] ?? p.plan} · {fmtMoney(p.amount)}</p>
                <p className="text-stone-500">{fmt(p.createdAt)} · {p.reference ?? p.method}{p.periodEnd ? ` · Ends ${fmt(p.periodEnd)}` : ""}</p>
              </div>
              <Badge status={p.status === "APPROVED" ? "APPROVED" : "REJECTED"} />
            </div>
          ))}
        </Card>
      )}

      {/* Grant / Approve Plan Modal */}
      {grantFor && (
        <Modal onClose={() => setGrantFor(null)} label="Approve or grant plan">
          <form onSubmit={submitGrant} className="space-y-4">
            <p className="pr-12 text-base font-bold text-stone-900">Activate Plan for {grantFor.displayName}</p>
            <Select
              label="Plan"
              value={grantForm.plan}
              onChange={(e) => {
                const plan = e.target.value as typeof grantForm.plan;
                const price = plan === "MONTHLY" ? pricing.monthlyPrice : plan === "QUARTERLY_3M" ? pricing.quarterlyPrice : plan === "YEARLY" ? pricing.yearlyPrice : 0;
                setGrantForm((p) => ({ ...p, plan, amount: String(price) }));
              }}
            >
              <option value="MONTHLY">Monthly Plan (30 days)</option>
              <option value="QUARTERLY_3M">3 Months Plan (90 days)</option>
              <option value="YEARLY">Yearly Plan (365 days)</option>
              <option value="TRIAL_30">30-Day Free Access / Testing Team</option>
            </Select>
            <div className="grid grid-cols-2 gap-3">
              <Input label="Amount ₹" type="number" min={0} value={grantForm.amount} onChange={(e) => setGrantForm((p) => ({ ...p, amount: e.target.value }))} />
              <Input label="Custom days (optional)" type="number" min={1} max={1095} placeholder="Auto from plan" value={grantForm.customDays} onChange={(e) => setGrantForm((p) => ({ ...p, customDays: e.target.value }))} />
            </div>
            <Input label="Reference / Note" value={grantForm.reference} onChange={(e) => setGrantForm((p) => ({ ...p, reference: e.target.value }))} />
            <div className="grid grid-cols-2 gap-2">
              <Btn type="submit" disabled={busy === "grant"}>{busy === "grant" ? "Activating…" : "Activate Plan"}</Btn>
              <Btn type="button" variant="ghost" onClick={() => setGrantFor(null)}>Cancel</Btn>
            </div>
          </form>
        </Modal>
      )}

      {/* Close Access Modal */}
      {closeFor && (
        <Modal onClose={() => setCloseFor(null)} label="Close artist access">
          <form onSubmit={submitClose} className="space-y-4">
            <p className="pr-12 text-base font-bold text-red-700">Close access for {closeFor.displayName}?</p>
            <p className="text-xs text-stone-600">They will still be able to log in, see the renewal/payment screen, and submit payment — but their CRM features will be locked until reopened or paid.</p>
            <Input label="Message shown to artist (optional)" placeholder="e.g. Monthly subscription due — please pay and submit UTR" value={closeReason} onChange={(e) => setCloseReason(e.target.value)} />
            <div className="grid grid-cols-2 gap-2">
              <Btn type="submit" variant="danger" disabled={busy === "close"}>{busy === "close" ? "Closing…" : "Close Access"}</Btn>
              <Btn type="button" variant="ghost" onClick={() => setCloseFor(null)}>Cancel</Btn>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
