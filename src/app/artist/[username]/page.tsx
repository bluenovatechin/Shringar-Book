import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { MapPin, Sparkles, Calendar, Clock, Star } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { groupServices } from "@/lib/serviceGroups";
import { currentUsername } from "@/lib/username";
import { publicArtistWhere } from "@/lib/artistAccess";
import { SITE, absUrl } from "@/lib/site";
import { breadcrumbs, graph } from "@/lib/structuredData";
import { OG_ALT, OG_SIZE } from "@/lib/ogImage";

export const instant = false;

/** Tab title and link preview: the artist's name, city and a line from their bio. */
export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username } = await params;
  const a = await prisma.artistProfile.findFirst({
    where: { username: username.toLowerCase(), ...publicArtistWhere },
    select: { displayName: true, username: true, city: true, state: true, bio: true, profileImage: true },
  });
  // Same rule as the page: hidden artists never appear in search results.
  if (!a) return { title: "Artist", robots: { index: false, follow: true } };
  const place = [a.city, a.state].filter(Boolean).join(", ");
  const title = place ? `${a.displayName}, artist in ${place}` : a.displayName;
  const description = (a.bio?.trim() || `See ${a.displayName}'s services and photos${place ? ` in ${place}` : ""}, and send your event dates. No account needed.`).replace(/\s+/g, " ").slice(0, 160);
  const url = `/artist/${a.username}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "profile", siteName: SITE.name, locale: "en_IN", url, title, description,
      // Their own photo, or the site's picture when they haven't added one.
      images: [a.profileImage ? { url: a.profileImage, alt: a.displayName } : { url: "/opengraph-image", ...OG_SIZE, alt: OG_ALT }],
    },
    twitter: { card: "summary_large_image", title, description, images: [a.profileImage ?? "/twitter-image"] },
  };
}

export default async function PublicArtistProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;

  const artist = await prisma.artistProfile.findUnique({
    where: { username: username.toLowerCase() },
    include: {
      services: {
        where: { isActive: true },
        orderBy: { name: "asc" },
      },
      portfolioImages: {
        where: { isPublic: true, imageUrl: { not: "" } },
        orderBy: { createdAt: "asc" },
        take: 3,
        select: { id: true, imageUrl: true, caption: true },
      },
      user: { select: { phone: true, status: true } },
    },
  });

  if (!artist) {
    // An old username: send visitors to the artist's current page.
    const current = await currentUsername(username);
    if (current) redirect(`/artist/${current}`);
  }
  // Hidden unless published, approved and the account is active (same rule as the marketplace).
  if (!artist || !artist.isPublished || artist.approval !== "APPROVED" || artist.user.status !== "ACTIVE") {
    notFound();
  }

  // The artist's own groups, in the order they chose.
  const serviceGroups = groupServices(artist.services, artist.serviceCategoryOrder);

  const pageUrl = absUrl(`/artist/${artist.username}`);
  const image = artist.profileImage ? (artist.profileImage.startsWith("http") ? artist.profileImage : absUrl(artist.profileImage)) : undefined;
  const areas = (artist.serviceAreas ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  // Who this artist is, where they work and what they offer (prices stay private, as on the page).
  const artistData = {
    "@type": "LocalBusiness",
    "@id": `${pageUrl}#artist`,
    name: artist.displayName,
    url: pageUrl,
    ...(image ? { image } : {}),
    ...(artist.bio?.trim() ? { description: artist.bio.trim().slice(0, 500) } : {}),
    ...(artist.city || artist.state ? { address: { "@type": "PostalAddress", ...(artist.city ? { addressLocality: artist.city } : {}), ...(artist.state ? { addressRegion: artist.state } : {}), addressCountry: "IN" } } : {}),
    ...(areas.length ? { areaServed: areas.map((name) => ({ "@type": "Place", name })) } : artist.city ? { areaServed: { "@type": "City", name: artist.city } } : {}),
    ...(artist.services.length ? {
      hasOfferCatalog: {
        "@type": "OfferCatalog",
        name: "Services",
        itemListElement: artist.services.map((sv) => ({ "@type": "Offer", itemOffered: { "@type": "Service", name: sv.name } })),
      },
    } : {}),
    potentialAction: { "@type": "ReserveAction", name: "Send a booking enquiry", target: absUrl(`/book/${artist.username}`) },
  };

  return (
    <div className="min-h-screen bg-shringar-pattern text-[#2a181d]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: graph(
        artistData,
        breadcrumbs([{ name: SITE.name, path: "/" }, { name: "Find an artist", path: "/artists" }, { name: artist.displayName, path: `/artist/${artist.username}` }]),
      ) }} />
      {/* ── Header ──────────────────────────────────────────────── */}
      <header className="sticky top-0 z-30 border-b border-[#c8963e]/30 bg-[#6b0f2b]/95 backdrop-blur-md text-white shadow-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5">
          <Link href="/" className="flex items-center gap-2 font-bold text-amber-100">
            <Sparkles className="h-5 w-5 text-[#c8963e]" />
            <span>Shringar Book</span>
          </Link>
          <Link
            href={`/book/${artist.username}`}
            className="rounded-xl bg-[#c8963e] px-5 py-2 text-sm font-semibold text-[#2a181d] hover:bg-amber-400 transition"
          >
            Book Enquiry
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10 space-y-10">
        {/* ── Artist card ─────────────────────────────────────────── */}
        <div className="rounded-2xl border border-[#c8963e]/25 bg-white/80 backdrop-blur-md p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              {/* Avatar */}
              <div className="h-16 w-16 flex-shrink-0 rounded-2xl bg-[#6b0f2b]/10 flex items-center justify-center sm:h-20 sm:w-20">
                {artist.profileImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={artist.profileImage}
                    alt={artist.displayName}
                    className="h-full w-full rounded-2xl object-cover"
                  />
                ) : (
                  <span className="text-2xl font-bold text-[#6b0f2b] sm:text-3xl">
                    {artist.displayName[0]}
                  </span>
                )}
              </div>
              <div>
                <h1 className="text-2xl font-extrabold text-stone-900 sm:text-3xl">
                  {artist.displayName}
                </h1>
                <p className="text-sm text-stone-400 mt-0.5">@{artist.username}</p>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-stone-600">
                  {artist.city && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-[#c8963e]" />
                      {artist.city}
                      {artist.state ? `, ${artist.state}` : ""}
                    </span>
                  )}
                  {artist.experienceYears > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <Star className="h-3.5 w-3.5 text-[#c8963e]" />
                      {artist.experienceYears}+ years experience
                    </span>
                  )}
                  {artist.serviceAreas && (
                    <span className="text-xs text-stone-400">
                      Serves: {artist.serviceAreas}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <Link
              href={`/book/${artist.username}`}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#6b0f2b] px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#4a081c] transition sm:flex-shrink-0"
            >
              <Calendar className="h-4 w-4" />
              Send Booking Enquiry
            </Link>
          </div>

          {artist.bio && (
            <p className="mt-6 border-t border-stone-100 pt-6 text-sm leading-relaxed text-stone-600">
              {artist.bio}
            </p>
          )}

          {artist.showPhonePublic && artist.user.phone && (
            <p className="mt-3 text-sm text-stone-500">
              📞{" "}
              <a
                href={`tel:${artist.user.phone}`}
                className="font-medium text-[#6b0f2b] hover:underline"
              >
                {artist.user.phone}
              </a>
            </p>
          )}
        </div>

        {/* ── Photos (max 3) ──────────────────────────────────────── */}
        {artist.portfolioImages.length > 0 && (
          <section aria-label="Photos of my work">
            <div className={`grid gap-2 sm:gap-3 ${artist.portfolioImages.length === 1 ? "grid-cols-1" : artist.portfolioImages.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
              {artist.portfolioImages.map((img, i) => (
                <div key={img.id}
                  className={`overflow-hidden rounded-2xl border border-[#c8963e]/20 bg-stone-100 shadow-sm ${artist.portfolioImages.length === 1 ? "aspect-[4/3] sm:aspect-[16/9]" : "aspect-[3/4] sm:aspect-square"}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.imageUrl} alt={img.caption ?? `${artist.displayName} — work ${i + 1}`} loading={i === 0 ? "eager" : "lazy"}
                    className="h-full w-full object-cover" />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ── Services ────────────────────────────────────────────── */}
        <section>
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl font-bold text-[#2a181d]">Services Offered</h2>
            <span className="text-xs text-stone-400">
              Send a{" "}
              <Link
                href={`/book/${artist.username}`}
                className="font-medium text-[#6b0f2b] hover:underline"
              >
                booking enquiry
              </Link>{" "}
              for customized pricing
            </span>
          </div>

          {artist.services.length === 0 ? (
            <div className="rounded-2xl border border-[#c8963e]/20 bg-white/80 backdrop-blur-md p-8 text-center">
              <p className="text-sm text-stone-500">
                Contact the artist via booking enquiry for service details and pricing.
              </p>
              <Link
                href={`/book/${artist.username}`}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#6b0f2b] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#4a081c] transition"
              >
                <Calendar className="h-4 w-4" /> Send Enquiry
              </Link>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {serviceGroups.map(({ category, items }) => {
                return (
                  <div
                    key={category}
                    className="rounded-2xl border border-[#c8963e]/20 bg-white/80 backdrop-blur-md shadow-sm overflow-hidden"
                  >
                    {/* Category header */}
                    <div className="border-b border-[#c8963e]/15 px-5 py-3.5">
                      <h3 className="text-xs font-bold uppercase tracking-widest text-[#6b0f2b]">
                        {category}
                      </h3>
                    </div>

                    {/* Service rows */}
                    <div className="divide-y divide-stone-100">
                      {items.map((service) => (
                        <div
                          key={service.id}
                          className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-stone-50/60 transition"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-stone-800 leading-snug">
                              {service.name}
                            </p>
                            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-stone-400">
                              <Clock className="h-3 w-3" />
                              {service.durationMinutes} mins
                              <span className="text-stone-300">·</span>
                              {service.pricingUnit}
                            </p>
                          </div>
                          <span className="flex-shrink-0 rounded-full border border-[#6b0f2b]/20 bg-[#6b0f2b]/5 px-2.5 py-0.5 text-[11px] font-semibold text-[#6b0f2b]">
                            Available
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* ── CTA footer ──────────────────────────────────────────── */}
        <div className="rounded-2xl border border-[#c8963e]/25 bg-gradient-to-br from-[#6b0f2b]/5 to-[#c8963e]/5 p-7 text-center">
          <p className="text-lg font-bold text-stone-900">
            Ready to book {artist.displayName}?
          </p>
          <p className="mt-1 text-sm text-stone-500">
            Fill in a quick enquiry form — no account needed.
          </p>
          <Link
            href={`/book/${artist.username}`}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#6b0f2b] px-7 py-3 text-sm font-semibold text-white shadow-md hover:bg-[#4a081c] transition"
          >
            <Calendar className="h-4 w-4" />
            Send Booking Enquiry
          </Link>
        </div>
      </main>
    </div>
  );
}
