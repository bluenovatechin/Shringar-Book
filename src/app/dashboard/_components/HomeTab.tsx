"use client";

import { useMemo, useState } from "react";
import { Bell, CalendarX, ChevronRight, Copy, MessageCircle, Plus, ReceiptIndianRupee, Share2, UsersRound, XCircle, CheckCircle2 } from "lucide-react";
import NewBookingForm from "./NewBookingForm";
import ReminderSheet, { bookingBalance } from "./ReminderSheet";
import { pickCurrentBill } from "@/lib/bill";
import type { HelperJob } from "./HelperJobSheet";
import {
  api, bookingShareText, copyBookingLink, errMsg, fmtDay, fmtMoney, shareBookingForm, todayKey, Badge, Btn, Modal, SearchInput, Segmented,
  type BookingItem, type CollabData, type NavSection, type Profile, type SameDayItem,
} from "../_lib/ui";

type Filter = "upcoming" | "enquiries" | "helping" | "done" | "all";
const OPEN = ["NEW_ENQUIRY", "UNDER_REVIEW", "AVAILABILITY_APPROVED", "QUOTATION_DRAFT", "QUOTATION_SENT", "NEGOTIATION", "AWAITING_CONFIRMATION"];

/** Builds helper jobs (accepted or pending) grouped by the main artist's booking. */
export function helperJobs(collabs: CollabData): HelperJob[] {
  const map = new Map<string, HelperJob>();
  for (const inv of collabs.receivedInvites) {
    if (inv.status === "CANCELLED" || inv.status === "REJECTED") continue;
    const key = inv.event.booking?.id ?? inv.event.id;
    const job = map.get(key) ?? {
      key,
      clientName: inv.event.booking?.clientName ?? "Client",
      occasion: inv.event.booking?.occasion ?? null,
      city: inv.event.booking?.city ?? null,
      mainArtist: inv.event.mainArtist,
      invites: [],
    };
    job.invites.push(inv);
    map.set(key, job);
  }
  return [...map.values()].map((j) => ({ ...j, invites: j.invites.sort((a, z) => a.event.eventDate.localeCompare(z.event.eventDate)) }));
}

function DateBlock({ date, tone }: { date?: string; tone: "green" | "amber" | "violet" | "stone" }) {
  const tones = { green: "bg-emerald-50 text-emerald-800", amber: "bg-amber-50 text-amber-800", violet: "bg-violet-50 text-violet-800", stone: "bg-stone-100 text-stone-500" };
  return (
    <div className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-2xl ${tones[tone]}`}>
      {date ? (
        <>
          <span className="text-base font-bold leading-none">{new Date(date).getUTCDate()}</span>
          <span className="text-[10px] font-semibold uppercase">{new Date(date).toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" })}</span>
        </>
      ) : <span className="text-[10px] font-semibold">No date</span>}
    </div>
  );
}

export default function HomeTab({
  profile, bookings, collabs, bookingUrl, monthlyExpenses = 0, totalExpenses = 0, showToast, reload, openBooking, openHelperJob, onQuickAction, onGo,
}: {
  profile: Profile; bookings: BookingItem[]; collabs: CollabData; bookingUrl: string;
  monthlyExpenses?: number; totalExpenses?: number;
  showToast: (m: string) => void; reload: () => void;
  openBooking: (id: string) => void; openHelperJob: (key: string) => void;
  /** Quick actions that open another section ready to use. */
  onQuickAction: (action: "block" | "services") => void;
  onGo?: (s: NavSection) => void;
}) {
  const today = todayKey();
  const [filter, setFilter] = useState<Filter>("upcoming");
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [responding, setResponding] = useState<string | null>(null);
  const [reminding, setReminding] = useState<{ b: BookingItem; kind: "event" | "payment" } | null>(null);

  const nextDate = (b: BookingItem) => b.events.map((e) => e.eventDate).filter((d) => d.slice(0, 10) >= today).sort()[0];
  const lastDate = (b: BookingItem) => b.events.map((e) => e.eventDate).sort().slice(-1)[0];
  const jobs = useMemo(() => helperJobs(collabs), [collabs]);
  const acceptedJobs = jobs.filter((j) => j.invites.some((i) => i.status === "ACCEPTED" || i.status === "COMPLETED"));
  const pendingJobs = jobs.filter((j) => j.invites.some((i) => i.status === "PENDING"));

  const upcoming = bookings.filter((b) => b.status === "CONFIRMED" && (nextDate(b) || b.events.length === 0)).sort((a, z) => (nextDate(a) ?? "9").localeCompare(nextDate(z) ?? "9"));
  const enquiries = bookings.filter((b) => OPEN.includes(b.status));
  const confirmedCount = bookings.filter((b) => b.status === "CONFIRMED" || b.status === "COMPLETED").length;
  const done = bookings.filter((b) => ["COMPLETED", "CANCELLED", "REJECTED"].includes(b.status) || (b.status === "CONFIRMED" && b.events.length > 0 && !nextDate(b)));

  let totalRevenue = 0;
  let receivedAmount = 0;
  let due = 0;
  for (const b of bookings) {
    const bill = pickCurrentBill(b.invoices);
    if (!bill) continue;
    totalRevenue += bill.grandTotal;
    receivedAmount += bill.amountPaid;
    due += Math.max(0, bill.grandTotal - bill.amountPaid);
  }
  const netProfit = receivedAmount - totalExpenses;

  const lists: Record<Filter, BookingItem[]> = { upcoming, enquiries, helping: [], done, all: bookings };
  const q = search.trim().toLowerCase();
  const matches = (s: string | null | undefined) => !!s && s.toLowerCase().includes(q);
  const shownBookings = (q ? bookings : lists[filter]).filter((b) => !q || matches(b.clientName) || b.clientPhone.includes(q) || matches(b.occasion));
  const shownJobs = (q || filter === "helping" || filter === "upcoming" ? acceptedJobs : [])
    .filter((j) => !q || matches(j.clientName) || matches(j.occasion))
    .filter((j) => q || filter === "helping" || j.invites.some((i) => i.event.eventDate.slice(0, 10) >= today));

  async function respond(job: HelperJob, status: "ACCEPTED" | "REJECTED") {
    setResponding(job.key);
    const pending = job.invites.filter((i) => i.status === "PENDING");
    let failed = "";
    for (const inv of pending) {
      const r = await api("/api/collaborations", "POST", { action: "RESPOND", invitationId: inv.id, status });
      if (!r.ok) failed = errMsg(r, "Could not respond");
    }
    setResponding(null);
    if (failed) showToast(failed);
    else showToast(status === "ACCEPTED" ? `Accepted. It's now in your list under Helping` : "Declined");
    reload();
  }

  // Reminders the artist may want to send (free: they share it on WhatsApp themselves).
  const soonKey = (() => { const d = new Date(today + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 3); return d.toISOString().slice(0, 10); })();
  const reminders: { b: BookingItem; kind: "event" | "payment"; note: string }[] = [];
  for (const b of bookings) {
    const next = nextDate(b);
    if (b.status === "CONFIRMED" && next && next.slice(0, 10) <= soonKey) {
      reminders.push({ b, kind: "event", note: next.slice(0, 10) === today ? "Event today" : `Event ${fmtDay(next)}` });
    } else if (["CONFIRMED", "COMPLETED"].includes(b.status) && !next && b.events.length > 0) {
      const due = bookingBalance(b).due;
      if (due > 0) reminders.push({ b, kind: "payment", note: `${fmtMoney(due)} to collect` });
    }
  }
  reminders.sort((a, z) => (a.kind === z.kind ? 0 : a.kind === "event" ? -1 : 1));

  const reminderCard = reminders.length > 0 && (
    <div className="rounded-2xl border border-emerald-200 bg-white p-4">
      <div className="flex items-center gap-2">
        <Bell className="h-4 w-4 text-emerald-700" />
        <p className="text-sm font-bold text-stone-900">Reminders to send</p>
        <span className="ml-auto text-xs text-stone-500">{reminders.length}</span>
      </div>
      <ul className="mt-3 divide-y divide-stone-100">
        {reminders.slice(0, 5).map(({ b, kind, note }) => (
          <li key={b.id + kind} className="flex items-center gap-3 py-2">
            <button onClick={() => openBooking(b.id)} className="min-w-0 flex-1 text-left">
              <p className="truncate text-sm font-semibold text-stone-900">{b.clientName}</p>
              <p className={`truncate text-xs ${kind === "event" ? "text-emerald-700" : "text-red-600"}`}>{note}</p>
            </button>
            <button onClick={() => setReminding({ b, kind })}
              className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700">
              <MessageCircle className="h-4 w-4" />Remind
            </button>
          </li>
        ))}
      </ul>
      {reminders.length > 5 && <p className="pt-1 text-xs text-stone-500">+{reminders.length - 5} more. Open a booking to remind</p>}
    </div>
  );

  const sameDayFor = (date: string): SameDayItem[] => collabs.sameDay.filter((s) => s.date === date.slice(0, 10));
  const shareText = bookingShareText(profile.displayName, bookingUrl);
  const shareLink = () => shareBookingForm(profile.displayName, bookingUrl, showToast);

  const quickActions = (
    <nav aria-label="Quick actions" className="grid grid-cols-4 gap-1 rounded-2xl border border-stone-200 bg-white px-1 py-3">
      {([
        { label: "New booking", icon: Plus, run: () => setCreating(true) },
        { label: "Block date", icon: CalendarX, run: () => onQuickAction("block") },
        { label: "Booking link", icon: Share2, run: () => void shareLink() },
        { label: "My prices", icon: ReceiptIndianRupee, run: () => onQuickAction("services") },
      ] as const).map(({ label, icon: Icon, run }) => (
        <button key={label} onClick={run} data-tour={label === "Booking link" ? "share-link" : label === "New booking" ? "new-booking" : undefined} className="group flex min-h-[4.5rem] flex-col items-center justify-start gap-1.5 rounded-xl px-1 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#6b0f2b]/[0.07] text-[#6b0f2b] transition group-hover:bg-[#6b0f2b]/[0.12] group-active:scale-95">
            <Icon className="h-5 w-5" aria-hidden />
          </span>
          <span className="text-[11px] font-semibold leading-tight text-stone-700">{label}</span>
        </button>
      ))}
    </nav>
  );

  const stats = (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <button onClick={() => setFilter("all")} className="rounded-2xl bg-white border border-stone-200 p-3 text-left transition hover:border-stone-300 active:scale-[0.98]">
        <p className="text-[11px] text-stone-500">Total Bookings</p>
        <p className="text-lg font-bold text-stone-900">{bookings.length}</p>
      </button>
      <button onClick={() => setFilter("upcoming")} className="rounded-2xl bg-white border border-stone-200 p-3 text-left transition hover:border-emerald-300 active:scale-[0.98]">
        <p className="text-[11px] text-stone-500">Upcoming</p>
        <p className="text-lg font-bold text-emerald-700">{upcoming.length + acceptedJobs.length}</p>
      </button>
      <button onClick={() => setFilter("upcoming")} className="rounded-2xl bg-white border border-stone-200 p-3 text-left transition hover:border-emerald-300 active:scale-[0.98]">
        <p className="text-[11px] text-stone-500">Confirmed</p>
        <p className="text-lg font-bold text-emerald-800">{confirmedCount}</p>
      </button>
      <button onClick={() => onGo?.("reports")} className="rounded-2xl bg-white border border-stone-200 p-3 text-left transition hover:border-[#c8963e]/60 active:scale-[0.98]">
        <p className="text-[11px] text-stone-500">Total Revenue</p>
        <p className="truncate text-lg font-bold text-stone-900">{fmtMoney(totalRevenue)}</p>
      </button>
      <button onClick={() => onGo?.("reports")} className="rounded-2xl bg-white border border-stone-200 p-3 text-left transition hover:border-emerald-300 active:scale-[0.98]">
        <p className="text-[11px] text-stone-500">Received</p>
        <p className="truncate text-lg font-bold text-emerald-700">{fmtMoney(receivedAmount)}</p>
      </button>
      <button onClick={() => onGo?.("reports")} className="rounded-2xl bg-white border border-stone-200 p-3 text-left transition hover:border-[#6b0f2b]/40 active:scale-[0.98]">
        <p className="text-[11px] text-stone-500">Pending</p>
        <p className="truncate text-lg font-bold text-[#6b0f2b]">{fmtMoney(due)}</p>
      </button>
      <button onClick={() => onGo?.("expenses")} className="rounded-2xl bg-white border border-stone-200 p-3 text-left transition hover:border-rose-300 active:scale-[0.98]">
        <p className="text-[11px] text-stone-500">Month Expenses</p>
        <p className="truncate text-lg font-bold text-rose-700">{fmtMoney(monthlyExpenses)}</p>
      </button>
      <button onClick={() => onGo?.("reports")} className="rounded-2xl bg-white border border-[#c8963e]/40 p-3 text-left transition hover:border-[#6b0f2b] active:scale-[0.98]">
        <p className="text-[11px] text-stone-500">Net Profit</p>
        <p className={`truncate text-lg font-bold ${netProfit >= 0 ? "text-emerald-700" : "text-red-600"}`}>
          {netProfit < 0 ? `−${fmtMoney(-netProfit)}` : fmtMoney(netProfit)}
        </p>
      </button>
    </div>
  );

  const invitations = pendingJobs.length > 0 && (
    <div className="space-y-3">
      {pendingJobs.map((job) => {
        const pending = job.invites.filter((i) => i.status === "PENDING");
        return (
          <div key={job.key} className="rounded-2xl border border-violet-200 bg-violet-50 p-4 space-y-3">
            <div className="flex items-start gap-2">
              <Bell className="mt-0.5 h-5 w-5 shrink-0 text-violet-700" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-stone-900">{job.mainArtist?.displayName} needs your help</p>
                <p className="text-xs text-stone-600">{job.clientName}{job.occasion ? ` · ${job.occasion}` : ""} · {pending[0].assignedWork}{pending[0].agreedPay ? ` · ${fmtMoney(pending[0].agreedPay)}` : ""}</p>
              </div>
            </div>
            <ul className="space-y-1.5">
              {pending.map((inv) => (
                <li key={inv.id} className="rounded-xl bg-white px-3 py-2 text-sm">
                  <span className="font-semibold">{fmtDay(inv.event.eventDate)}</span> · {inv.event.title}{inv.event.venue ? ` · ${inv.event.venue}` : ""}
                  {sameDayFor(inv.event.eventDate).map((s, i) => (
                    <p key={i} className="mt-1 rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800">Same day: {s.label}</p>
                  ))}
                </li>
              ))}
            </ul>
            {pending.some((inv) => sameDayFor(inv.event.eventDate).length > 0) && (
              <p role="note" className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <span className="font-bold">You already have work on {pending.filter((inv) => sameDayFor(inv.event.eventDate).length > 0).length === 1 ? "one of these days" : "some of these days"}</span> (shown above). You can still accept if you can manage both.
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Btn disabled={responding === job.key} onClick={() => respond(job, "ACCEPTED")}><CheckCircle2 className="h-4 w-4" />Accept{pending.length > 1 ? ` ${pending.length} days` : ""}</Btn>
              <Btn variant="ghost" disabled={responding === job.key} onClick={() => respond(job, "REJECTED")}><XCircle className="h-4 w-4" />Decline</Btn>
            </div>
          </div>
        );
      })}
    </div>
  );

  const share = (
    <div data-tour="share-link" className="rounded-2xl bg-gradient-to-br from-[#6b0f2b] to-[#4a081c] p-4 text-white">
      <p className="text-sm font-bold">Your booking form link</p>
      <p className="mt-0.5 text-xs leading-relaxed text-amber-100/85">
        Send this to a client. They open it, fill in their name, dates, venue and services, and the booking comes to you under Clients.
      </p>
      <a href={bookingUrl} target="_blank" rel="noopener noreferrer"
        className="mt-2 block break-all rounded-lg bg-white/10 px-3 py-2 text-sm font-medium underline decoration-white/30 underline-offset-2 hover:bg-white/15">
        {bookingUrl}
      </a>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer"
          className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-500 text-sm font-semibold hover:bg-emerald-600">
          <MessageCircle className="h-4 w-4" />Send on WhatsApp
        </a>
        <button onClick={() => void copyBookingLink(bookingUrl, showToast)}
          className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white/15 text-sm font-semibold hover:bg-white/25">
          <Copy className="h-4 w-4" />Copy link
        </button>
      </div>
    </div>
  );

  const list = (
    <div className="space-y-4">
      {/* New booking lives in the quick actions above. */}
      <SearchInput value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search client, phone, occasion" aria-label="Search bookings" />

      {!q && (
        <Segmented<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { key: "upcoming", label: "Upcoming", count: upcoming.length + shownJobsCount(acceptedJobs, today) },
            { key: "enquiries", label: "Enquiries", count: enquiries.length },
            { key: "helping", label: "Helping", count: acceptedJobs.length },
            { key: "done", label: "Done", count: done.length },
            { key: "all", label: "All", count: bookings.length },
          ]}
        />
      )}

      {/* One list for everything — 1 column on phones, 2 on wide tablets in portrait-free space */}
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        {filter !== "helping" || q ? shownBookings.map((b) => {
          const people = b.events.reduce((s, e) => s + (e._count?.serviceRecords ?? 0), 0);
          const bill = pickCurrentBill(b.invoices);
          const billPending = bill ? Math.max(0, bill.grandTotal - bill.amountPaid) : 0;
          const date = nextDate(b) ?? lastDate(b);
          const tone = b.status === "CONFIRMED" ? "green" : OPEN.includes(b.status) ? "amber" : "stone";
          return (
            <li key={b.id}>
              <button onClick={() => openBooking(b.id)} className="flex h-full w-full items-center gap-3 rounded-2xl border border-stone-200 bg-white p-3 text-left transition hover:border-[#c8963e]/60 hover:shadow-sm active:bg-stone-50">
                <DateBlock date={date} tone={tone} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-stone-900">{b.clientName}</p>
                  <p className="truncate text-xs text-stone-500">{[b.occasion, b.city].filter(Boolean).join(" · ") || b.clientPhone}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <Badge status={b.status} />
                    {people > 0 && <span className="flex items-center gap-1 text-[11px] text-stone-500"><UsersRound className="h-3 w-3" />{people}</span>}
                    {bill && (
                      <span className="text-[11px] font-medium text-stone-600">
                        Paid {fmtMoney(bill.amountPaid)}
                        {billPending > 0 ? <span className="text-[#6b0f2b]"> · Due {fmtMoney(billPending)}</span> : bill.grandTotal > 0 ? <span className="text-emerald-700"> · Settled</span> : null}
                      </span>
                    )}
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 shrink-0 text-stone-300" />
              </button>
            </li>
          );
        }) : null}

        {shownJobs.map((job) => {
          const next = job.invites.map((i) => i.event.eventDate).filter((d) => d.slice(0, 10) >= today).sort()[0] ?? job.invites[0]?.event.eventDate;
          return (
            <li key={`job-${job.key}`}>
              <button onClick={() => openHelperJob(job.key)} className="flex h-full w-full items-center gap-3 rounded-2xl border border-violet-200 bg-white p-3 text-left transition hover:border-violet-400 hover:shadow-sm active:bg-violet-50">
                <DateBlock date={next} tone="violet" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-stone-900">{job.clientName}</p>
                  <p className="truncate text-xs text-stone-500">Helping {job.mainArtist?.displayName}{job.occasion ? ` · ${job.occasion}` : ""}</p>
                  <span className="mt-1 inline-flex rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-700">Helper job</span>
                </div>
                <ChevronRight className="h-5 w-5 shrink-0 text-stone-300" />
              </button>
            </li>
          );
        })}

        {(filter === "helping" && !q ? shownJobs.length === 0 : shownBookings.length === 0 && shownJobs.length === 0) && (
          <li className="col-span-full rounded-2xl border border-dashed border-stone-300 p-8 text-center text-sm text-stone-500">
            {q ? "Nothing matches your search." : filter === "enquiries" ? "No open enquiries." : filter === "helping" ? "You are not helping anyone right now." : filter === "upcoming" ? "No upcoming bookings yet." : "Nothing here yet."}
          </li>
        )}
      </ul>
    </div>
  );

  return (
    <>
      {/* One set of blocks, arranged by screen size:
          phones/tablets → greeting, numbers + invitations, list, share link
          laptops        → list on the left; numbers, invitations, share link on the right */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_21rem] lg:grid-rows-[auto_auto_1fr] lg:gap-x-6 lg:[grid-template-areas:'greet_greet'_'list_top'_'list_share']">
        <div className="lg:[grid-area:greet]">
          <p className="text-sm text-stone-500">Namaste,</p>
          <p className="text-2xl font-bold leading-tight text-stone-900 break-words md:text-3xl">{profile.displayName}</p>
        </div>
        <div className="space-y-5 lg:[grid-area:top]">
          {stats}
          {quickActions}
          {invitations}
          {reminderCard}
        </div>
        <div className="lg:[grid-area:list]">{list}</div>
        <div className="hidden lg:block lg:[grid-area:share] lg:self-start">{share}</div>
      </div>

      {reminding && (
        <ReminderSheet booking={reminding.b} artistName={profile.displayName} payTo={profile} initialKind={reminding.kind}
          onClose={() => setReminding(null)} showToast={showToast} />
      )}

      {creating && (
        <Modal onClose={() => setCreating(false)} wide>
          <NewBookingForm showToast={showToast} onCancel={() => setCreating(false)} onDone={() => { setCreating(false); setFilter("enquiries"); reload(); }} />
        </Modal>
      )}
    </>
  );
}

function shownJobsCount(jobs: HelperJob[], today: string) {
  return jobs.filter((j) => j.invites.some((i) => (i.status === "ACCEPTED" || i.status === "COMPLETED") && i.event.eventDate.slice(0, 10) >= today)).length;
}
