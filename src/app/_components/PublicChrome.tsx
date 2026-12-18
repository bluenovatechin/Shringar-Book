import Link from "next/link";
import { Menu, Sparkles, X } from "lucide-react";
import { SITE } from "@/lib/site";
import { CookieSettingsLink } from "./ConsentManager";

const NAV = [
  { href: "/artists", label: "Find an artist" },
  { href: "/help", label: "Help & FAQ" },
];

/** Header for every public page (home, artists, help, legal, login and sign-up). */
export function SiteHeader({ current }: { current?: "login" | "register" } = {}) {
  const loginCls = `inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-medium text-amber-100 hover:bg-white/10 ${current === "login" ? "bg-white/15" : ""}`;
  const joinCls = `inline-flex min-h-10 items-center whitespace-nowrap rounded-lg bg-[#c8963e] px-3.5 text-sm font-semibold text-[#2a181d] hover:bg-amber-400 ${current === "register" ? "ring-2 ring-amber-100/70" : ""}`;
  return (
    <header className="sticky top-0 z-30 border-b border-[#c8963e]/30 bg-[#6b0f2b] text-white">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-3 sm:h-16 sm:px-4">
        <Link href="/" className="mr-auto flex min-w-0 items-center gap-2 text-base font-bold tracking-tight text-amber-100 sm:text-lg">
          <Sparkles className="h-5 w-5 shrink-0 text-[#c8963e]" aria-hidden />
          <span className="truncate">{SITE.name}</span>
        </Link>

        {/* Laptops: every link in the bar */}
        <nav aria-label="Main" className="hidden items-center gap-2 md:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-medium text-amber-100 hover:bg-white/10">
              {n.label}
            </Link>
          ))}
          <Link href="/login" aria-current={current === "login" ? "page" : undefined} className={loginCls}>Log in</Link>
          <Link href="/register" aria-current={current === "register" ? "page" : undefined} className={joinCls}>Start free</Link>
        </nav>

        {/* Phones: one row. Start free stays in view; the rest is behind the menu button. */}
        <Link href="/register" aria-current={current === "register" ? "page" : undefined} className={`${joinCls} md:hidden`}>Start free</Link>
        <details className="group md:hidden">
          <summary aria-label="Menu" className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-lg text-amber-100 hover:bg-white/10 [&::-webkit-details-marker]:hidden">
            <Menu className="h-6 w-6 group-open:hidden" aria-hidden />
            <X className="hidden h-6 w-6 group-open:block" aria-hidden />
          </summary>
          <nav aria-label="Main (mobile)" className="absolute inset-x-0 top-full border-b border-[#c8963e]/30 bg-[#5c0d25] px-3 pb-3 pt-1 shadow-lg">
            <ul className="divide-y divide-white/10">
              <li>
                <Link href="/login" aria-current={current === "login" ? "page" : undefined}
                  className="flex min-h-12 items-center text-[15px] font-semibold text-amber-100">Log in</Link>
              </li>
              {NAV.map((n) => (
                <li key={n.href}>
                  <Link href={n.href} className="flex min-h-12 items-center text-[15px] text-amber-100/90">{n.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        </details>
      </div>
    </header>
  );
}

/** Footer for every public page. */
export function SiteFooter() {
  const groups: { title: string; links: { href: string; label: string }[] }[] = [
    { title: "For artists", links: [{ href: "/register", label: "Start a 30-day free trial" }, { href: "/login", label: "Log in" }, { href: "/help", label: "How to use it" }] },
    { title: "For clients", links: [{ href: "/artists", label: "Find an artist" }, { href: "/help", label: "How booking works" }] },
    { title: "About", links: [{ href: "/", label: "Home" }, { href: "/privacy", label: "Privacy policy" }, { href: "/terms", label: "Terms of use" }] },
  ];
  return (
    <footer className="mt-auto border-t border-[#c8963e]/25 bg-[#2a181d] text-stone-300">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="flex items-center gap-2 font-bold text-amber-100">
            <Sparkles className="h-4 w-4 text-[#c8963e]" aria-hidden /> {SITE.name}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-stone-400">
            Bookings, helpers and bills for makeup and mehndi artists.
          </p>
          {SITE.supportEmail && (
            <p className="mt-3 text-sm">
              Help: <a href={`mailto:${SITE.supportEmail}`} className="text-amber-100 underline underline-offset-2">{SITE.supportEmail}</a>
            </p>
          )}
        </div>
        {groups.map((g) => (
          <div key={g.title}>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-400">{g.title}</h2>
            <ul className="mt-3 space-y-1">
              {g.links.map((l) => (
                <li key={l.label}>
                  <Link href={l.href} className="inline-flex min-h-9 items-center text-sm text-stone-300 hover:text-amber-100">{l.label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-white/5 px-4 py-4 text-center text-xs text-stone-400">
        <p>© {SITE.legalName || SITE.name}. All rights reserved.</p>
        <CookieSettingsLink className="inline-flex min-h-9 items-center underline underline-offset-2 hover:text-amber-100" />
      </div>
    </footer>
  );
}

/** Page wrapper: header, content, footer, with the site background. */
export function PublicPage({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-shringar-pattern text-[#2a181d]">
      <SiteHeader />
      <main id="content" className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
