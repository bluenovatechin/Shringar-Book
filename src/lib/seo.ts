import type { Metadata } from "next";
import { SITE } from "./site";
import { OG_ALT, OG_SIZE } from "./ogImage";

/**
 * Canonical link, share preview and X card for one public page. A page's openGraph
 * replaces the layout's whole openGraph block, so every field is set here, and the
 * preview URL is the page's own (not the home page's). A page that sets its own openGraph
 * also loses the inherited image, so the site image (app/opengraph-image.tsx) is named here.
 */
export function pageMeta({ title, description, path }: { title: string; description: string; path: string }): Pick<Metadata, "alternates" | "openGraph" | "twitter"> {
  const full = title.includes(SITE.name) ? title : `${title} · ${SITE.name}`;
  return {
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: SITE.name, locale: "en_IN", url: path, title: full, description, images: [{ url: "/opengraph-image", ...OG_SIZE, alt: OG_ALT }] },
    twitter: { card: "summary_large_image", title: full, description, images: [{ url: "/twitter-image", alt: OG_ALT }] },
  };
}
