"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, Calendar, Edit3, ExternalLink, HandHelping, MapPin, Phone, Plus, Search, Trash2, Users, UsersRound, Wallet } from "lucide-react";
import PeopleServices from "./PeopleServices";
import NewBookingForm from "./NewBookingForm";
import {
  api, errMsg, fmtDay, fmtMoney, Badge, Btn, Card, Input, Modal, SectionTitle, Textarea,
  type ClientBooking, type ClientItem, type CollabItem, type ServiceItem,
} from "../_lib/ui";

function clientStats(c: ClientItem) {
  const events = c.bookings.reduce((s, b) => s + b.events.length, 0);
  const people = c.bookings.reduce((s, b) => s + b.events.reduce((x, e) => x + (e._count?.serviceRecords ?? 0), 0), 0);
  const budget = c.bookings.reduce((s, b) => s + (b.budget ?? 0), 0);
  const live = c.bookings.flatMap((b) => b.invoices.filter((i) => i.status !== "CANCELLED"));
  return {
    events,
    people,
    budget,
    invoiced: live.reduce((s, i) => s + i.grandTotal, 0),
    paid: live.reduce((s, i) => s + i.amountPaid, 0),
  };
}

// ─── Client detail ───────────────────────────────────────────────────────────
function BudgetEditor({ booking, showToast, reload }: { booking: ClientBooking; showToast: (m: string) => void; reload: () => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(booking.budget != null ? String(booking.budget) : "");
  async function save() {
    const r = await api("/api/bookings", "PATCH", { bookingId: booking.id, budget: value === "" ? null : Math.max(0, Math.round(Number(value))) });
    if (!r.ok) { showToast(errMsg(r, "Could not save budget")); return; }
    setEditing(false);
    reload();
  }
  if (!editing) {
    return (
      <button onClick={() => setEditing(true)} className="inline-flex min-h-9 items-center gap-1 text-xs text-stone-600 hover:text-[#6b0f2b]">
        <Wallet className="h-3.5 w-3.5" />Budget {booking.budget != null ? <strong>{fmtMoney(booking.budget)}</strong> : <em>add</em>}<Edit3 className="h-3 w-3" />
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-1">
      <input type="number" min={0} autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder="₹"
        className="w-28 rounded-lg border border-stone-200 px-2 py-1.5 text-base sm:text-xs" onKeyDown={(e) => { if (e.key === "Enter") void save(); }} />
      <Btn size="sm" onClick={save}>Save</Btn>
      <Btn size="sm" variant="ghost" onClick={() => setEditing(false)}>×</Btn>
    </span>
  );
}

function ClientDetail({
  client, services, myArtistId, showToast, reload, onBack, openBooking,
}: {
  client: ClientItem; services: ServiceItem[]; myArtistId: string;
  showToast: (m: string) => void; reload: () => void; onBack: () => void; openBooking: (id: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: client.name, phone: client.phone, email: client.email ?? "", city: client.city ?? "", address: client.address ?? "", notes: client.notes ?? "" });
  const [addingEvent, setAddingEvent] = useState(client.bookings.length === 0);
  const [openIds, setOpenIds] = useState<string[]>(client.bookings[0] ? [client.bookings[0].id] : []);
  const stats = clientStats(client);

  async function save() {
    const r = await api("/api/clients", "PATCH", { clientId: client.id, ...form });
    if (!r.ok) { showToast(errMsg(r, "Could not save client")); return; }
    setEditing(false);
    showToast("Client saved");
    reload();
  }

  async function remove() {
    if (!confirm(`Delete ${client.name}? Their bookings are kept, but unlinked from this client.`)) return;
    const r = await api("/api/clients", "DELETE", { clientId: client.id });
    if (!r.ok) { showToast(errMsg(r, "Could not delete")); return; }
    showToast("Client deleted");
    onBack();
    reload();
  }

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="inline-flex items-center gap-1 text-sm font-semibold text-[#6b0f2b] hover:underline"><ArrowLeft className="h-4 w-4" />All clients</button>

      {editing && (
        <Modal onClose={() => setEditing(false)}>
          <p className="font-bold text-stone-900 mb-4">Edit client</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Name" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
            <Input label="Phone" type="tel" value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} />
            <Input label="Email" type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} />
            <Input label="City" value={form.city} onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))} />
            <Input label="Address" className="sm:col-span-2" value={form.address} onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))} />
            <Textarea label="Notes" className="sm:col-span-2" rows={2} value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} />
          </div>
          <div className="mt-4 flex gap-2">
            <Btn onClick={save}>Save</Btn>
            <Btn variant="ghost" onClick={() => setEditing(false)}>Cancel</Btn>
          </div>
        </Modal>
      )}

      <Card className="p-5">
        <div className="flex flex-wrap items-start gap-3">
          <div className="h-12 w-12 rounded-full bg-[#6b0f2b]/10 flex items-center justify-center flex-shrink-0">
            <span className="text-lg font-bold text-[#6b0f2b]">{client.name[0]?.toUpperCase()}</span>
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-bold text-stone-900">{client.name}</h2>
            <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-stone-500">
              <a href={`tel:${client.phone}`} className="flex items-center gap-1 hover:text-[#6b0f2b]"><Phone className="h-3 w-3" />{client.phone}</a>
              {client.email && <span>{client.email}</span>}
              {client.city && <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{client.city}</span>}
            </div>
            {client.notes && <p className="mt-2 text-xs text-stone-500 whitespace-pre-line">{client.notes}</p>}
          </div>
          <div className="flex gap-2">
            <Btn size="sm" variant="ghost" onClick={() => setEditing(true)}><Edit3 className="h-3.5 w-3.5" />Edit</Btn>
            <Btn size="sm" variant="ghost" className="text-red-500" aria-label="Delete client" onClick={remove}><Trash2 className="h-3.5 w-3.5" /></Btn>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 sm:grid-cols-5 gap-2">
          {[
            ["Events", String(stats.events)],
            ["People / services", String(stats.people)],
            ["Total budget", stats.budget ? fmtMoney(stats.budget) : "—"],
            ["Invoiced", fmtMoney(stats.invoiced)],
            ["Paid", fmtMoney(stats.paid)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-stone-50 border border-stone-100 px-3 py-2">
              <p className="text-[11px] text-stone-500">{label}</p>
              <p className="text-sm font-bold text-stone-900">{value}</p>
            </div>
          ))}
        </div>
      </Card>

      <div className="flex items-center justify-between">
        <p className="text-sm font-bold text-stone-900">Events & people made ready</p>
        <Btn onClick={() => setAddingEvent((v) => !v)}><Plus className="h-4 w-4" />Add event</Btn>
      </div>
      {addingEvent && (
        <NewBookingForm client={{ id: client.id, name: client.name, phone: client.phone }} showToast={showToast}
          onCancel={() => setAddingEvent(false)} onDone={() => { setAddingEvent(false); reload(); }} />
      )}

      {client.bookings.length === 0 && !addingEvent && (
        <Card className="p-6 text-center text-sm text-stone-500">No events for this client yet.</Card>
      )}

      {client.bookings.map((b) => {
        const isOpen = openIds.includes(b.id);
        const people = b.events.reduce((s, e) => s + (e._count?.serviceRecords ?? 0), 0);
        return (
          <Card key={b.id} className="overflow-hidden">
            <div className="p-4 flex flex-wrap items-center gap-x-3 gap-y-2">
              <button onClick={() => setOpenIds((p) => (isOpen ? p.filter((x) => x !== b.id) : [...p, b.id]))} className="flex-1 min-w-0 text-left">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-stone-900">{b.occasion ?? "Event"}</p>
                  <Badge status={b.status} />
                  {people > 0 && <span className="text-xs text-stone-500 flex items-center gap-1"><UsersRound className="h-3 w-3" />{people}</span>}
                </div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {b.events.length === 0 ? <span className="text-xs text-stone-400">No dates yet</span> : b.events.map((e) => (
                    <span key={e.id} className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-100 px-1.5 py-0.5 text-[11px] text-emerald-800">
                      <Calendar className="h-3 w-3" />{e.title} · {fmtDay(e.eventDate)}
                    </span>
                  ))}
                </div>
              </button>
              <BudgetEditor booking={b} showToast={showToast} reload={reload} />
              <button onClick={() => openBooking(b.id)} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-[#6b0f2b]/5 px-3 text-xs font-semibold text-[#6b0f2b]">
                Open booking<ExternalLink className="h-3 w-3" />
              </button>
            </div>
            {isOpen && (
              <div className="border-t border-stone-100 bg-stone-50/50 p-4">
                <PeopleServices mode="main" bookingId={b.id} events={b.events} services={services} myArtistId={myArtistId} showToast={showToast} onRecords={() => {}} />
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

// ─── Helper jobs (I was invited by another artist) ───────────────────────────
function HelperJobs({ invites, services, myArtistId, showToast }: { invites: CollabItem[]; services: ServiceItem[]; myArtistId: string; showToast: (m: string) => void }) {
  const accepted = invites.filter((i) => i.status === "ACCEPTED" || i.status === "COMPLETED");
  const pendingCount = invites.filter((i) => i.status === "PENDING").length;

  const groups = useMemo(() => {
    const map = new Map<string, { key: string; clientName: string; occasion: string | null; city: string | null; mainArtist?: { displayName: string; username: string }; work: string[]; events: CollabItem["event"][] }>();
    for (const inv of accepted) {
      const key = inv.event.booking?.id ?? inv.event.id;
      const g = map.get(key) ?? {
        key,
        clientName: inv.event.booking?.clientName ?? "Client",
        occasion: inv.event.booking?.occasion ?? null,
        city: inv.event.booking?.city ?? null,
        mainArtist: inv.event.mainArtist,
        work: [],
        events: [],
      };
      g.events.push(inv.event);
      if (!g.work.includes(inv.assignedWork)) g.work.push(inv.assignedWork);
      map.set(key, g);
    }
    return [...map.values()].map((g) => ({ ...g, events: g.events.sort((a, z) => a.eventDate.localeCompare(z.eventDate)) }));
  }, [accepted]);

  return (
    <div className="space-y-3">
      <p className="text-xs text-stone-500">
        Clients of other artists you are helping. Add the people you made ready and the services you did — the main artist sees them in their client record and approves them.
      </p>
      {pendingCount > 0 && (
        <p className="text-xs rounded-xl bg-amber-50 border border-amber-100 text-amber-800 px-3 py-2">
          {pendingCount} invitation{pendingCount > 1 ? "s are" : " is"} waiting for your answer in the Helpers tab.
        </p>
      )}
      {groups.length === 0 ? (
        <Card className="p-8 text-center text-sm text-stone-500">No accepted helper jobs yet.</Card>
      ) : (
        groups.map((g) => (
          <Card key={g.key} className="overflow-hidden">
            <div className="p-4 border-b border-stone-100">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-bold text-stone-900">{g.clientName}</p>
                {g.occasion && <span className="text-xs text-stone-500">{g.occasion}</span>}
                {g.city && <span className="text-xs text-stone-500 flex items-center gap-1"><MapPin className="h-3 w-3" />{g.city}</span>}
              </div>
              <p className="mt-0.5 text-xs text-stone-500">
                Main artist: <span className="font-semibold text-stone-700">{g.mainArtist?.displayName}</span> (@{g.mainArtist?.username}) · Your work: {g.work.join(", ")}
              </p>
            </div>
            <div className="p-4 bg-stone-50/50">
              <PeopleServices mode="helper" events={g.events} services={services} myArtistId={myArtistId} showToast={showToast} />
            </div>
          </Card>
        ))
      )}
    </div>
  );
}

// ─── Tab ─────────────────────────────────────────────────────────────────────
export default function ClientsTab({
  clients, receivedInvites, services, myArtistId, showToast, reload, openBooking,
}: {
  clients: ClientItem[]; receivedInvites: CollabItem[]; services: ServiceItem[]; myArtistId: string;
  showToast: (m: string) => void; reload: () => void; openBooking: (bookingId: string) => void;
}) {
  const [view, setView] = useState<"mine" | "helper">("mine");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", email: "", city: "", notes: "" });
  const [saving, setSaving] = useState(false);

  const helperCount = receivedInvites.filter((i) => i.status === "ACCEPTED" || i.status === "COMPLETED").length;
  const selected = clients.find((c) => c.id === selectedId) ?? null;
  const q = search.trim().toLowerCase();
  const filtered = clients.filter((c) => !q || c.name.toLowerCase().includes(q) || c.phone.includes(q));

  async function addClient(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const r = await api<{ client: { id: string } }>("/api/clients", "POST", form);
    setSaving(false);
    if (!r.ok || !r.data?.client) { showToast(errMsg(r, "Could not add client")); return; }
    showToast("Client added — now add their event");
    setShowForm(false);
    setForm({ name: "", phone: "", email: "", city: "", notes: "" });
    setSelectedId(r.data.client.id);
    reload();
  }

  if (view === "mine" && selected) {
    return (
      <ClientDetail key={selected.id} client={selected} services={services} myArtistId={myArtistId} showToast={showToast} reload={reload}
        onBack={() => setSelectedId(null)} openBooking={openBooking} />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div>
          <SectionTitle>Clients</SectionTitle>
        </div>
        <div className="w-full sm:w-auto sm:ml-auto flex gap-1 rounded-xl border border-stone-200 bg-white p-1">
          <button onClick={() => setView("mine")} className={`flex-1 sm:flex-none rounded-lg px-3 py-2 text-xs font-semibold ${view === "mine" ? "bg-[#6b0f2b] text-white" : "text-stone-600"}`}>
            <Users className="inline h-3.5 w-3.5 mr-1" />My clients ({clients.length})
          </button>
          <button onClick={() => setView("helper")} className={`flex-1 sm:flex-none rounded-lg px-3 py-2 text-xs font-semibold ${view === "helper" ? "bg-[#6b0f2b] text-white" : "text-stone-600"}`}>
            <HandHelping className="inline h-3.5 w-3.5 mr-1" />Helper jobs ({helperCount})
          </button>
        </div>
      </div>

      {view === "helper" ? (
        <HelperJobs invites={receivedInvites} services={services} myArtistId={myArtistId} showToast={showToast} />
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[12rem]">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-stone-400" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or phone" type="search"
                className="h-11 w-full rounded-xl border border-stone-200 bg-white pl-8 pr-3 text-base sm:text-sm focus:outline-none focus:border-[#6b0f2b]" />
            </div>
            <Btn onClick={() => setShowForm((v) => !v)}><Plus className="h-4 w-4" />Add client</Btn>
          </div>

          {showForm && (
            <Card className="p-5">
              <form onSubmit={addClient} className="grid gap-3 sm:grid-cols-2">
                <Input label="Full name *" required value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} placeholder="e.g. Priya Shah" />
                <Input label="Phone *" required type="tel" value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} placeholder="9876543210" />
                <Input label="Email" type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} />
                <Input label="City" value={form.city} onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))} />
                <Textarea label="Notes" className="sm:col-span-2" rows={2} value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} />
                <div className="sm:col-span-2 flex gap-2">
                  <Btn type="submit" disabled={saving}>{saving ? "Saving…" : "Save client"}</Btn>
                  <Btn variant="ghost" onClick={() => setShowForm(false)}>Cancel</Btn>
                </div>
              </form>
            </Card>
          )}

          {filtered.length === 0 ? (
            <Card className="p-10 text-center">
              <Users className="h-10 w-10 text-stone-300 mx-auto mb-3" />
              <p className="text-stone-500 text-sm">{search ? "No clients match your search." : "No clients yet."}</p>
            </Card>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((c) => {
                const s = clientStats(c);
                const next = c.bookings.flatMap((b) => b.events).map((e) => e.eventDate).filter((d) => d.slice(0, 10) >= new Date().toISOString().slice(0, 10)).sort()[0];
                return (
                  <button key={c.id} onClick={() => setSelectedId(c.id)} className="text-left">
                    <Card className="p-4 h-full hover:border-[#c8963e]/50 transition">
                      <div className="flex items-start gap-3">
                        <div className="h-10 w-10 rounded-full bg-[#6b0f2b]/10 flex items-center justify-center flex-shrink-0">
                          <span className="text-sm font-bold text-[#6b0f2b]">{c.name[0]?.toUpperCase()}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-stone-900 truncate">{c.name}</p>
                          <p className="text-xs text-stone-500 flex items-center gap-1 mt-0.5"><Phone className="h-3 w-3" />{c.phone}</p>
                          {c.city && <p className="text-xs text-stone-400 flex items-center gap-1"><MapPin className="h-3 w-3" />{c.city}</p>}
                        </div>
                      </div>
                      <div className="mt-3 pt-3 border-t border-stone-100 grid grid-cols-3 gap-1 text-center">
                        <div><p className="text-sm font-bold text-stone-900">{s.events}</p><p className="text-[10px] text-stone-500">events</p></div>
                        <div><p className="text-sm font-bold text-stone-900">{s.people}</p><p className="text-[10px] text-stone-500">people/services</p></div>
                        <div><p className="text-sm font-bold text-stone-900">{s.budget ? fmtMoney(s.budget) : "—"}</p><p className="text-[10px] text-stone-500">budget</p></div>
                      </div>
                      {next && <p className="mt-2 text-xs text-emerald-700">Next: {fmtDay(next)}</p>}
                    </Card>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
