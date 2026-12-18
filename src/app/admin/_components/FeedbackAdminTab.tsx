"use client";

import { useCallback, useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { api, errMsg, fmt, Badge, Btn, Card, Input, Select } from "../../dashboard/_lib/ui";
import type { AdminCtx } from "../_lib/admin";

interface AdminFeedbackItem {
  id: string;
  kind: "BUG" | "FEATURE" | "UX";
  priority: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "WONT_FIX";
  module: string | null;
  title: string;
  description: string;
  deviceInfo: string | null;
  adminNote: string | null;
  createdAt: string;
  artist: { username: string; displayName: string; user: { email: string; phone: string } };
}

export default function FeedbackAdminTab({ ctx }: { ctx: AdminCtx }) {
  const { showToast, onDenied } = ctx;
  const [reports, setReports] = useState<AdminFeedbackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [priority, setPriority] = useState("");
  const [status, setStatus] = useState("");
  const [version, setVersion] = useState(0);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const p = new URLSearchParams();
      if (priority) p.set("priority", priority);
      if (status) p.set("status", status);
      const r = await api<{ reports: AdminFeedbackItem[] }>(`/api/admin/feedback?${p}`);
      if (cancelled) return;
      setLoading(false);
      if (r.status === 401 || r.status === 403) { onDenied(r.status); return; }
      if (!r.ok || !r.data) { showToast(errMsg(r, "Could not load feedback")); return; }
      setReports(r.data.reports);
    })();
    return () => { cancelled = true; };
  }, [priority, status, version, onDenied, showToast]);

  async function updateReport(id: string, patch: { status?: string; priority?: string; adminNote?: string | null }) {
    const r = await api("/api/admin/feedback", "PATCH", { reportId: id, ...patch });
    if (!r.ok) { showToast(errMsg(r, "Could not update")); return; }
    showToast("Updated");
    reload();
  }

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <Select aria-label="Priority" value={priority} onChange={(e) => setPriority(e.target.value)} className="w-36">
            <option value="">All priorities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </Select>
          <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="w-36">
            <option value="">All statuses</option>
            <option value="OPEN">Open</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
            <option value="WONT_FIX">Won&apos;t Fix</option>
          </Select>
        </div>
        <Btn size="sm" variant="ghost" onClick={reload}><RotateCcw className="h-3.5 w-3.5" />Refresh</Btn>
      </div>

      {loading && reports.length === 0 ? (
        <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-stone-200/70" />)}</div>
      ) : reports.length === 0 ? (
        <p className="py-8 text-center text-sm text-stone-400">No feedback reports match this filter.</p>
      ) : (
        <div className="space-y-3">
          {reports.map((rep) => (
            <div key={rep.id} className="rounded-2xl border border-stone-200 bg-white p-4 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-stone-900">{rep.title}</p>
                    <Badge status={rep.status} />
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      rep.priority === "CRITICAL" ? "bg-red-100 text-red-700"
                        : rep.priority === "HIGH" ? "bg-orange-100 text-orange-700"
                        : rep.priority === "MEDIUM" ? "bg-amber-100 text-amber-800"
                        : "bg-stone-100 text-stone-600"
                    }`}>{rep.priority}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-stone-500">
                    {rep.kind} · {rep.module ?? "General"} · by {rep.artist.displayName} (@{rep.artist.username}, {rep.artist.user.phone}) · {fmt(rep.createdAt)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Select aria-label="Priority" value={rep.priority} className="w-28" onChange={(e) => void updateReport(rep.id, { priority: e.target.value })}>
                    <option value="CRITICAL">Critical</option>
                    <option value="HIGH">High</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="LOW">Low</option>
                  </Select>
                  <Select aria-label="Status" value={rep.status} className="w-32" onChange={(e) => void updateReport(rep.id, { status: e.target.value })}>
                    <option value="OPEN">Open</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="RESOLVED">Resolved</option>
                    <option value="WONT_FIX">Won&apos;t Fix</option>
                  </Select>
                </div>
              </div>
              <p className="whitespace-pre-line text-sm text-stone-700">{rep.description}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                <Input
                  className="min-w-[14rem] flex-1"
                  placeholder="Reply / note visible to artist..."
                  value={notes[rep.id] ?? rep.adminNote ?? ""}
                  onChange={(e) => setNotes((n) => ({ ...n, [rep.id]: e.target.value }))}
                />
                <Btn size="sm" variant="ghost" onClick={() => void updateReport(rep.id, { adminNote: (notes[rep.id] ?? rep.adminNote ?? "").trim() || null })}>
                  Save note
                </Btn>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
