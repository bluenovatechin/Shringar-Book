"use client";

import { useEffect, useState } from "react";
import { Search, Edit3, Trash2, GitMerge, Info } from "lucide-react";
import { api, errMsg, fmt, Btn, Card, Input, Modal, Segmented } from "../../dashboard/_lib/ui";
import { CsvButton, Pager, type AdminCtx, type Paging } from "../_lib/admin";

interface AdminClient {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  city: string | null;
  createdAt: string;
  artist: { id: string; displayName: string; username: string };
  _count: { bookings: number };
}

interface DupGroup { phoneKey: string; clients: AdminClient[] }

export default function ClientsTab({ ctx }: { ctx: AdminCtx }) {
  const [view, setView] = useState<"all" | "duplicates">("all");
  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <Segmented value={view} onChange={setView} options={[{ key: "all", label: "All clients" }, { key: "duplicates", label: "Possible duplicates" }]} />
      {view === "all" ? <AllClients ctx={ctx} /> : <Duplicates ctx={ctx} />}
    </Card>
  );
}

function AllClients({ ctx }: { ctx: AdminCtx }) {
  const { showToast, onDenied } = ctx;
  const [clients, setClients] = useState<AdminClient[] | null>(null);
  const [paging, setPaging] = useState<Paging | null>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<AdminClient | null>(null);

  const q = query.trim();
  useEffect(() => {
    let cancelled = false;
    const id = window.setTimeout(async () => {
      const p = new URLSearchParams({ page: String(page) });
      if (q) p.set("q", q);
      const r = await api<{ clients: AdminClient[]; paging: Paging }>(`/api/admin/clients?${p}`);
      if (cancelled) return;
      if (r.status === 401 || r.status === 403) { onDenied(r.status); return; }
      if (!r.ok || !r.data) { showToast(errMsg(r, "Could not load clients")); setClients((c) => c ?? []); return; }
      setClients(r.data.clients);
      setPaging(r.data.paging);
    }, 250);
    return () => { cancelled = true; window.clearTimeout(id); };
  }, [q, page, version, onDenied, showToast]);

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <Input value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} placeholder="Name, phone, email, city or artist" aria-label="Search clients" className="pl-9" />
        </div>
        <CsvButton url={`/api/admin/clients?${q ? `q=${encodeURIComponent(q)}&` : ""}format=csv`} ctx={ctx} />
      </div>

      {clients === null ? (
        <div className="space-y-2" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-stone-200/70" />)}</div>
      ) : clients.length === 0 ? (
        <p className="py-8 text-center text-sm text-stone-400">{q ? "No clients match this search." : "No clients yet."}</p>
      ) : (
        <ul className="divide-y divide-stone-100">
          {clients.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-stone-900">{c.name}</p>
                  <span className="rounded-md bg-stone-100 px-2 py-0.5 text-xs text-stone-600">{c.artist.displayName} (@{c.artist.username})</span>
                </div>
                <p className="mt-0.5 text-xs text-stone-500">
                  {c.phone}{c.email ? ` · ${c.email}` : ""}{c.city ? ` · ${c.city}` : ""} · {c._count.bookings} booking{c._count.bookings === 1 ? "" : "s"} · added {fmt(c.createdAt)}
                </p>
              </div>
              <Btn size="sm" variant="ghost" onClick={() => setEditing(c)}><Edit3 className="h-3.5 w-3.5" /> Edit</Btn>
            </li>
          ))}
        </ul>
      )}
      <Pager paging={paging} onPage={setPage} />

      {editing && <EditClient client={editing} ctx={ctx} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setVersion((v) => v + 1); }} />}
    </>
  );
}

function EditClient({ client, ctx, onClose, onSaved }: { client: AdminClient; ctx: AdminCtx; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ name: client.name, phone: client.phone, email: client.email ?? "", city: client.city ?? "" });
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const r = await api("/api/admin/clients", "PATCH", {
      clientId: client.id, name: form.name.trim(), phone: form.phone.trim(), email: form.email.trim() || null, city: form.city.trim() || null,
    });
    setBusy(false);
    if (!r.ok) { ctx.showToast(errMsg(r, "Could not update client")); return; }
    ctx.showToast("Client updated");
    onSaved();
  }

  async function remove() {
    const bookings = client._count.bookings;
    if (!confirm(`Delete ${client.name} from ${client.artist.displayName}'s clients?${bookings ? ` Their ${bookings} booking(s) stay, with the name and phone on them.` : ""}`)) return;
    setBusy(true);
    const r = await api("/api/admin/clients", "DELETE", { clientId: client.id });
    setBusy(false);
    if (!r.ok) { ctx.showToast(errMsg(r, "Could not delete client")); return; }
    ctx.showToast("Client deleted");
    onSaved();
  }

  return (
    <Modal onClose={onClose} label={`Edit ${client.name}`}>
      <p className="pr-12 text-base font-bold text-stone-900">Edit client</p>
      <p className="mb-4 mt-0.5 text-xs text-stone-500">Client of {client.artist.displayName} (@{client.artist.username})</p>
      <form onSubmit={save} className="space-y-3.5">
        <Input label="Client name *" required value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
        <Input label="Phone *" type="tel" required value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} />
        <Input label="Email" type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} />
        <Input label="City" value={form.city} onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))} />
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <Btn size="sm" variant="subtle" className="text-red-700 hover:bg-red-50" onClick={remove} disabled={busy}><Trash2 className="h-3.5 w-3.5" /> Delete client</Btn>
          <span className="flex gap-2">
            <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
            <Btn type="submit" disabled={busy}>{busy ? "Saving…" : "Save changes"}</Btn>
          </span>
        </div>
      </form>
    </Modal>
  );
}

function Duplicates({ ctx }: { ctx: AdminCtx }) {
  const { showToast, onDenied } = ctx;
  const [data, setData] = useState<{ sameArtist: DupGroup[]; acrossArtists: DupGroup[] } | null>(null);
  const [keep, setKeep] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await api<{ sameArtist: DupGroup[]; acrossArtists: DupGroup[] }>("/api/admin/clients/duplicates");
      if (cancelled) return;
      if (r.status === 401 || r.status === 403) { onDenied(r.status); return; }
      if (r.ok && r.data) setData(r.data);
      else { showToast(errMsg(r, "Could not check for duplicates")); setData({ sameArtist: [], acrossArtists: [] }); }
    })();
    return () => { cancelled = true; };
  }, [version, onDenied, showToast]);

  async function merge(group: DupGroup) {
    const keyOf = `${group.clients[0].artist.id}:${group.phoneKey}`;
    // Default: keep the record with the most bookings.
    const keepId = keep[keyOf] ?? [...group.clients].sort((a, b) => b._count.bookings - a._count.bookings)[0].id;
    const kept = group.clients.find((c) => c.id === keepId)!;
    const others = group.clients.filter((c) => c.id !== keepId);
    if (!confirm(`Keep "${kept.name}" (${kept.phone}) and merge ${others.length} other record(s) into it? Their bookings move over; the extra records are deleted.`)) return;
    setBusy(keyOf);
    let merged = 0;
    for (const o of others) {
      const r = await api("/api/admin/clients", "POST", { keepId, removeId: o.id });
      if (!r.ok) { showToast(errMsg(r, "Could not merge")); break; }
      merged++;
    }
    setBusy(null);
    if (merged === others.length) showToast("Merged");
    setVersion((v) => v + 1);
  }

  if (!data) return <div className="h-32 animate-pulse rounded-xl bg-stone-200/70" aria-busy="true" />;

  return (
    <div className="space-y-6">
      <section>
        <h2 className="text-sm font-bold text-stone-900">Saved twice by the same artist</h2>
        <p className="mt-0.5 text-xs text-stone-500">Same phone number (last 10 digits), same artist. Pick the record to keep, then merge.</p>
        {data.sameArtist.length === 0 ? (
          <p className="mt-4 text-sm text-stone-400">No duplicates found.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {data.sameArtist.map((g) => {
              const keyOf = `${g.clients[0].artist.id}:${g.phoneKey}`;
              const chosen = keep[keyOf] ?? [...g.clients].sort((a, b) => b._count.bookings - a._count.bookings)[0].id;
              return (
                <li key={keyOf} className="rounded-xl border border-stone-200 p-3">
                  <p className="text-xs text-stone-500">{g.clients[0].artist.displayName} (@{g.clients[0].artist.username}) · phone ending {g.phoneKey}</p>
                  <fieldset className="mt-2 space-y-1">
                    <legend className="sr-only">Record to keep</legend>
                    {g.clients.map((c) => (
                      <label key={c.id} className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2 text-sm hover:bg-stone-50">
                        <input type="radio" name={keyOf} checked={chosen === c.id} onChange={() => setKeep((k) => ({ ...k, [keyOf]: c.id }))} className="accent-[#6b0f2b]" />
                        <span className="min-w-0 flex-1">
                          <span className="font-medium text-stone-800">{c.name}</span>
                          <span className="text-stone-500"> · {c.phone}{c.email ? ` · ${c.email}` : ""} · {c._count.bookings} booking{c._count.bookings === 1 ? "" : "s"} · added {fmt(c.createdAt)}</span>
                        </span>
                        {chosen === c.id && <span className="text-xs font-semibold text-[#6b0f2b]">Keep</span>}
                      </label>
                    ))}
                  </fieldset>
                  <div className="mt-2 flex justify-end">
                    <Btn size="sm" onClick={() => merge(g)} disabled={busy !== null}><GitMerge className="h-3.5 w-3.5" /> {busy === keyOf ? "Merging…" : "Merge into kept record"}</Btn>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-sm font-bold text-stone-900">Clients of more than one artist</h2>
        <p className="mt-0.5 flex items-start gap-1.5 text-xs text-stone-500">
          <Info className="mt-px h-3.5 w-3.5 shrink-0" />
          Usually normal: a bride may book a makeup artist and a mehndi artist. Each artist keeps their own record, so these are not merged.
        </p>
        {data.acrossArtists.length === 0 ? (
          <p className="mt-4 text-sm text-stone-400">None found.</p>
        ) : (
          <ul className="mt-3 divide-y divide-stone-100">
            {data.acrossArtists.map((g) => (
              <li key={g.phoneKey} className="py-2.5 text-sm">
                <p className="font-medium text-stone-800">{g.clients[0].name} <span className="font-normal text-stone-500">· phone ending {g.phoneKey}</span></p>
                <p className="mt-0.5 text-xs text-stone-500">
                  {[...new Map(g.clients.map((c) => [c.artist.id, c.artist])).values()].map((a) => `${a.displayName} (@${a.username})`).join(", ")}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
