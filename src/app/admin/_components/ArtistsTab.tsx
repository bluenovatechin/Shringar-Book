"use client";

import { useEffect, useState } from "react";
import {
  Search, Edit3, CheckCircle2, Ban, Mail, Phone, KeyRound, Copy, Eye, MonitorSmartphone, History, Trash2, LogOut, SlidersHorizontal,
} from "lucide-react";
import ManageArtistSheet from "./ManageArtistSheet";
import { api, errMsg, fmt, Btn, Card, Input, Select, Modal, type SubscriptionInfo } from "../../dashboard/_lib/ui";
import { ago, deviceName, CsvButton, Pager, type AdminCtx, type Paging } from "../_lib/admin";
import { publicOrigin } from "@/lib/site";

interface AdminArtist {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  status: "ACTIVE" | "SUSPENDED";
  suspendedReason?: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  activeDevices: number;
  artistProfile: {
    username: string;
    city: string | null;
    isPublished: boolean;
    acceptingEnquiries: boolean;
    featured: boolean;
    approval: "APPROVED" | "PENDING" | "REJECTED";
    subscription?: SubscriptionInfo;
    _count: { bookings: number; clients: number };
  } | null;
}

interface SessionRow {
  id: string; userAgent: string | null; createdAt: string; expiresAt: string;
  revokedAt: string | null; active: boolean; supportView: boolean;
}

export interface ArtistStats { total: number; active: number; suspended: number; published: number; pending: number }

/** The list filter: account status, or one of the admin views. */
export type ArtistView = "" | "ACTIVE" | "SUSPENDED" | "PENDING" | "CLOSED" | "FEATURED";
const VIEWS: { key: ArtistView; label: string }[] = [
  { key: "", label: "All artists" },
  { key: "PENDING", label: "Waiting for approval" },
  { key: "ACTIVE", label: "Active only" },
  { key: "SUSPENDED", label: "Suspended only" },
  { key: "CLOSED", label: "Booking form off" },
  { key: "FEATURED", label: "Featured" },
];

/** Readable random password without look-alike characters (0/O, 1/l/I). */
function generatePassword(length = 10): string {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

function loginText(l: { email: string; phone: string; password: string }): string {
  return `Login: ${publicOrigin()}/login\nEmail: ${l.email}\nPhone: ${l.phone}\nPassword: ${l.password}`;
}

export default function ArtistsTab({
  ctx, initialQuery, initialView = "", onStats, onShowActivity,
}: {
  ctx: AdminCtx;
  initialQuery: string;
  initialView?: ArtistView;
  onStats: (s: ArtistStats) => void;
  onShowActivity: (targetId: string, label: string) => void;
}) {
  const { showToast, onDenied } = ctx;
  const [artists, setArtists] = useState<AdminArtist[] | null>(null);
  const [paging, setPaging] = useState<Paging | null>(null);
  const [query, setQuery] = useState(initialQuery);
  const [statusFilter, setStatusFilter] = useState<ArtistView>(initialView);
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const reload = () => setVersion((v) => v + 1);

  const [editing, setEditing] = useState<AdminArtist | null>(null);
  const [form, setForm] = useState({ fullName: "", email: "", phone: "", city: "", status: "ACTIVE" as "ACTIVE" | "SUSPENDED", suspendedReason: "", isPublished: true, newPassword: "" });
  const [managing, setManaging] = useState<AdminArtist | null>(null);
  const [saving, setSaving] = useState(false);
  const [issuedLogin, setIssuedLogin] = useState<{ name: string; email: string; phone: string; password: string } | null>(null);
  const [devicesOf, setDevicesOf] = useState<AdminArtist | null>(null);
  const [deleting, setDeleting] = useState<AdminArtist | null>(null);

  const params = new URLSearchParams();
  if (query.trim()) params.set("q", query.trim());
  if (statusFilter) params.set("status", statusFilter);
  const filterKey = params.toString();

  useEffect(() => {
    let cancelled = false;
    // Short debounce so typing in the search box doesn't fire a request per key.
    const id = window.setTimeout(async () => {
      const p = new URLSearchParams(filterKey);
      p.set("page", String(page));
      const r = await api<{ artists: AdminArtist[]; stats: ArtistStats; paging: Paging }>(`/api/admin/artists?${p}`);
      if (cancelled) return;
      if (r.status === 401 || r.status === 403) { onDenied(r.status); return; }
      if (!r.ok || !r.data) { showToast(errMsg(r, "Could not load artists")); setArtists((a) => a ?? []); return; }
      setArtists(r.data.artists);
      setPaging(r.data.paging);
      onStats(r.data.stats);
    }, 250);
    return () => { cancelled = true; window.clearTimeout(id); };
  }, [filterKey, page, version, onDenied, onStats, showToast]);

  function openEdit(a: AdminArtist) {
    setEditing(a);
    setForm({
      fullName: a.fullName, email: a.email, phone: a.phone, city: a.artistProfile?.city ?? "",
      status: a.status, suspendedReason: a.suspendedReason ?? "", isPublished: a.artistProfile?.isPublished ?? false, newPassword: "",
    });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing || saving) return;
    setSaving(true);
    const newPassword = form.newPassword.trim();
    const r = await api("/api/admin/artists", "PATCH", {
      userId: editing.id,
      fullName: form.fullName.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      status: form.status,
      ...(form.status === "SUSPENDED" ? { suspendedReason: form.suspendedReason.trim() || null } : {}),
      ...(editing.artistProfile ? { city: form.city.trim(), isPublished: form.isPublished } : {}),
      ...(newPassword ? { newPassword } : {}),
    });
    setSaving(false);
    if (!r.ok) { showToast(errMsg(r, "Could not update artist")); return; }
    showToast("Artist updated");
    if (newPassword) setIssuedLogin({ name: form.fullName.trim(), email: form.email.trim(), phone: form.phone.trim(), password: newPassword });
    setEditing(null);
    reload();
  }

  async function setApproval(a: AdminArtist, approval: "APPROVED" | "REJECTED") {
    if (approval === "REJECTED" && !confirm(`Reject ${a.fullName}? Clients won't be able to see or book them. You can approve them later.`)) return;
    const r = await api("/api/admin/artists", "PATCH", { userId: a.id, approval });
    if (!r.ok) { showToast(errMsg(r, "Could not update")); return; }
    showToast(approval === "APPROVED" ? `${a.fullName} approved` : `${a.fullName} not approved`);
    reload();
  }

  async function openSupportView(a: AdminArtist) {
    // Open the tab now, inside the click: popup blockers stop tabs opened after a network wait.
    const win = window.open("about:blank", "_blank");
    const r = await api<{ token: string }>("/api/admin/support-view", "POST", { userId: a.id });
    if (!r.ok || !r.data?.token) {
      win?.close();
      showToast(errMsg(r, "Could not open the support view"));
      return;
    }
    const url = `/admin/support#token=${encodeURIComponent(r.data.token)}`;
    if (win) {
      win.opener = null;
      win.location.href = url;
    } else {
      showToast("Your browser blocked the new tab. Allow pop-ups for this site and try again.");
    }
  }

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="grid gap-3 sm:grid-cols-[1fr_11rem_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <Input
            value={query}
            onChange={(e) => { setQuery(e.target.value); setPage(1); }}
            placeholder="Name, email, phone or @username"
            aria-label="Search artists"
            className="pl-9"
          />
        </div>
        <Select aria-label="Show" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value as ArtistView); setPage(1); }}>
          {VIEWS.map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}
        </Select>
        <CsvButton url={`/api/admin/artists?${filterKey}${filterKey ? "&" : ""}format=csv`} ctx={ctx} />
      </div>

      {artists === null ? (
        <div className="space-y-2" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-stone-200/70" />)}</div>
      ) : artists.length === 0 ? (
        <p className="py-8 text-center text-sm text-stone-400">{query || statusFilter ? "No artists match this search." : "No artists have signed up yet."}</p>
      ) : (
        <ul className="divide-y divide-stone-100">
          {artists.map((a) => (
            <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-stone-900">{a.fullName}</p>
                  {a.artistProfile && <span className="rounded-md bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-600">@{a.artistProfile.username}</span>}
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${a.status === "ACTIVE" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
                    {a.status === "ACTIVE" ? <CheckCircle2 className="h-3 w-3" /> : <Ban className="h-3 w-3" />}
                    {a.status === "ACTIVE" ? "Active" : "Suspended"}
                  </span>
                  {a.artistProfile?.isPublished && <span className="rounded-full bg-[#6b0f2b]/10 px-2 py-0.5 text-[11px] font-semibold text-[#6b0f2b]">Published</span>}
                  {a.artistProfile?.approval === "PENDING" && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">Waiting for approval</span>}
                  {a.artistProfile?.approval === "REJECTED" && <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">Not approved</span>}
                  {a.artistProfile && !a.artistProfile.acceptingEnquiries && <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-600">Booking form off</span>}
                  {a.artistProfile?.featured && <span className="rounded-full bg-[#c8963e]/15 px-2 py-0.5 text-[11px] font-semibold text-[#8a6420]">Featured</span>}
                  {a.artistProfile?.subscription && (
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      a.artistProfile.subscription.isBlocked ? "bg-red-100 text-red-700"
                        : a.artistProfile.subscription.isExpiringSoon ? "bg-amber-100 text-amber-800"
                        : "bg-sky-50 text-sky-700"
                    }`}>
                      {a.artistProfile.subscription.status === "CLOSED"
                        ? "Plan Closed"
                        : a.artistProfile.subscription.status === "EXPIRED"
                          ? "Plan Expired"
                          : `${a.artistProfile.subscription.planLabel} · ${a.artistProfile.subscription.daysLeft}d left`}
                    </span>
                  )}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
                  <span className="inline-flex items-center gap-1"><Mail className="h-3 w-3 text-stone-400" />{a.email}</span>
                  <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3 text-stone-400" />{a.phone}</span>
                  <span className="inline-flex items-center gap-1"><KeyRound className="h-3 w-3 text-stone-400" />Password hidden (reset to change)</span>
                </div>
                <p className="mt-0.5 text-xs text-stone-500">
                  Joined {fmt(a.createdAt)} · last login {ago(a.lastLoginAt)} ·{" "}
                  <button className="underline decoration-stone-300 underline-offset-2 hover:text-[#6b0f2b]" onClick={() => setDevicesOf(a)}>
                    {a.activeDevices} device{a.activeDevices === 1 ? "" : "s"} signed in
                  </button>
                  {a.artistProfile?.city ? ` · ${a.artistProfile.city}` : ""}
                  {a.artistProfile ? ` · ${a.artistProfile._count.clients} clients · ${a.artistProfile._count.bookings} bookings` : " · no artist profile yet"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {a.artistProfile?.approval === "PENDING" && (
                  <>
                    <Btn size="sm" onClick={() => setApproval(a, "APPROVED")}><CheckCircle2 className="h-3.5 w-3.5" /> Approve</Btn>
                    <Btn size="sm" variant="ghost" onClick={() => setApproval(a, "REJECTED")}>Reject</Btn>
                  </>
                )}
                {a.artistProfile && (
                  <Btn size="sm" variant="ghost" onClick={() => setManaging(a)} title="Switches, profile, services, photos and bookings">
                    <SlidersHorizontal className="h-3.5 w-3.5" /> Manage
                  </Btn>
                )}
                {a.artistProfile && a.status === "ACTIVE" && (
                  <Btn size="sm" variant="ghost" onClick={() => openSupportView(a)} title="Open their dashboard read-only in a new tab">
                    <Eye className="h-3.5 w-3.5" /> View as artist
                  </Btn>
                )}
                <Btn size="sm" variant="ghost" onClick={() => openEdit(a)}><Edit3 className="h-3.5 w-3.5" /> Edit</Btn>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pager paging={paging} onPage={setPage} />

      {managing && (
        <ManageArtistSheet
          userId={managing.id}
          ctx={ctx}
          onClose={() => setManaging(null)}
          onChanged={reload}
          onShowActivity={() => { const m = managing; setManaging(null); onShowActivity(m.id, m.fullName); }}
          onEditLogin={() => { const m = managing; setManaging(null); openEdit(m); }}
          onViewAsArtist={() => void openSupportView(managing)}
        />
      )}

      {editing && (
        <Modal onClose={() => setEditing(null)} label={`Edit ${editing.fullName}`}>
          <p className="pr-12 mb-4 text-base font-bold text-stone-900">Edit {editing.fullName}</p>
          <form onSubmit={save} className="space-y-3.5">
            <Input label="Full name *" required value={form.fullName} onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))} />
            <Input label="Email (used to log in) *" type="email" required value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} />
            <Input label="Phone (also works to log in) *" type="tel" required value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} />
            {editing.artistProfile && (
              <Input label="City" value={form.city} onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))} />
            )}
            <Select label="Account status" value={form.status} onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as "ACTIVE" | "SUSPENDED" }))}>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended (can&apos;t log in)</option>
            </Select>
            {form.status === "SUSPENDED" && (
              <Input label="Reason (the artist sees this when they try to log in)" maxLength={300} placeholder="e.g. Payment pending for this month" value={form.suspendedReason} onChange={(e) => setForm((p) => ({ ...p, suspendedReason: e.target.value }))} />
            )}
            {editing.artistProfile && (
              <label className="flex min-h-11 items-center gap-2 text-sm text-stone-700">
                <input type="checkbox" checked={form.isPublished} onChange={(e) => setForm((p) => ({ ...p, isPublished: e.target.checked }))} className="h-4 w-4 accent-[#6b0f2b]" />
                Published on marketplace
              </label>
            )}
            <div>
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <Input label="Set new password (optional)" type="text" autoComplete="off" placeholder="Leave blank to keep current" value={form.newPassword} onChange={(e) => setForm((p) => ({ ...p, newPassword: e.target.value }))} />
                </div>
                <Btn variant="ghost" onClick={() => setForm((p) => ({ ...p, newPassword: generatePassword() }))}>
                  <KeyRound className="h-3.5 w-3.5" /> Generate
                </Btn>
              </div>
              <p className="mt-1 text-[11px] text-stone-500">
                The current password can&apos;t be shown because it is stored encrypted. Setting a new one logs the artist out everywhere.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 border-t border-stone-100 pt-3">
              <Btn size="sm" variant="subtle" onClick={() => { const a = editing; setEditing(null); onShowActivity(a.id, a.fullName); }}>
                <History className="h-3.5 w-3.5" /> Change history
              </Btn>
              <Btn size="sm" variant="subtle" className="text-red-700 hover:bg-red-50" onClick={() => { const a = editing; setEditing(null); setDeleting(a); }}>
                <Trash2 className="h-3.5 w-3.5" /> Delete account
              </Btn>
            </div>

            <div className="flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setEditing(null)}>Cancel</Btn>
              <Btn type="submit" disabled={saving}>{saving ? "Saving…" : "Save changes"}</Btn>
            </div>
          </form>
        </Modal>
      )}

      {issuedLogin && (
        <Modal onClose={() => setIssuedLogin(null)} label="New login details">
          <p className="pr-12 text-base font-bold text-stone-900">New login for {issuedLogin.name}</p>
          <p className="mt-1 text-xs text-stone-500">Copy this now. It will not be shown again.</p>
          <pre className="mt-4 whitespace-pre-wrap rounded-xl bg-stone-50 p-3 text-sm text-stone-800">{loginText(issuedLogin)}</pre>
          <div className="mt-4 flex justify-end gap-2">
            <Btn
              variant="ghost"
              onClick={async () => {
                try { await navigator.clipboard.writeText(loginText(issuedLogin)); showToast("Copied"); }
                catch { showToast("Could not copy. Select the text instead."); }
              }}
            >
              <Copy className="h-3.5 w-3.5" /> Copy
            </Btn>
            <Btn onClick={() => setIssuedLogin(null)}>Done</Btn>
          </div>
        </Modal>
      )}

      {devicesOf && <DevicesModal artist={devicesOf} ctx={ctx} onClose={() => setDevicesOf(null)} onChanged={reload} />}
      {deleting && <DeleteModal artist={deleting} ctx={ctx} onClose={() => setDeleting(null)} onDeleted={() => { setDeleting(null); reload(); }} />}
    </Card>
  );
}

function DevicesModal({ artist, ctx, onClose, onChanged }: { artist: AdminArtist; ctx: AdminCtx; onClose: () => void; onChanged: () => void }) {
  const [sessions, setSessions] = useState<SessionRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await api<{ sessions: SessionRow[] }>(`/api/admin/sessions?userId=${encodeURIComponent(artist.id)}`);
      if (cancelled) return;
      if (r.ok && r.data) setSessions(r.data.sessions);
      else { ctx.showToast(errMsg(r, "Could not load devices")); setSessions([]); }
    })();
    return () => { cancelled = true; };
  }, [artist.id, version, ctx]);

  async function signOutAll() {
    if (!confirm(`Sign ${artist.fullName} out on every device? They will need to log in again.`)) return;
    setBusy(true);
    const r = await api("/api/admin/sessions", "POST", { userId: artist.id });
    setBusy(false);
    if (!r.ok) { ctx.showToast(errMsg(r, "Could not sign out")); return; }
    ctx.showToast("Signed out everywhere");
    setVersion((v) => v + 1);
    onChanged();
  }

  const active = sessions?.filter((s) => s.active) ?? [];
  return (
    <Modal onClose={onClose} label={`Devices of ${artist.fullName}`}>
      <p className="pr-12 text-base font-bold text-stone-900">Logins of {artist.fullName}</p>
      <p className="mt-1 text-xs text-stone-500">Last 30 logins, newest first. Each browser tab or installed app counts as one.</p>
      {sessions === null ? (
        <div className="mt-4 h-24 animate-pulse rounded-xl bg-stone-200/70" />
      ) : sessions.length === 0 ? (
        <p className="mt-6 text-center text-sm text-stone-400">They have never logged in.</p>
      ) : (
        <ul className="mt-3 divide-y divide-stone-100">
          {sessions.map((s) => (
            <li key={s.id} className="flex items-start gap-3 py-2.5 text-sm">
              <MonitorSmartphone className={`mt-0.5 h-4 w-4 shrink-0 ${s.active ? "text-emerald-600" : "text-stone-300"}`} />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-stone-800">{s.supportView ? "Admin support view" : deviceName(s.userAgent)}</p>
                <p className="text-xs text-stone-500">
                  Logged in {ago(s.createdAt)} · {s.active ? "signed in" : s.revokedAt ? `signed out ${ago(s.revokedAt)}` : "expired"}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex justify-end gap-2">
        {active.length > 0 && (
          <Btn variant="ghost" onClick={signOutAll} disabled={busy}><LogOut className="h-3.5 w-3.5" /> Sign out everywhere</Btn>
        )}
        <Btn onClick={onClose}>Close</Btn>
      </div>
    </Modal>
  );
}

function DeleteModal({ artist, ctx, onClose, onDeleted }: { artist: AdminArtist; ctx: AdminCtx; onClose: () => void; onDeleted: () => void }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const matches = typed.trim().toLowerCase() === artist.email.toLowerCase();
  const counts = artist.artistProfile?._count;

  async function remove(e: React.FormEvent) {
    e.preventDefault();
    if (!matches || busy) return;
    setBusy(true);
    const r = await api("/api/admin/artists", "DELETE", { userId: artist.id, confirmEmail: typed.trim() });
    setBusy(false);
    if (!r.ok) { ctx.showToast(errMsg(r, "Could not delete")); return; }
    ctx.showToast(`${artist.fullName} deleted`);
    onDeleted();
  }

  return (
    <Modal onClose={onClose} label={`Delete ${artist.fullName}`}>
      <p className="pr-12 text-base font-bold text-red-700">Delete {artist.fullName} permanently?</p>
      <p className="mt-2 text-sm text-stone-600">
        This removes their login, profile, photos, services,
        {counts ? ` ${counts.clients} clients and ${counts.bookings} bookings` : " clients and bookings"},
        with all quotes, invoices and payments. It can&apos;t be undone.
      </p>
      <p className="mt-2 text-sm text-stone-600">To stop them logging in but keep their data, set the account to Suspended instead.</p>
      <form onSubmit={remove} className="mt-4 space-y-3">
        <Input label={`Type ${artist.email} to confirm`} autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
        <div className="flex justify-end gap-2">
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
          <Btn type="submit" variant="danger" disabled={!matches || busy}>{busy ? "Deleting…" : "Delete forever"}</Btn>
        </div>
      </form>
    </Modal>
  );
}
