"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search, MapPin, Sparkles, ArrowRight } from "lucide-react";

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

/** Search and browse published artists. Wrapped by app/artists/page.tsx. */
export default function MarketplaceClient() {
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

  // First load: start from ?q= and ?city= in the address (links from search engines and the
  // 404 page), fetch inside the effect, and ignore the answer if the page is gone.
  useEffect(() => {
    let cancelled = false;
    const url = new URLSearchParams(window.location.search);
    const q0 = (url.get("q") ?? "").slice(0, 100);
    const c0 = (url.get("city") ?? "").slice(0, 100);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is only readable on the client
    if (q0) setQuery(q0);
    if (c0) setCity(c0);
    (async () => {
      try {
        const params = new URLSearchParams();
        if (q0) params.set("q", q0);
        if (c0) params.set("city", c0);
        const res = await fetch(`/api/marketplace${params.size ? `?${params}` : ""}`);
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
    <>
      {/* Hero + Search */}
      <section className="border-b border-[#c8963e]/20 bg-gradient-to-b from-[#6b0f2b]/10 via-[#fdf8f3]/80 to-transparent px-4 py-14">
        <div className="mx-auto max-w-4xl text-center">
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-stone-900 sm:text-4xl">
            Find a makeup or mehndi artist
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-base text-stone-600">
            Search by name or city, look at their services and photos, then send your event dates.
            No account needed, and sending an enquiry costs nothing.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              // Keep the search in the address so it can be shared or bookmarked.
              const params = new URLSearchParams();
              if (query.trim()) params.set("q", query.trim());
              if (city.trim()) params.set("city", city.trim());
              window.history.replaceState(null, "", `/artists${params.size ? `?${params}` : ""}`);
              fetchArtists(query.trim(), city.trim());
            }}
            className="mx-auto mt-8 flex max-w-2xl flex-col gap-3 rounded-xl border border-stone-200 bg-white/80 backdrop-blur-md border-[#c8963e]/25 p-3 shadow-md sm:flex-row"
          >
            <div className="flex flex-1 items-center gap-2 rounded-xl bg-stone-50 px-3 py-2 focus-within:ring-2 focus-within:ring-[#6b0f2b]/50">
              <Search className="h-4 w-4 text-stone-500" aria-hidden />
              <input
                type="search"
                name="q"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Artist name or service"
                aria-label="Search artists"
                className="w-full bg-transparent text-base outline-none sm:text-sm"
              />
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-stone-50 px-3 py-2 focus-within:ring-2 focus-within:ring-[#6b0f2b]/50 sm:w-44">
              <MapPin className="h-4 w-4 text-stone-500" aria-hidden />
              <input
                type="text"
                name="city"
                autoComplete="address-level2"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City (e.g. Mumbai)"
                aria-label="City"
                className="w-full bg-transparent text-base outline-none sm:text-sm"
              />
            </div>
            <button
              type="submit"
              className="min-h-11 rounded-xl bg-[#6b0f2b] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#4a081c] active:bg-[#3a0616]"
            >
              Search
            </button>
          </form>
        </div>
      </section>

      {/* Artist Directory */}
      <section aria-label="Artists" className="mx-auto max-w-6xl px-4 py-10">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-xl font-bold text-stone-900">Artists</h2>
          <span className="text-sm text-stone-500">{artists.length} {artists.length === 1 ? "artist" : "artists"}</span>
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
            <h3 className="mt-3 text-lg font-semibold text-stone-800">{query || city ? "No artists match this search" : "No artists listed yet"}</h3>
            <p className="mt-1 text-sm text-stone-500">
              {query || city ? "Try a different name or city." : "Are you an artist? Create your profile and start receiving enquiries. 30 days free."}
            </p>
            <Link
              href="/register"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#6b0f2b] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#4a081c]"
            >
              Start a 30-day free trial <ArrowRight className="h-4 w-4" />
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
                    View profile
                  </Link>
                  <Link
                    href={`/book/${artist.username}`}
                    className="flex-1 rounded-xl bg-[#6b0f2b] py-2 text-center text-sm font-medium text-white hover:bg-[#4a081c]"
                  >
                    Send enquiry
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}

      </section>
    </>
  );
}
