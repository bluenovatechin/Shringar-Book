import Link from "next/link";
import { Sparkles } from "lucide-react";
import { SITE } from "@/lib/site";

const NAV = [
  { href: "/artists", label: "Find an artist" },
  { href: "/help", label: "Help & FAQ" },
];

/** Header for every public page (home, artists, help, legal). */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-[#c8963e]/30 bg-[#6b0f2b] text-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight text-amber-100">
          <Sparkles className="h-5 w-5 text-[#c8963e]" aria-hidden />
          <span>{SITE.name}</span>
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="hidden rounded-lg px-3 py-2 text-sm font-medium text-amber-100 hover:bg-white/10 md:inline-flex">
              {n.label}
            </Link>
          ))}
          <Link href="/login" className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-medium text-amber-100 hover:bg-white/10">
            Log in
          </Link>
          <Link href="/register" className="inline-flex min-h-10 items-center rounded-lg bg-[#c8963e] px-3.5 text-sm font-semibold text-[#2a181d] hover:bg-amber-400">
            Join free
          </Link>
        </nav>
      </div>
      {/* Phones: the main links on their own row instead of a hidden menu. */}
      <nav aria-label="Main (mobile)" className="flex gap-1 border-t border-white/10 px-2 py-1 md:hidden">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm text-amber-100/90 hover:bg-white/10">
            {n.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

/** Footer for every public page. */
export function SiteFooter() {
  const groups: { title: string; links: { href: string; label: string }[] }[] = [
    { title: "For artists", links: [{ href: "/register", label: "Create a free account" }, { href: "/login", label: "Log in" }, { href: "/help", label: "How to use it" }] },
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
            <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-500">{g.title}</h2>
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
      <p className="border-t border-white/5 px-4 py-4 text-center text-xs text-stone-500">
        © {SITE.legalName || SITE.name}. All rights reserved.
      </p>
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
