"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, Copy, CreditCard, Lock, LogOut, Sparkles } from "lucide-react";
import { api, errMsg, fmt, fmtMoney, Badge, Btn, Card, Input, Select, Textarea, type SubscriptionInfo } from "../_lib/ui";

interface PlanOption {
  key: "MONTHLY" | "QUARTERLY_3M" | "YEARLY";
  label: string;
  shortLabel: string;
  durationDays: number;
  badge: string;
  description: string;
  amount: number;
}

interface SubPaymentRow {
  id: string;
  plan: string;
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
}

const PLAN_LABELS: Record<string, string> = {
  TRIAL_30: "30-Day Free Trial",
  MONTHLY: "Monthly Plan (30 Days)",
  QUARTERLY_3M: "3 Months Plan (90 Days)",
  YEARLY: "Yearly Plan (365 Days)",
};

export default function SubscriptionTab({
  showToast,
  onUpdated,
  blockedMode = false,
  onLogout,
}: {
  showToast: (m: string) => void;
  onUpdated?: () => void;
  blockedMode?: boolean;
  onLogout?: () => void;
}) {
  const [sub, setSub] = useState<SubscriptionInfo | null>(null);
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [paymentInfo, setPaymentInfo] = useState<{ upiId: string; instructions: string }>({ upiId: "", instructions: "" });
  const [payments, setPayments] = useState<SubPaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);

  const [selectedPlan, setSelectedPlan] = useState<"MONTHLY" | "QUARTERLY_3M" | "YEARLY">("MONTHLY");
  const [method, setMethod] = useState<"UPI" | "BANK_TRANSFER" | "CASH" | "OTHER">("UPI");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const r = await api<{
        subscription: SubscriptionInfo;
        plans: PlanOption[];
        paymentInfo: { upiId: string; instructions: string };
        payments: SubPaymentRow[];
      }>("/api/subscription");
      if (cancelled) return;
      setLoading(false);
      if (!r.ok || !r.data) { showToast(errMsg(r, "Could not load subscription")); return; }
      setSub(r.data.subscription);
      setPlans(r.data.plans);
      setPaymentInfo(r.data.paymentInfo);
      setPayments(r.data.payments);
    })();
    return () => { cancelled = true; };
  }, [version, showToast]);

  const hasPending = payments.some((p) => p.status === "PENDING");
  const chosenPlan = plans.find((p) => p.key === selectedPlan);

  async function submitPayment(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    if (reference.trim().length < 3) { showToast("Enter your UPI / transaction reference ID"); return; }
    setSubmitting(true);
    const r = await api("/api/subscription", "POST", {
      plan: selectedPlan,
      method,
      reference: reference.trim(),
      notes: notes.trim() || null,
    });
    setSubmitting(false);
    if (!r.ok) { showToast(errMsg(r, "Could not submit payment")); return; }
    showToast("Payment submitted! Admin will approve it shortly.");
    setReference("");
    setNotes("");
    reload();
    onUpdated?.();
  }

  async function copyUpi() {
    if (!paymentInfo.upiId) return;
    try {
      await navigator.clipboard.writeText(paymentInfo.upiId);
      showToast("UPI ID copied");
    } catch {
      showToast(paymentInfo.upiId);
    }
  }

  if (loading && !sub) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-36 animate-pulse rounded-2xl bg-stone-200/70" />
        <div className="h-64 animate-pulse rounded-2xl bg-stone-200/70" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {blockedMode && (
        <div className="rounded-2xl border-2 border-red-200 bg-red-50 p-5 text-red-950">
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 h-6 w-6 shrink-0 text-red-600" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-base font-bold">
                {sub?.status === "CLOSED" ? "Your portal access is paused" : "Your plan has ended"}
              </p>
              <p className="text-sm text-red-900/85">
                {sub?.status === "CLOSED"
                  ? sub.closedReason || "Your access was closed by the administrator. Renew your plan below to restore full access."
                  : "Your 30-day free trial or subscription period has expired. All your bookings, clients, and bills are safely saved — choose a plan below and submit your payment to unlock your CRM."}
              </p>
            </div>
          </div>
          {onLogout && (
            <div className="mt-3 flex justify-end">
              <Btn size="sm" variant="ghost" onClick={onLogout}><LogOut className="h-3.5 w-3.5" />Log out</Btn>
            </div>
          )}
        </div>
      )}

      {/* Current Plan Status & Countdown */}
      {sub && (
        <Card className="overflow-hidden border-[#c8963e]/30">
          <div className="bg-gradient-to-br from-[#6b0f2b] to-[#4a081c] p-5 text-white">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-200">
                  <Sparkles className="h-3.5 w-3.5" />Single Plan · All Features Included
                </p>
                <h2 className="mt-1 text-xl font-bold">{sub.planLabel}</h2>
              </div>
              <Badge status={sub.status} />
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-white/10 p-3 text-center">
              <div>
                <p className="text-[11px] text-amber-100/75">Days Left</p>
                <p className={`mt-0.5 text-xl font-bold ${sub.daysLeft <= 5 ? "text-amber-300" : "text-white"}`}>
                  {sub.isBlocked ? 0 : sub.daysLeft}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-amber-100/75">Started</p>
                <p className="mt-0.5 text-xs font-semibold">{fmt(sub.startAt)}</p>
              </div>
              <div>
                <p className="text-[11px] text-amber-100/75">Expires</p>
                <p className="mt-0.5 text-xs font-semibold">{fmt(sub.endsAt)}</p>
              </div>
            </div>
          </div>

          {sub.isExpiringSoon && (
            <div className="flex items-start gap-2.5 bg-amber-50 px-4 py-3 text-xs text-amber-950 border-t border-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p>
                <strong>Renewal Reminder:</strong> Your plan is going to end in{" "}
                <strong>{sub.daysLeft} {sub.daysLeft === 1 ? "day" : "days"}</strong>. Submit your renewal below so your account does not pause.
              </p>
            </div>
          )}
        </Card>
      )}

      {/* Plan Selection & Payment Submission */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div>
          <h3 className="text-base font-bold text-stone-900">
            {sub?.isBlocked ? "Renew & Unlock Access" : "Choose a Renewal Plan"}
          </h3>
          <p className="mt-0.5 text-xs text-stone-500">
            One plan with all CRM, Billing, Reports, Expenses &amp; Helper tools included. Admin approval automatically adds the chosen days to your account.
          </p>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-3">
          {plans.map((p) => {
            const active = selectedPlan === p.key;
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => setSelectedPlan(p.key)}
                className={`rounded-2xl border p-3.5 text-left transition ${
                  active ? "border-[#6b0f2b] bg-[#6b0f2b]/5 ring-2 ring-[#6b0f2b]/20" : "border-stone-200 bg-white hover:border-stone-300"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#6b0f2b]">{p.shortLabel}</span>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">{p.badge}</span>
                </div>
                <p className="mt-2 text-2xl font-bold text-stone-900">{fmtMoney(p.amount)}</p>
                <p className="mt-1 text-[11px] leading-snug text-stone-500">{p.description}</p>
              </button>
            );
          })}
        </div>

        {/* Platform UPI Details */}
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5 space-y-2">
          <p className="text-xs font-bold text-stone-800">How to pay</p>
          <p className="text-xs text-stone-600">{paymentInfo.instructions}</p>
          {paymentInfo.upiId ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2">
              <span className="text-xs font-semibold text-stone-800">UPI ID: <span className="text-[#6b0f2b]">{paymentInfo.upiId}</span></span>
              <Btn size="sm" variant="ghost" onClick={copyUpi}><Copy className="h-3.5 w-3.5" />Copy UPI</Btn>
            </div>
          ) : (
            <p className="text-xs text-stone-500">Contact the ShringarBook admin on WhatsApp/phone for UPI/bank details, then enter your transaction ID below.</p>
          )}
        </div>

        {hasPending ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-950">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold">Payment submitted — waiting for admin approval</p>
              <p className="mt-0.5 text-xs text-amber-900/80">Once approved in the Admin Panel, your access days will start counting down automatically.</p>
            </div>
          </div>
        ) : (
          <form onSubmit={submitPayment} className="space-y-3 border-t border-stone-100 pt-3">
            <p className="text-sm font-bold text-stone-900">
              Submit Payment for {chosenPlan?.label ?? selectedPlan} ({fmtMoney(chosenPlan?.amount ?? 0)})
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Select label="Payment Method" value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
                <option value="UPI">UPI</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="CASH">Cash</option>
                <option value="OTHER">Other</option>
              </Select>
              <Input
                label="Transaction / UTR ID *"
                required
                maxLength={120}
                placeholder="e.g. 432198765432"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </div>
            <Textarea
              label="Notes (optional)"
              rows={2}
              maxLength={500}
              placeholder="Any message for admin (e.g. paid from GPay)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            <Btn type="submit" disabled={submitting} className="w-full">
              <CreditCard className="h-4 w-4" />
              {submitting ? "Submitting…" : "I Have Paid — Submit for Approval"}
            </Btn>
            <p className="text-center text-xs text-stone-500">
              No automatic charges. Read the{" "}
              <a href="/terms#subscription" target="_blank" rel="noopener" className="font-semibold text-[#6b0f2b] underline underline-offset-2">plan terms</a>
              {" "}and{" "}
              <a href="/terms#refunds" target="_blank" rel="noopener" className="font-semibold text-[#6b0f2b] underline underline-offset-2">refund policy</a>.
            </p>
          </form>
        )}
      </Card>

      {/* Subscription Payment History */}
      <Card className="divide-y divide-stone-100 overflow-hidden">
        <div className="bg-stone-50/70 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-stone-500">
          Subscription Payment History
        </div>
        {payments.length === 0 ? (
          <p className="p-6 text-center text-sm text-stone-500">No subscription payments yet.</p>
        ) : (
          payments.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-stone-900">{PLAN_LABELS[p.plan] ?? p.plan}</p>
                  <Badge status={p.status === "APPROVED" ? "APPROVED" : p.status === "REJECTED" ? "REJECTED" : "PENDING"} />
                </div>
                <p className="mt-0.5 text-xs text-stone-500">
                  {fmt(p.createdAt)} · {p.method}{p.reference ? ` · Ref: ${p.reference}` : ""}
                </p>
                {p.periodStart && p.periodEnd && (
                  <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-emerald-700">
                    <CheckCircle2 className="h-3 w-3" />Active {fmt(p.periodStart)} → {fmt(p.periodEnd)}
                  </p>
                )}
                {p.reviewNote && <p className="mt-0.5 text-xs text-stone-500">Admin note: {p.reviewNote}</p>}
              </div>
              <p className="shrink-0 text-base font-bold text-stone-900">{fmtMoney(p.amount)}</p>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}
