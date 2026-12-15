"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search, MapPin, Sparkles, CalendarCheck, Users, ArrowRight } from "lucide-react";

interface ArtistCard {
  id: string;
  username: string;
  displayName: string;
  bio: string | null;
  city: string | null;
  state: string | null;
  experienceYears: number;
  profileImage: string | null;
  services: { id: string; name: string; price: number; pricingUnit: string }[];
}

export default function MarketplaceHomePage() {
  const [artists, setArtists] = useState<ArtistCard[]>([]);
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("");
  const [loading, setLoading] = useState(true);

  async function fetchArtists(q = query, c = city) {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (c) params.set("city", c);
      const res = await fetch(`/api/marketplace?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setArtists(data.artists || []);
      }
    } catch {
      // ignore if DB not yet connected
    } finally {
      setLoading(false);
    }
  }

  // First load: fetch inside the effect, and ignore the answer if the page is gone.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/marketplace");
        if (res.ok && !cancelled) setArtists((await res.json()).artists || []);
      } catch {
        // ignore if DB not yet connected
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="min-h-screen bg-shringar-pattern text-[#2a181d]">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#c8963e]/30 bg-[#6b0f2b] text-white shadow-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
          <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight text-amber-100">
            <Sparkles className="h-5 w-5 text-[#c8963e]" />
            <span>Shringar Book</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-amber-100 hover:bg-white/10"
            >
              Artist Login
            </Link>
            <Link
              href="/register"
              className="rounded-lg bg-[#c8963e] px-4 py-2 text-sm font-semibold text-[#2a181d] shadow-sm hover:bg-amber-400"
            >
              Join as Artist
            </Link>
          </div>
        </div>
      </header>

      {/* Hero + Search */}
      <section className="border-b border-[#c8963e]/20 bg-gradient-to-b from-[#6b0f2b]/10 via-[#fdf8f3]/80 to-transparent px-4 py-14">
        <div className="mx-auto max-w-4xl text-center">
          <span className="inline-block rounded-full bg-[#6b0f2b]/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#6b0f2b]">
            India&apos;s Makeup Artist Marketplace &amp; CRM
          </span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-stone-900 sm:text-5xl">
            Discover &amp; Book Verified Makeup Artists
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-stone-600 sm:text-lg">
            Browse bridal, party, and mehndi artists, or join free to manage your bookings,
            collaborations, calendar, and WhatsApp billing in one place.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchArtists(query, city);
            }}
            className="mx-auto mt-8 flex max-w-2xl flex-col gap-3 rounded-xl border border-stone-200 bg-white/80 backdrop-blur-md border-[#c8963e]/25 p-3 shadow-md sm:flex-row"
          >
            <div className="flex flex-1 items-center gap-2 rounded-xl bg-stone-50 px-3 py-2">
              <Search className="h-4 w-4 text-stone-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search artist name or specialty..."
                aria-label="Search artists"
                className="w-full bg-transparent text-base outline-none sm:text-sm"
              />
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-stone-50 px-3 py-2 sm:w-44">
              <MapPin className="h-4 w-4 text-stone-400" />
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City (e.g. Mumbai)"
                aria-label="City"
                className="w-full bg-transparent text-base outline-none sm:text-sm"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[#6b0f2b] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#4a081c]"
            >
              Search
            </button>
          </form>
        </div>
      </section>

      {/* Artist Directory */}
      <main className="mx-auto max-w-6xl px-4 py-10">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-xl font-bold text-stone-900">Featured Artists</h2>
          <span className="text-sm text-stone-500">{artists.length} artists available</span>
        </div>

        {loading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-64 animate-pulse rounded-xl border border-stone-200 bg-white/80 backdrop-blur-md border-[#c8963e]/25 p-5" />
            ))}
          </div>
        ) : artists.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-300 bg-white/80 backdrop-blur-md border-[#c8963e]/25 p-12 text-center">
            <Sparkles className="mx-auto h-8 w-8 text-[#c8963e]" />
            <h3 className="mt-3 text-lg font-semibold text-stone-800">No published artists yet</h3>
            <p className="mt-1 text-sm text-stone-500">
              Be the first makeup artist to create a profile and receive direct client bookings!
            </p>
            <Link
              href="/register"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#6b0f2b] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#4a081c]"
            >
              Create Free Artist Profile <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {artists.map((artist) => (
              <div
                key={artist.id}
                className="flex flex-col justify-between rounded-xl border border-stone-200 bg-white/80 backdrop-blur-md border-[#c8963e]/25 p-5 shadow-sm transition hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      {artist.profileImage ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={artist.profileImage} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-xl object-cover" />
                      ) : (
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#6b0f2b]/10 text-lg font-bold text-[#6b0f2b]">{artist.displayName[0]}</span>
                      )}
                      <div className="min-w-0">
                        <h3 className="truncate text-lg font-bold text-stone-900">{artist.displayName}</h3>
                        <p className="text-xs text-stone-500">@{artist.username}</p>
                      </div>
                    </div>
                    {artist.city && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-700">
                        <MapPin className="h-3 w-3" /> {artist.city}
                      </span>
                    )}
                  </div>
                  {artist.bio && (
                    <p className="mt-3 line-clamp-2 text-sm text-stone-600">{artist.bio}</p>
                  )}
                  {artist.services.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {artist.services.map((s) => (
                        <span
                          key={s.id}
                          className="rounded-md bg-[#6b0f2b]/10 px-2 py-1 text-xs font-medium text-[#6b0f2b]"
                        >
                          {s.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-5 flex items-center gap-2 border-t border-stone-100 pt-4">
                  <Link
                    href={`/artist/${artist.username}`}
                    className="flex-1 rounded-xl border border-stone-200 py-2 text-center text-sm font-medium text-stone-700 hover:bg-stone-50"
                  >
                    View Profile
                  </Link>
                  <Link
                    href={`/book/${artist.username}`}
                    className="flex-1 rounded-xl bg-[#6b0f2b] py-2 text-center text-sm font-medium text-white hover:bg-[#4a081c]"
                  >
                    Book Now
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Value Props */}
        <section className="mt-16 grid gap-6 rounded-xl bg-stone-900 p-8 text-white sm:grid-cols-3">
          <div>
            <CalendarCheck className="h-6 w-6 text-[#c8963e]" />
            <h3 className="mt-3 font-bold">Smart Conflict Detection</h3>
            <p className="mt-1 text-sm text-stone-300">
              Never double-book. Automatic checks across your events and helper assignments.
            </p>
          </div>
          <div>
            <Users className="h-6 w-6 text-[#c8963e]" />
            <h3 className="mt-3 font-bold">Helper Collaboration</h3>
            <p className="mt-1 text-sm text-stone-300">
              Invite fellow artists for hairstyling or mehndi, approve work, and split bills cleanly.
            </p>
          </div>
          <div>
            <Sparkles className="h-6 w-6 text-[#c8963e]" />
            <h3 className="mt-3 font-bold">1-Click WhatsApp Billing</h3>
            <p className="mt-1 text-sm text-stone-300">
              Generate consolidated client invoices and share formatted bills directly on WhatsApp.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
