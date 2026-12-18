import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "../_components/PublicChrome";
import FaqList from "../_components/FaqList";
import { ARTIST_FAQ, CLIENT_FAQ } from "../_components/faq";
import { SITE } from "@/lib/site";
import { breadcrumbs, faqPage, graph, webPage } from "@/lib/structuredData";
import { pageMeta } from "@/lib/seo";

const title = "Help & Guides for Artists and Their Clients";
const description = "Step-by-step guides for Shringar Book: setting up, sharing your booking form, handling enquiries, helpers, bills and payments, plus answers for clients.";
export const metadata: Metadata = { title, description, ...pageMeta({ title, description, path: "/help" }) };

/** One guide: a title, a short purpose line, and numbered steps using the app's own words. */
const ARTIST_GUIDES: { title: string; intro: string; steps: string[] }[] = [
  {
    title: "Set up your account",
    intro: "Takes a few minutes. You can skip any step and come back later.",
    steps: [
      "Tap Start free and enter your name, mobile number, email and a username. Your username becomes your link, for example /book/your-username.",
      "Follow the setup steps: Name & username, Logo & photos (a logo and up to 3 photos of your work), About you, Services with your prices, and Go live.",
      "Turn on your public profile in the last step if you want clients to find you under Find an artist. Your booking form link works either way.",
    ],
  },
  {
    title: "Share your booking form link",
    intro: "The link clients use to send you their dates and needs.",
    steps: [
      "On Home, find the card Your booking form link. The same link is at the top of Settings.",
      "Tap Send on WhatsApp, or Copy link and paste it into Instagram or any chat.",
      "When a client sends the form, you get a notification and an email, and the booking appears under Clients as an Enquiry.",
    ],
  },
  {
    title: "Handle a new enquiry",
    intro: "From first message to a confirmed function.",
    steps: [
      "Open Clients and tap the booking. Check the dates, events, venue and services the client asked for.",
      "Move it to Talking while you agree the details, then Confirmed. Before you confirm, the app shows any other work you already have on those dates.",
      "Confirming puts the event dates in your Calendar and makes the bill automatically.",
    ],
  },
  {
    title: "Add a booking yourself",
    intro: "For a client who called or messaged you directly.",
    steps: [
      "On Home, tap New booking. It is the same form your clients fill in.",
      "For a client you already have, open them in Clients and tap New occasion. Their name and number are filled in for you.",
      "To add another date to a booking, open the client card and tap Add event date.",
    ],
  },
  {
    title: "Record who you made ready",
    intro: "This is what the bill is made from.",
    steps: [
      "Open the booking and go to People. Each event date has its own list.",
      "Add each person (for example Bride, Bride's mother) and the service you did, with the quantity.",
      "Services use the prices from your Services screen. You can change a price on a single row if you agreed something different.",
    ],
  },
  {
    title: "Bring in a helper or side artist",
    intro: "For big functions where you need more hands.",
    steps: [
      "Open the booking, go to Helpers, and search for the other artist by name or username. They need their own Shringar Book account.",
      "Pick the event date, describe the work and the pay you agreed, and send the invitation.",
      "They accept or decline from their account. Once they accept, they add the people they made ready. You approve each entry, and your price for that service is used.",
      "If plans change, tap Remove on that date. You can invite them again later.",
    ],
  },
  {
    title: "Send the bill and record payments",
    intro: "Every confirmed booking has one bill.",
    steps: [
      "Add your UPI ID and bank details once in Settings, under Payment details on bills. They print on every bill.",
      "Open the booking and go to Bill. Add travel, a discount, or an amount you agreed in conversation, with a short reason.",
      "When the client pays, tap Payment received and choose UPI, cash, bank or other, and who received it.",
      "Tap Send on WhatsApp, or Print to print or save as PDF. When everything is settled, tap Mark as final to lock the bill. Reopen it if you need to change something.",
    ],
  },
  {
    title: "Reminders",
    intro: "Polite messages you send from your own WhatsApp.",
    steps: [
      "On Home, Reminders to send lists upcoming events and payments. Tap Remind.",
      "Or open a booking and tap the bell at the top. Choose an event or payment reminder, edit the text if you like, and send it.",
    ],
  },
  {
    title: "Block days you're not available",
    intro: "Stops clients choosing those dates on your form.",
    steps: [
      "Tap Block date on Home, or open Calendar and tap a day.",
      "Add a reason if you like (only you see it). Unblock it from the same day any time.",
    ],
  },
  {
    title: "Install it on your phone",
    intro: "Opens full screen like any other app. No app store needed.",
    steps: [
      "Android (Chrome): open the site, tap the ⋮ menu, then Install app or Add to Home screen.",
      "iPhone (Safari): open the site, tap Share, then Add to Home Screen.",
    ],
  },
  {
    title: "Your account and login",
    intro: "Keeping your account safe.",
    steps: [
      "Change your password in Settings, under Login & security. Use one you don't use anywhere else.",
      "Forgot it? On the login page tap Forgot password, and a reset link comes to your email.",
      "You can change your username 2 times in 14 days. Links with your old username keep working.",
      "Log out on shared phones and computers.",
    ],
  },
];

const HELPER_GUIDE = [
  "When another artist invites you, you get a notification, and the invitation shows under Helpers.",
  "Before you accept, the app lists any work you already have that day and where. Nothing is blocked: you decide.",
  "After you accept, open the job to add the people you made ready and the services. You can also add an event name or date if the main artist missed one.",
  "Prices are set by the main artist, so you won't see them. Agree your own pay when you are invited.",
];

export default function HelpPage() {
  return (
    <PublicPage>
      {/* Every question on this page, for search engines and AI answer engines. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: graph(
        webPage({ path: "/help", name: title, description, dateModified: SITE.helpUpdatedIso }),
        breadcrumbs([{ name: SITE.name, path: "/" }, { name: "Help and guides", path: "/help" }]),
        faqPage([...ARTIST_FAQ, ...CLIENT_FAQ], "/help"),
      ) }} />
      <div className="mx-auto max-w-3xl px-4 py-12">
        <h1 className="font-serif text-4xl font-semibold tracking-tight text-stone-900">Help and guides</h1>
        <p className="mt-3 text-base leading-relaxed text-stone-700">
          Short guides for artists, helpers and clients. The button names here are the ones you see in the app.
        </p>
        <p className="mt-2 text-sm text-stone-500">
          Last updated <time dateTime={SITE.helpUpdatedIso}>{new Date(SITE.helpUpdatedIso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}</time>
        </p>

        <section aria-labelledby="h-artists" className="mt-12">
          <h2 id="h-artists" className="text-2xl font-bold text-stone-900">For artists</h2>
          <div className="mt-6 space-y-8">
            {ARTIST_GUIDES.map((g) => (
              <article key={g.title} className="border-l-2 border-[#c8963e] pl-5">
                <h3 className="text-lg font-semibold text-stone-900">{g.title}</h3>
                <p className="mt-1 text-sm text-stone-500">{g.intro}</p>
                <ol className="mt-3 list-decimal space-y-2 pl-5 text-[15px] leading-relaxed text-stone-700 marker:font-semibold marker:text-[#6b0f2b]">
                  {g.steps.map((s) => <li key={s}>{s}</li>)}
                </ol>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="h-helpers" className="mt-14">
          <h2 id="h-helpers" className="text-2xl font-bold text-stone-900">For helpers and side artists</h2>
          <ol className="mt-4 list-decimal space-y-2 pl-5 text-[15px] leading-relaxed text-stone-700 marker:font-semibold marker:text-[#6b0f2b]">
            {HELPER_GUIDE.map((s) => <li key={s}>{s}</li>)}
          </ol>
        </section>

        <section aria-labelledby="h-artist-faq" className="mt-14">
          <h2 id="h-artist-faq" className="text-2xl font-bold text-stone-900">Questions from artists</h2>
          <FaqList items={ARTIST_FAQ} />
        </section>

        <section aria-labelledby="h-client-faq" className="mt-14">
          <h2 id="h-client-faq" className="text-2xl font-bold text-stone-900">Questions from clients</h2>
          <FaqList items={CLIENT_FAQ} />
          <p className="mt-6">
            <Link href="/artists" className="inline-flex min-h-11 items-center rounded-xl bg-[#6b0f2b] px-5 text-sm font-semibold text-white hover:bg-[#4a081c]">Find an artist</Link>
          </p>
        </section>

        <section aria-labelledby="h-contact" className="mt-14 rounded-2xl border border-stone-200 bg-white p-6">
          <h2 id="h-contact" className="text-xl font-bold text-stone-900">Still stuck?</h2>
          <p className="mt-2 text-sm leading-relaxed text-stone-700">
            {SITE.supportEmail ? (
              <>Write to <a href={`mailto:${SITE.supportEmail}`} className="font-semibold text-[#6b0f2b] underline underline-offset-2">{SITE.supportEmail}</a> with your username and what you were trying to do. A screenshot helps.</>
            ) : (
              <>Contact the person who invited you to {SITE.name}, with your username and what you were trying to do. A screenshot helps.</>
            )}
          </p>
          <p className="mt-3 text-sm text-stone-600">
            Read how we handle your information in the <Link href="/privacy" className="font-semibold text-[#6b0f2b] underline underline-offset-2">privacy policy</Link> and the <Link href="/terms" className="font-semibold text-[#6b0f2b] underline underline-offset-2">terms of use</Link>.
          </p>
        </section>
      </div>
    </PublicPage>
  );
}
