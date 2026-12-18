import Link from "next/link";
import { ArrowLeft, ArrowRight, CalendarDays, HandHelping, Link2, ReceiptIndianRupee, TrendingUp } from "lucide-react";
import { SiteFooter, SiteHeader } from "./PublicChrome";
import { SITE } from "@/lib/site";

type Variant = "login" | "register" | "recover";

const INTRO: Record<Variant, { title: string; text: string }> = {
  login: {
    title: "Your bookings are waiting.",
    text: "Log in to see today's functions, new enquiries and the money still to collect.",
  },
  register: {
    title: "Run your bookings from one place.",
    text: "For makeup and mehndi artists who take bookings on WhatsApp and keep them in a notebook today.",
  },
  recover: {
    title: "We'll help you get back in.",
    text: "Enter your email, mobile number or username. The reset link goes to the email on your account.",
  },
};

/** What the artist portal does. Each line is a real screen in the dashboard. */
const INSIDE = [
  { icon: Link2, title: "Your booking form link", text: "Clients send their dates, venue and services. It arrives as a new enquiry." },
  { icon: CalendarDays, title: "Clients and calendar", text: "Every function day, and the brides and siders you made ready." },
  { icon: HandHelping, title: "Helpers", text: "Invite a sider artist for a day and agree the work and pay." },
  { icon: ReceiptIndianRupee, title: "Bills", text: "Made from the work done. Share on WhatsApp or save as PDF." },
  { icon: TrendingUp, title: "Reports", text: "What came in, what's pending, and your profit after expenses." },
];

/**
 * The website around the login, sign-up and password pages: the same header and
 * footer as the rest of the site, the form, and a short note on what the portal
 * does. On phones the form comes first.
 */
export default function AuthShell({ variant, children }: { variant: Variant; children: React.ReactNode }) {
  const intro = INTRO[variant];
  return (
    <div className="flex min-h-[100dvh] flex-col bg-shringar-pattern text-[#2a181d]">
      <SiteHeader current={variant === "register" ? "register" : "login"} />
      <main id="content" className="flex-1">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-6 sm:py-10 lg:grid-cols-[minmax(0,1fr)_28rem] lg:items-start lg:gap-16 lg:py-16">
          {/* The form */}
          <div className="w-full lg:order-2">
            <Link href="/" className="mb-3 inline-flex min-h-10 items-center gap-1.5 rounded-lg text-sm font-semibold text-[#6b0f2b] hover:underline">
              <ArrowLeft className="h-4 w-4" aria-hidden />Back to website
            </Link>
            <div className="mx-auto w-full max-w-md lg:max-w-none">{children}</div>
          </div>

          {/* About the portal */}
          <section aria-labelledby="auth-aside-title" className="lg:order-1 lg:pt-12">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#a87a2c]">{SITE.name} for artists</p>
            <h2 id="auth-aside-title" className="mt-2 text-2xl font-bold leading-tight text-stone-900 sm:text-3xl">{intro.title}</h2>
            <p className="mt-3 max-w-prose text-[15px] leading-relaxed text-stone-600">{intro.text}</p>

            {variant !== "recover" && (
              <ul className="mt-6 max-w-xl divide-y divide-[#c8963e]/20 border-y border-[#c8963e]/20">
                {INSIDE.map(({ icon: Icon, title, text }) => (
                  <li key={title} className="flex gap-3 py-3">
                    <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#6b0f2b]" aria-hidden />
                    <p className="text-sm leading-relaxed text-stone-600">
                      <span className="font-semibold text-stone-900">{title}.</span> {text}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            {variant === "register" && (
              <p className="mt-5 max-w-xl text-sm text-stone-700">
                <span className="font-semibold text-stone-900">30 days free, every feature included.</span> No card or payment needed to start.
              </p>
            )}

            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm">
              <Link href="/help" className="inline-flex min-h-10 items-center gap-1 font-semibold text-[#6b0f2b] hover:underline">
                How it works<ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link href="/artists" className="inline-flex min-h-10 items-center gap-1 text-stone-600 hover:text-[#6b0f2b] hover:underline">
                Looking to book an artist? Find one here
              </Link>
            </div>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
