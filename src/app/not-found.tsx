import Link from "next/link";
import { PublicPage } from "./_components/PublicChrome";

/** Shown for any address that doesn't exist. */
export default function NotFound() {
  return (
    <PublicPage>
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <p className="text-sm font-semibold text-[#6b0f2b]">Page not found</p>
        <h1 className="mt-2 font-serif text-3xl font-semibold text-stone-900">We couldn&apos;t find that page</h1>
        <p className="mt-3 text-stone-600">
          The link may be old or typed wrong. If you were looking for an artist, they may have changed their username or hidden their profile.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#6b0f2b] px-5 text-sm font-semibold text-white hover:bg-[#4a081c]">Go to the home page</Link>
          <Link href="/artists" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-stone-300 bg-white px-5 text-sm font-semibold text-stone-800 hover:bg-stone-50">Find an artist</Link>
        </div>
      </div>
    </PublicPage>
  );
}
