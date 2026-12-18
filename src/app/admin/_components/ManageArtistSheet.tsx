"use client";

import { useCallback, useEffect, useState } from "react";
import { Eye, History, KeyRound, RotateCcw, Trash2, ExternalLink } from "lucide-react";
import {
  api, errMsg, fmt, fmtDay, fmtMoney, Badge, Btn, Input, Modal, Segmented, Select, Switch, Textarea, type SubscriptionInfo,
} from "../../dashboard/_lib/ui";
import type { AdminCtx } from "../_lib/admin";

type Approval = "APPROVED" | "PENDING" | "REJECTED";

interface Detail {
  user: { id: string; fullName: string; email: string; phone: string; status: "ACTIVE" | "SUSPENDED"; suspendedReason: string | null; createdAt: string };
  profile: {
    id: string; username: string; displayName: string; bio: string | null; city: string | null;
    isPublished: boolean; showPhonePublic: boolean; acceptingEnquiries: boolean; canInviteHelpers: boolean; canBeHelper: boolean;
    featured: boolean; approval: Approval; adminNote: string | null; onboardedAt: string | null; tourDoneAt: string | null;
    subscription?: SubscriptionInfo;
    usernameAliases: { username: string }[];
    services: { id: string; name: string; category: string | null; price: number; pricingUnit: string; isActive: boolean }[];
    photos: { id: string; url: string; caption: string | null; isMain: boolean }[];
    bookings: {
      id: string; clientName: string; clientPhone: string; occasion: string; status: string; createdAt: string;
      events: { eventDate: string }[]; _count: { invoices: number };
    }[];
    _count: { bookings: number; clients: number };
  } | null;
}

type Section = "controls" | "profile" | "services" | "photos" | "bookings";
type Switches = Pick<NonNullable<Detail["profile"]>, "isPublished" | "showPhonePublic" | "acceptingEnquiries" | "canInviteHelpers" | "canBeHelper" | "featured">;

/** Booking statuses collapse to the three an admin can set. */
const simpleStatus = (s: string) =>
  s === "CONFIRMED" || s === "COMPLETED" ? "CONFIRMED" : s === "CANCELLED" || s === "REJECTED" ? "CANCELLED" : "NEW_ENQUIRY";

/**
 * Everything an admin can switch on/off or fix for one artist, in one place.
 * Each switch saves at once and is written to the activity log.
 */
export default function ManageArtistSheet({
  userId, ctx, onClose, onChanged, onShowActivity, onEditLogin, onViewAsArtist,
}: {
  userId: string;
  ctx: AdminCtx;
  onClose: () => void;
  onChanged: () => void;
  onShowActivity: () => void;
  onEditLogin: () => void;
  onViewAsArtist: () => void;
}) {
  const { showToast, onDenied } = ctx;
  const [data, setData] = useState<Detail | null>(null);
  const [failed, setFailed] = useState("");
  const [section, setSection] = useState<Section>("controls");
  const [busy, setBusy] = useState("");
  const [profileForm, setProfileForm] = useState({ displayName: "", username: "", city: "", bio: "" });
  const [note, setNote] = useState("");
  const [priceEdit, setPriceEdit] = useState<{ id: string; name: string; price: string } | null>(null);

  const load = useCallback(async () => {
    const r = await api<Detail>(`/api/admin/artists/detail?userId=${encodeURIComponent(userId)}`);
    if (r.status === 401 || r.status === 403) { onDenied(r.status); return; }
    if (!r.ok || !r.data) { setFailed(errMsg(r, "Could not load this artist")); return; }
    setFailed("");
    setData(r.data);
    const p = r.data.profile;
    if (p) {
      setProfileForm({ displayName: p.displayName, username: p.username, city: p.city ?? "", bio: p.bio ?? "" });
      setNote(p.adminNote ?? "");
    }
  }, [userId, onDenied]);

  useEffect(() => {
    // Loaded from a timer so the effect body itself sets no state.
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  /** Save artist fields through the admin PATCH; returns true when it worked. */
  async function patch(fields: Record<string, unknown>, done: string, key = "patch"): Promise<boolean> {
    setBusy(key);
    const r = await api("/api/admin/artists", "PATCH", { userId, ...fields });
    setBusy("");
    if (!r.ok) { showToast(errMsg(r, "Could not save")); return false; }
    showToast(done);
    onChanged();
    return true;
  }

  async function toggle(field: keyof Switches, next: boolean, label: string) {
    if (!data?.profile) return;
    const prev = data.profile[field];
    setData({ ...data, profile: { ...data.profile, [field]: next } }); // show it at once
    const ok = await patch({ [field]: next }, `${label}: ${next ? "on" : "off"}`, field);
    if (!ok) setData((d) => (d?.profile ? { ...d, profile: { ...d.profile, [field]: prev } } : d));
  }

  async function setApproval(approval: Approval) {
    if (await patch({ approval }, approval === "APPROVED" ? "Approved" : approval === "REJECTED" ? "Marked as not approved" : "Set to waiting"), "approval") void load();
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!data?.profile) return;
    const p = data.profile;
    const fields: Record<string, unknown> = {};
    if (profileForm.displayName.trim() !== p.displayName) fields.displayName = profileForm.displayName.trim();
    if (profileForm.username.trim().toLowerCase() !== p.username) fields.username = profileForm.username.trim();
    if (profileForm.city.trim() !== (p.city ?? "")) fields.city = profileForm.city.trim();
    if (profileForm.bio.trim() !== (p.bio ?? "")) fields.bio = profileForm.bio.trim() || null;
    if (!Object.keys(fields).length) { showToast("Nothing changed"); return; }
    if (await patch(fields, "Profile saved", "profile")) void load();
  }

  async function saveNote() {
    if (await patch({ adminNote: note.trim() || null }, "Note saved", "note")) void load();
  }

  async function service(id: string, fields: { isActive?: boolean; price?: number }, done: string) {
    setBusy(`svc:${id}`);
    const r = await api("/api/admin/services", "PATCH", { serviceId: id, ...fields });
    setBusy("");
    if (!r.ok) { showToast(errMsg(r, "Could not update the service")); return; }
    showToast(done);
    void load();
  }

  async function deleteService(id: string, name: string) {
    if (!confirm(`Delete "${name}" for this artist? It disappears from their price list. Turning it off is usually better.`)) return;
    const r = await api("/api/admin/services", "DELETE", { serviceId: id });
    if (!r.ok) { showToast(errMsg(r, "Could not delete")); return; }
    showToast("Service deleted");
    void load();
  }

  async function removePhoto(id: string) {
    if (!confirm("Remove this photo from the artist's profile? This can't be undone.")) return;
    const r = await api("/api/admin/photos", "DELETE", { photoId: id });
    if (!r.ok) { showToast(errMsg(r, "Could not remove the photo")); return; }
    showToast("Photo removed");
    void load();
  }

  async function bookingStatus(id: string, status: string) {
    const label = status === "CONFIRMED" ? "confirm" : status === "CANCELLED" ? "cancel" : "move back to enquiry";
    if (!confirm(`Do you want to ${label} this booking for the artist? They get a notification.`)) return;
    const r = await api("/api/admin/bookings", "PATCH", { bookingId: id, status });
    if (!r.ok) { showToast(errMsg(r, "Could not change the booking")); return; }
    showToast("Booking updated");
    void load();
  }

  async function deleteBooking(id: string, name: string) {
    if (!confirm(`Delete the enquiry from ${name}? Use this only for spam or test enquiries. This can't be undone.`)) return;
    const r = await api("/api/admin/bookings", "DELETE", { bookingId: id });
    if (!r.ok) { showToast(errMsg(r, "Could not delete")); return; }
    showToast("Enquiry deleted");
    void load();
  }

  const p = data?.profile;
  const label = data ? `Manage ${data.user.fullName}` : "Manage artist";

  return (
    <Modal onClose={onClose} wide label={label}>
      {failed ? (
        <div className="py-6 text-center text-sm text-red-600">
          {failed}
          <div className="mt-3"><Btn size="sm" variant="ghost" onClick={() => void load()}><RotateCcw className="h-3.5 w-3.5" /> Try again</Btn></div>
        </div>
      ) : !data || !p ? (
        <div className="space-y-3 py-2" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-stone-200/70" />)}</div>
      ) : (
        <div className="space-y-4">
          <div>
            <p className="text-lg font-bold text-stone-900">{data.user.fullName}</p>
            <p className="text-xs text-stone-500">
              @{p.username} · {data.user.phone} · joined {fmt(data.user.createdAt)} · {p._count.clients} clients · {p._count.bookings} bookings
            </p>
            {data.user.status === "SUSPENDED" && (
              <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-800">
                <strong>Suspended:</strong> they can&apos;t log in{data.user.suspendedReason ? ` (${data.user.suspendedReason})` : ""}. Clients can&apos;t see or book them. Reactivate from &ldquo;Login &amp; password&rdquo;.
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {data.user.status === "ACTIVE" && <Btn size="sm" variant="ghost" onClick={onViewAsArtist}><Eye className="h-3.5 w-3.5" /> View as artist</Btn>}
              <Btn size="sm" variant="ghost" onClick={onEditLogin}><KeyRound className="h-3.5 w-3.5" /> Login &amp; password</Btn>
              <Btn size="sm" variant="ghost" onClick={onShowActivity}><History className="h-3.5 w-3.5" /> Change history</Btn>
              {p.isPublished && p.approval === "APPROVED" && data.user.status === "ACTIVE" && (
                <a href={`/artist/${p.username}`} target="_blank" rel="noopener noreferrer"
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-stone-700 hover:bg-stone-100">
                  <ExternalLink className="h-3.5 w-3.5" /> Public page
                </a>
              )}
            </div>
          </div>

          <Segmented<Section>
            value={section}
            onChange={setSection}
            options={[
              { key: "controls", label: "Switches" },
              { key: "profile", label: "Profile" },
              { key: "services", label: "Services", count: p.services.length },
              { key: "photos", label: "Photos", count: p.photos.length },
              { key: "bookings", label: "Bookings", count: p._count.bookings },
            ]}
          />

          {section === "controls" && (
            <div className="space-y-5">
              {p.subscription && (
                <section className="rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">Subscription &amp; Countdown</h3>
                      <p className="mt-0.5 text-sm font-bold text-stone-900">
                        {p.subscription.planLabel} ·{" "}
                        <span className={p.subscription.isBlocked ? "text-red-600" : p.subscription.isExpiringSoon ? "text-amber-700" : "text-emerald-700"}>
                          {p.subscription.isBlocked ? "0 days left" : `${p.subscription.daysLeft} days left`}
                        </span>
                      </p>
                      <p className="text-xs text-stone-500">Expires {fmt(p.subscription.endsAt)}</p>
                    </div>
                    <Badge status={p.subscription.status} />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Btn size="sm" variant="ghost" disabled={busy === "sub"} onClick={async () => {
                      setBusy("sub");
                      const r = await api("/api/admin/subscriptions", "POST", { action: "GRANT_PLAN", artistId: p.id, plan: "MONTHLY" });
                      setBusy("");
                      if (!r.ok) showToast(errMsg(r, "Failed")); else { showToast("Activated Monthly (+30 days)"); onChanged(); void load(); }
                    }}>+30 Days (Monthly)</Btn>
                    <Btn size="sm" variant="ghost" disabled={busy === "sub"} onClick={async () => {
                      setBusy("sub");
                      const r = await api("/api/admin/subscriptions", "POST", { action: "GRANT_PLAN", artistId: p.id, plan: "QUARTERLY_3M" });
                      setBusy("");
                      if (!r.ok) showToast(errMsg(r, "Failed")); else { showToast("Activated 3 Months (+90 days)"); onChanged(); void load(); }
                    }}>+90 Days (3 Months)</Btn>
                    {p.subscription.status === "CLOSED" ? (
                      <Btn size="sm" variant="ghost" disabled={busy === "sub"} onClick={async () => {
                        setBusy("sub");
                        const r = await api("/api/admin/subscriptions", "POST", { action: "REOPEN_ACCESS", artistId: p.id });
                        setBusy("");
                        if (!r.ok) showToast(errMsg(r, "Failed")); else { showToast("Access reopened"); onChanged(); void load(); }
                      }}>Reopen Access</Btn>
                    ) : (
                      <Btn size="sm" variant="danger" disabled={busy === "sub"} onClick={async () => {
                        const reason = window.prompt("Optional reason shown to artist:", "Subscription due — please renew");
                        if (reason === null) return;
                        setBusy("sub");
                        const r = await api("/api/admin/subscriptions", "POST", { action: "CLOSE_ACCESS", artistId: p.id, reason: reason.trim() || null });
                        setBusy("");
                        if (!r.ok) showToast(errMsg(r, "Failed")); else { showToast("Access closed"); onChanged(); void load(); }
                      }}>Close Access</Btn>
                    )}
                  </div>
                </section>
              )}

              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">Approval</h3>
                <Select aria-label="Approval" value={p.approval} disabled={busy === "approval"} onChange={(e) => void setApproval(e.target.value as Approval)}>
                  <option value="APPROVED">Approved: can be seen and booked</option>
                  <option value="PENDING">Waiting for approval: hidden from clients</option>
                  <option value="REJECTED">Not approved: hidden from clients</option>
                </Select>
              </section>

              <section className="divide-y divide-stone-100">
                <h3 className="pb-2 text-xs font-semibold uppercase tracking-wider text-stone-500">Who can see and book</h3>
                <Switch label="Show on marketplace" description="Listed in search and has a public profile page. The artist can also change this."
                  checked={p.isPublished} disabled={busy === "isPublished"} onChange={(v) => void toggle("isPublished", v, "Marketplace")} />
                <Switch label="Booking form" description="Off: clients see “not taking new bookings” and can't send enquiries. Existing bookings stay."
                  checked={p.acceptingEnquiries} disabled={busy === "acceptingEnquiries"} onChange={(v) => void toggle("acceptingEnquiries", v, "Booking form")} />
                <Switch label="Show phone number on profile" description="Clients can call or WhatsApp them from the public page."
                  checked={p.showPhonePublic} disabled={busy === "showPhonePublic"} onChange={(v) => void toggle("showPhonePublic", v, "Phone on profile")} />
                <Switch label="Featured" description="Shown first on the marketplace."
                  checked={p.featured} disabled={busy === "featured"} onChange={(v) => void toggle("featured", v, "Featured")} />
              </section>

              <section className="divide-y divide-stone-100">
                <h3 className="pb-2 text-xs font-semibold uppercase tracking-wider text-stone-500">Helpers</h3>
                <Switch label="Can invite helpers" description="Off: they can't send new helper invitations."
                  checked={p.canInviteHelpers} disabled={busy === "canInviteHelpers"} onChange={(v) => void toggle("canInviteHelpers", v, "Invite helpers")} />
                <Switch label="Can work as a helper" description="Off: other artists can't find or invite them, and they can't accept invitations."
                  checked={p.canBeHelper} disabled={busy === "canBeHelper"} onChange={(v) => void toggle("canBeHelper", v, "Work as helper")} />
              </section>

              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">Setup and tour</h3>
                <p className="text-sm text-stone-700">
                  {p.onboardedAt ? `Setup finished on ${fmt(p.onboardedAt)}.` : "Setup not finished yet."}{" "}
                  {p.tourDoneAt ? "Tour seen." : "Tour not seen yet."}
                </p>
                <div className="flex flex-wrap gap-2">
                  {p.onboardedAt
                    ? <Btn size="sm" variant="ghost" onClick={() => void patch({ setup: "restart" }, "They'll see the setup steps on next login", "setup").then((ok) => { if (ok) void load(); })}>Send through setup again</Btn>
                    : <Btn size="sm" variant="ghost" onClick={() => void patch({ setup: "finish" }, "Setup marked as finished", "setup").then((ok) => { if (ok) void load(); })}>Mark setup as finished</Btn>}
                  {p.tourDoneAt && <Btn size="sm" variant="ghost" onClick={() => void patch({ replayTour: true }, "Tour will show on their next visit", "tour").then((ok) => { if (ok) void load(); })}>Show the tour again</Btn>}
                </div>
              </section>

              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">Admin note (only admins see this)</h3>
                <Textarea aria-label="Admin note" rows={3} maxLength={2000} placeholder="e.g. Called on 12 Dec, will add photos this week" value={note} onChange={(e) => setNote(e.target.value)} />
                <Btn size="sm" disabled={busy === "note" || note.trim() === (p.adminNote ?? "")} onClick={() => void saveNote()}>Save note</Btn>
              </section>
            </div>
          )}

          {section === "profile" && (
            <form onSubmit={saveProfile} className="space-y-3.5">
              <p className="text-xs text-stone-500">Fix details the artist got wrong. Changes show on their profile at once and are logged.</p>
              <Input label="Studio / display name" required minLength={2} maxLength={120} value={profileForm.displayName} onChange={(e) => setProfileForm((f) => ({ ...f, displayName: e.target.value }))} />
              <Input label="Username" required value={profileForm.username} onChange={(e) => setProfileForm((f) => ({ ...f, username: e.target.value }))}
                hint={`Their links become /book/${profileForm.username.trim().toLowerCase() || "…"}. Old links keep working. The 2-changes limit doesn't apply here.${p.usernameAliases.length ? ` Old names: ${p.usernameAliases.map((a) => "@" + a.username).join(", ")}` : ""}`} />
              <Input label="City" maxLength={100} value={profileForm.city} onChange={(e) => setProfileForm((f) => ({ ...f, city: e.target.value }))} />
              <Textarea label="About" rows={4} maxLength={2000} value={profileForm.bio} onChange={(e) => setProfileForm((f) => ({ ...f, bio: e.target.value }))} />
              <div className="flex justify-end"><Btn type="submit" disabled={busy === "profile"}>{busy === "profile" ? "Saving…" : "Save profile"}</Btn></div>
            </form>
          )}

          {section === "services" && (
            p.services.length === 0 ? <p className="py-6 text-center text-sm text-stone-400">This artist hasn&apos;t added any services yet.</p> : (
              <ul className="divide-y divide-stone-100">
                {p.services.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-semibold ${s.isActive ? "text-stone-900" : "text-stone-400 line-through"}`}>{s.name}</p>
                      <p className="text-xs text-stone-500">{s.category ? `${s.category} · ` : ""}{fmtMoney(s.price)} {s.pricingUnit.toLowerCase().replace(/_/g, " ")}{s.isActive ? "" : " · hidden from clients"}</p>
                    </div>
                    <Btn size="sm" variant="ghost" onClick={() => setPriceEdit({ id: s.id, name: s.name, price: String(s.price) })}>Price</Btn>
                    <Btn size="sm" variant="ghost" disabled={busy === `svc:${s.id}`} onClick={() => void service(s.id, { isActive: !s.isActive }, s.isActive ? "Service turned off" : "Service turned on")}>
                      {s.isActive ? "Turn off" : "Turn on"}
                    </Btn>
                    <button type="button" aria-label={`Delete ${s.name}`} onClick={() => void deleteService(s.id, s.name)} className="flex h-9 w-9 items-center justify-center rounded-full text-red-500 hover:bg-red-50">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )
          )}

          {section === "photos" && (
            p.photos.length === 0 ? <p className="py-6 text-center text-sm text-stone-400">No photos uploaded.</p> : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {p.photos.map((ph) => (
                  <li key={ph.id} className="overflow-hidden rounded-xl border border-stone-200">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={ph.url} alt={ph.caption ?? "Artist photo"} className="aspect-square w-full object-cover" loading="lazy" />
                    <div className="flex items-center justify-between gap-2 px-2 py-1.5">
                      <span className="text-[11px] font-semibold text-stone-500">{ph.isMain ? "Main photo" : ""}</span>
                      <button type="button" onClick={() => void removePhoto(ph.id)} className="min-h-9 rounded-lg px-2 text-xs font-semibold text-red-600 hover:bg-red-50">Remove</button>
                    </div>
                  </li>
                ))}
              </ul>
            )
          )}

          {section === "bookings" && (
            p.bookings.length === 0 ? <p className="py-6 text-center text-sm text-stone-400">No bookings yet.</p> : (
              <div className="space-y-2">
                <p className="text-xs text-stone-500">Latest 30. Changing a status here works like the artist doing it: confirming makes the bill, cancelling releases helpers.</p>
                <ul className="divide-y divide-stone-100">
                  {p.bookings.map((b) => {
                    const st = simpleStatus(b.status);
                    const canDelete = b._count.invoices === 0 && st !== "CONFIRMED";
                    return (
                      <li key={b.id} className="flex flex-wrap items-center gap-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-stone-900">{b.clientName} · <span className="text-[#6b0f2b]">{b.occasion}</span></p>
                          <p className="text-xs text-stone-500">{b.clientPhone}{b.events[0] ? ` · ${fmtDay(b.events[0].eventDate)}` : ""} · received {fmt(b.createdAt)}</p>
                        </div>
                        <Select aria-label={`Status of ${b.clientName}`} value={st} className="w-36" onChange={(e) => void bookingStatus(b.id, e.target.value)}>
                          <option value="NEW_ENQUIRY">Enquiry</option>
                          <option value="CONFIRMED">Confirmed</option>
                          <option value="CANCELLED">Cancelled</option>
                        </Select>
                        {canDelete && (
                          <button type="button" aria-label={`Delete enquiry from ${b.clientName}`} onClick={() => void deleteBooking(b.id, b.clientName)} className="flex h-9 w-9 items-center justify-center rounded-full text-red-500 hover:bg-red-50">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )
          )}

          <div className="flex justify-end border-t border-stone-100 pt-3">
            <Btn variant="ghost" onClick={onClose}>Close</Btn>
          </div>
        </div>
      )}

      {priceEdit && (
        <Modal onClose={() => setPriceEdit(null)} label={`Price of ${priceEdit.name}`}>
          <form
            className="space-y-3.5"
            onSubmit={(e) => {
              e.preventDefault();
              const price = Math.round(Number(priceEdit.price));
              if (!Number.isFinite(price) || price < 0) { showToast("Enter a price in rupees"); return; }
              const id = priceEdit.id;
              setPriceEdit(null);
              void service(id, { price }, "Price saved");
            }}
          >
            <p className="text-base font-bold text-stone-900">Price of {priceEdit.name}</p>
            <Input label="Price (₹)" type="number" inputMode="numeric" min={0} required value={priceEdit.price} onChange={(e) => setPriceEdit((p) => (p ? { ...p, price: e.target.value } : p))} />
            <div className="flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setPriceEdit(null)}>Cancel</Btn>
              <Btn type="submit">Save price</Btn>
            </div>
          </form>
        </Modal>
      )}
    </Modal>
  );
}
