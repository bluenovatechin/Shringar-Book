import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

/** The public pages, for search engines. Artist profiles are found through /artists. */
export default function sitemap(): MetadataRoute.Sitemap {
  const pages: { path: string; priority: number }[] = [
    { path: "/", priority: 1 },
    { path: "/artists", priority: 0.9 },
    { path: "/help", priority: 0.7 },
    { path: "/register", priority: 0.6 },
    { path: "/privacy", priority: 0.3 },
    { path: "/terms", priority: 0.3 },
  ];
  return pages.map((p) => ({ url: `${SITE.url}${p.path}`, priority: p.priority }));
}
