"use client";

import { useCallback, useEffect, useState } from "react";
import { Bug, Lightbulb, MessageSquarePlus, Sparkles } from "lucide-react";
import { api, errMsg, fmt, Badge, Btn, Card, Input, Select, Textarea } from "../_lib/ui";

interface FeedbackItem {
  id: string;
  kind: "BUG" | "FEATURE" | "UX";
  priority: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "WONT_FIX";
  module: string | null;
  title: string;
  description: string;
  adminNote: string | null;
  createdAt: string;
}

const MODULES = [
  "Dashboard / Home",
  "Bookings & Enquiries",
  "Clients",
  "Calendar",
  "Billing & Payments",
  "Reports & Profit/Loss",
  "Expenses",
  "Helpers",
  "Services & Prices",
  "Profile & Public Link",
  "Subscription",
  "Mobile Design / Speed",
];

export default function FeedbackTab({ showToast }: { showToast: (m: string) => void }) {
  const [reports, setReports] = useState<FeedbackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);

  const [kind, setKind] = useState<"BUG" | "FEATURE" | "UX">("BUG");
  const [priority, setPriority] = useState<"CRITICAL" | "HIGH" | "MEDIUM" | "LOW">("MEDIUM");
  const [moduleName, setModuleName] = useState(MODULES[0]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [sending, setSending] = useState(false);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const r = await api<{ reports: FeedbackItem[] }>("/api/feedback");
      if (cancelled) return;
      setLoading(false);
      if (r.ok && r.data) setReports(r.data.reports);
    })();
    return () => { cancelled = true; };
  }, [version]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (sending) return;
    if (title.trim().length < 3 || description.trim().length < 5) {
      showToast("Please add a short title and description");
      return;
    }
    setSending(true);
    const r = await api("/api/feedback", "POST", {
      kind,
      priority,
      module: moduleName,
      title: title.trim(),
      description: description.trim(),
    });
    setSending(false);
    if (!r.ok) { showToast(errMsg(r, "Could not send feedback")); return; }
    showToast("Thank you! Feedback submitted.");
    setTitle("");
    setDescription("");
    reload();
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h2 className="text-lg font-bold text-stone-900 md:hidden">Feedback &amp; Bug Report</h2>
        <p className="text-xs text-stone-500">Found a problem or have an idea? Tell us directly so we can improve ShringarBook for you.</p>
      </div>

      <Card className="p-4 sm:p-5">
        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {([
              { k: "BUG", label: "Report Bug", Icon: Bug },
              { k: "UX", label: "UX Feedback", Icon: Sparkles },
              { k: "FEATURE", label: "New Idea", Icon: Lightbulb },
            ] as const).map(({ k, label, Icon }) => (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                className={`flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-semibold transition ${
                  kind === k ? "border-[#6b0f2b] bg-[#6b0f2b]/10 text-[#6b0f2b]" : "border-stone-200 bg-white text-stone-600"
                }`}
              >
                <Icon className="h-4 w-4" />{label}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Select label="Screen / Module" value={moduleName} onChange={(e) => setModuleName(e.target.value)}>
              {MODULES.map((m) => <option key={m} value={m}>{m}</option>)}
            </Select>
            <Select label="Urgency / Priority" value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)}>
              <option value="CRITICAL">Critical (App stuck / data issue)</option>
              <option value="HIGH">High (Important workflow blocked)</option>
              <option value="MEDIUM">Medium (Annoying / can work around)</option>
              <option value="LOW">Low (Small suggestion)</option>
            </Select>
          </div>

          <Input label="Short summary *" required maxLength={150} placeholder="e.g. Bill total didn't update after editing service" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Textarea label="Details *" required rows={4} maxLength={3000} placeholder="What were you doing, and what happened or what would make it easier?" value={description} onChange={(e) => setDescription(e.target.value)} />

          <Btn type="submit" disabled={sending} className="w-full">
            <MessageSquarePlus className="h-4 w-4" />{sending ? "Sending…" : "Submit Feedback"}
          </Btn>
        </form>
      </Card>

      <Card className="divide-y divide-stone-100 overflow-hidden">
        <div className="bg-stone-50/70 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-stone-500">
          Your Submitted Reports ({reports.length})
        </div>
        {loading && reports.length === 0 ? (
          <div className="p-6 text-center text-sm text-stone-400">Loading…</div>
        ) : reports.length === 0 ? (
          <p className="p-6 text-center text-sm text-stone-500">You haven&apos;t sent any feedback yet.</p>
        ) : (
          reports.map((r) => (
            <div key={r.id} className="space-y-1 px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-stone-900">{r.title}</p>
                <Badge status={r.status} />
                <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-600">{r.priority}</span>
              </div>
              <p className="text-xs text-stone-500">{r.kind} · {r.module ?? "General"} · {fmt(r.createdAt)}</p>
              <p className="text-xs text-stone-700 whitespace-pre-line">{r.description}</p>
              {r.adminNote && <p className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-900">Team reply: {r.adminNote}</p>}
            </div>
          ))
        )}
      </Card>
    </div>
  );
}
