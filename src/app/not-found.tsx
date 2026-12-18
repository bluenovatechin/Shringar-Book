import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Home, LogIn, Search } from "lucide-react";
import { PublicPage } from "./_components/PublicChrome";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: true },
};

/** Shown for any address that doesn't exist: search for an artist, or one tap back. */
export default function NotFound() {
  return (
    <PublicPage>
      <div className="mx-auto max-w-xl px-4 py-16 sm:py-20">
        <p className="text-sm font-semibold text-[#6b0f2b]">Error 404</p>
        <h1 className="mt-2 font-serif text-3xl font-semibold text-stone-900">We couldn&apos;t find that page</h1>
        <p className="mt-3 text-stone-700">
          The link may be old or typed wrong. If you were looking for an artist, they may have changed their
          username or hidden their profile. Search for them by name or city:
        </p>

        {/* A plain form: works before any script loads, and lands on the artist search. */}
        <form action="/artists" method="get" role="search" className="mt-6 flex flex-col gap-2 sm:flex-row">
          <label htmlFor="nf-q" className="sr-only">Artist name or city</label>
          <div className="flex flex-1 items-center gap-2 rounded-lg border border-stone-300 bg-white px-3 focus-within:ring-2 focus-within:ring-[#6b0f2b]/50">
            <Search className="h-4 w-4 shrink-0 text-stone-500" aria-hidden />
            <input id="nf-q" name="q" type="search" placeholder="Artist name or service" autoComplete="off"
              className="min-h-11 w-full bg-transparent text-base outline-none" />
          </div>
          <button type="submit" className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-[#6b0f2b] px-5 text-sm font-semibold text-white hover:bg-[#4a081c] active:bg-[#3a0616]">
            Search artists <ArrowRight className="h-4 w-4" aria-hidden />
          </button>
        </form>

        <nav aria-label="Where to go next" className="mt-8 border-t border-stone-200 pt-6">
          <ul className="grid gap-2 sm:grid-cols-2">
            <li>
              <Link href="/" className="flex min-h-11 items-center gap-2 rounded-lg border border-stone-200 bg-white px-4 text-sm font-semibold text-stone-800 hover:border-[#6b0f2b]/40 hover:text-[#6b0f2b]">
                <Home className="h-4 w-4" aria-hidden /> Home page
              </Link>
            </li>
            <li>
              <Link href="/login" className="flex min-h-11 items-center gap-2 rounded-lg border border-stone-200 bg-white px-4 text-sm font-semibold text-stone-800 hover:border-[#6b0f2b]/40 hover:text-[#6b0f2b]">
                <LogIn className="h-4 w-4" aria-hidden /> Artist log in
              </Link>
            </li>
          </ul>
          <p className="mt-4 text-sm text-stone-600">
            Need help? <Link href="/help" className="font-semibold text-[#6b0f2b] underline underline-offset-2">See the guides and answers</Link>.
          </p>
        </nav>
      </div>
    </PublicPage>
  );
}
