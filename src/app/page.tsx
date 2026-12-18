import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarDays, Check, ReceiptIndianRupee, Smartphone, UsersRound } from "lucide-react";
import { PublicPage } from "./_components/PublicChrome";
import { ARTIST_FAQ, CLIENT_FAQ, type Faq } from "./_components/faq";
import FaqList from "./_components/FaqList";
import { SITE } from "@/lib/site";
import { faqPage, graph, organization, webApplication, website } from "@/lib/structuredData";
import { pageMeta } from "@/lib/seo";

const title = `${SITE.name}: bookings, helpers and bills for makeup and mehndi artists`;
const description =
  "For makeup and mehndi artists in India: a booking form link for clients, every event date in one calendar, helpers for big functions, and bills on WhatsApp with your UPI details. 30 days free.";
export const metadata: Metadata = { title: { absolute: title }, description, ...pageMeta({ title, description, path: "/" }) };

const host = (() => { try { return new URL(SITE.url).host; } catch { return "shringarbook.com"; } })();

const STEPS = [
  { title: "Set up in a few minutes", text: "Add your name, photos, the services you offer and your prices. Add your UPI ID so it prints on every bill." },
  { title: "Send your booking form link", text: "Share it on WhatsApp or Instagram. Clients fill in their dates, venue, how many brides and siders, and what they need." },
  { title: "Talk, then confirm", text: "New enquiries land in Clients. Agree the details, confirm, and the event dates go into your calendar." },
  { title: "Do the work, get paid", text: "Record who you made ready. The bill is made for you. Send it on WhatsApp, note each payment as it comes in." },
];

const QUESTIONS: Faq[] = [...ARTIST_FAQ.slice(0, 9), ...CLIENT_FAQ.slice(0, 2)];

export default function HomePage() {
  return (
    <PublicPage>
      {/* Who runs the site, what the app is, and the questions below: read by search engines and AI answer engines. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: graph(organization(), website(), webApplication(), faqPage(QUESTIONS, "/")) }} />

      {/* Who it's for and what it does */}
      <section className="border-b border-[#c8963e]/20 px-4 pb-14 pt-12 sm:pt-16">
        <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <p className="text-sm font-semibold text-[#6b0f2b]">For makeup and mehndi artists</p>
            <h1 className="mt-3 font-serif text-4xl font-semibold leading-[1.1] tracking-tight text-stone-900 sm:text-5xl">
              Your bookings, helpers and bills, kept in one place.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-stone-700">
              Clients send their dates through your own booking form. You see every function in one calendar,
              bring in helpers for big days, and send a clear bill on WhatsApp with your UPI details.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/register" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#6b0f2b] px-6 text-base font-semibold text-white hover:bg-[#4a081c]">
                Start your 30-day free trial <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link href="/artists" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-stone-300 bg-white px-6 text-base font-semibold text-stone-800 hover:bg-stone-50">
                I&apos;m looking for an artist
              </Link>
            </div>
            <p className="mt-4 text-sm text-stone-500">30 days free, no payment details needed. Works on any phone, no app store needed.</p>
          </div>

          {/* What a client sees when they open the link (an example, drawn with the real form's fields). */}
          <figure className="mx-auto w-full max-w-sm">
            <div className="overflow-hidden rounded-2xl border border-[#c8963e]/30 bg-white shadow-xl">
              <div className="border-b-2 border-[#c8963e] bg-[#4a081c] px-5 py-4 text-white">
                <p className="text-[11px] uppercase tracking-[0.18em] text-[#e5c17b]">{host}/book/your-name</p>
                <p className="mt-1.5 font-serif text-xl font-semibold">Enquiry for @your-name</p>
              </div>
              <dl className="divide-y divide-stone-100 px-5 py-2 text-sm">
                {[
                  ["Occasion", "Wedding"],
                  ["Dates", "26 Jan · 27 Jan"],
                  ["Events", "Haldi, Sangeet, Wedding"],
                  ["Venue", "Party plot, Ahmedabad"],
                  ["People", "1 bride · 4 siders"],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-2.5">
                    <dt className="text-stone-500">{k}</dt>
                    <dd className="text-right font-medium text-stone-900">{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="px-5 pb-5">
                <span className="flex min-h-11 items-center justify-center rounded-xl bg-gradient-to-r from-[#6b0f2b] to-[#8a1538] text-sm font-semibold text-white">Send Booking Enquiry</span>
              </div>
            </div>
            <figcaption className="mt-3 text-center text-xs text-stone-500">Example: what your client fills in from your link</figcaption>
          </figure>
        </div>
      </section>

      {/* What the app actually does, by the problem it solves */}
      <section className="px-4 py-14">
        <div className="mx-auto max-w-6xl">
          <h2 className="max-w-2xl font-serif text-3xl font-semibold tracking-tight text-stone-900">
            Made for the way a wedding season really runs
          </h2>
          <div className="mt-10 grid gap-x-12 gap-y-10 md:grid-cols-2">
            <Feature icon={CalendarDays} title="Every date in one calendar">
              Enquiries, confirmed functions, helper work for other artists and your blocked days, all on one calendar.
              When two bookings land on the same day, you see what you already have and where before you say yes.
            </Feature>
            <Feature icon={UsersRound} title="Helpers for the big days">
              Invite another artist for a date with the work and pay you agreed. They accept from their own account
              and record the people they made ready. You approve it. They never see your prices.
            </Feature>
            <Feature icon={ReceiptIndianRupee} title="Bills that make themselves">
              Confirm a booking and its bill is made from the work recorded, grouped by date and event. Add travel or a
              discount, note payments by UPI, cash or bank, and print it with your name and logo.
            </Feature>
            <Feature icon={Smartphone} title="Built for your phone">
              Install it on your home screen and it opens like an app. Large buttons, simple words, and the back
              button works the way you expect.
            </Feature>
          </div>
        </div>
      </section>

      {/* The artist's path, step by step */}
      <section className="border-y border-[#c8963e]/20 bg-white/70 px-4 py-14">
        <div className="mx-auto max-w-6xl">
          <h2 className="font-serif text-3xl font-semibold tracking-tight text-stone-900">How it works</h2>
          <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="border-t-2 border-[#6b0f2b] pt-4">
                <span className="text-sm font-bold text-[#c8963e]">Step {i + 1}</span>
                <h3 className="mt-1 text-lg font-semibold text-stone-900">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-stone-600">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* What the client receives: the part that's easiest to get wrong */}
      <section className="px-4 py-14">
        <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-2">
          <div>
            <h2 className="font-serif text-3xl font-semibold tracking-tight text-stone-900">A bill your client understands</h2>
            <p className="mt-4 text-base leading-relaxed text-stone-700">
              Clients see what they are paying for, in the order things happened. Any remaining amount stays between you
              and the app, so you can settle it in conversation.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-stone-700">
              {[
                "Services listed by date and event, with who was made ready",
                "Total and the amount paid so far",
                "Your UPI ID and bank details, so they can pay straight away",
                "Only your name, even when helpers did part of the work",
                "Send on WhatsApp in one tap, or print and save as PDF",
              ].map((t) => (
                <li key={t} className="flex gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden />{t}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-6">
            <h3 className="text-lg font-semibold text-stone-900">Looking for an artist?</h3>
            <p className="mt-2 text-sm leading-relaxed text-stone-600">
              Search artists by name or city, look at their services and photos, and send your event dates in under a
              minute. You don&apos;t need an account, and sending an enquiry is free. The artist contacts you to confirm.
            </p>
            <Link href="/artists" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#6b0f2b] px-5 text-sm font-semibold text-[#6b0f2b] hover:bg-[#6b0f2b]/5">
              Find an artist <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>
      </section>

      {/* Questions people actually ask */}
      <section className="border-t border-[#c8963e]/20 bg-white/70 px-4 py-14">
        <div className="mx-auto max-w-3xl">
          <h2 className="font-serif text-3xl font-semibold tracking-tight text-stone-900">Questions</h2>
          <FaqList items={QUESTIONS} />
          <p className="mt-6 text-sm text-stone-600">
            More answers and step-by-step guides are on the <Link href="/help" className="font-semibold text-[#6b0f2b] underline underline-offset-2">Help page</Link>.
          </p>
        </div>
      </section>

      <section className="px-4 py-14">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 rounded-2xl bg-[#4a081c] px-6 py-10 text-white sm:flex-row sm:items-center sm:px-10">
          <div>
            <h2 className="font-serif text-2xl font-semibold">Start with your next booking</h2>
            <p className="mt-2 max-w-lg text-sm text-amber-100/80">Create your account, add your services, and send your booking form link to the next client who asks for your dates.</p>
          </div>
          <Link href="/register" className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-xl bg-[#c8963e] px-6 font-semibold text-[#2a181d] hover:bg-amber-400">
            Start your 30-day free trial <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </section>
    </PublicPage>
  );
}

function Feature({ icon: Icon, title, children }: { icon: typeof Check; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#6b0f2b]/10 text-[#6b0f2b]">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <div>
        <h3 className="text-lg font-semibold text-stone-900">{title}</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-stone-600">{children}</p>
      </div>
    </div>
  );
}
