import type { MetadataRoute } from "next";
import { cacheLife } from "next/cache";
import { prisma } from "@/lib/prisma";
import { publicArtistWhere } from "@/lib/artistAccess";
import { SITE } from "@/lib/site";

/**
 * The public pages and every artist profile the marketplace shows, for search engines.
 * Rebuilt at most once an hour so crawlers never wait on the database.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLife("hours");

  const pages: { path: string; priority: number; changeFrequency: "daily" | "weekly" | "monthly" | "yearly" }[] = [
    { path: "/", priority: 1, changeFrequency: "weekly" },
    { path: "/artists", priority: 0.9, changeFrequency: "daily" },
    { path: "/help", priority: 0.7, changeFrequency: "monthly" },
    { path: "/register", priority: 0.6, changeFrequency: "monthly" },
    { path: "/login", priority: 0.3, changeFrequency: "yearly" },
    { path: "/privacy", priority: 0.3, changeFrequency: "yearly" },
    { path: "/terms", priority: 0.3, changeFrequency: "yearly" },
  ];
  const entries: MetadataRoute.Sitemap = pages.map((p) => ({ url: `${SITE.url}${p.path}`, priority: p.priority, changeFrequency: p.changeFrequency }));

  // Artist profiles: if the database can't be reached, still serve the fixed pages.
  try {
    const artists = await prisma.artistProfile.findMany({
      where: publicArtistWhere,
      select: { username: true, updatedAt: true, profileImage: true },
      orderBy: { updatedAt: "desc" },
      take: 45000, // one sitemap file holds at most 50,000 links
    });
    for (const a of artists) {
      entries.push({
        url: `${SITE.url}/artist/${a.username}`,
        lastModified: a.updatedAt,
        changeFrequency: "weekly",
        priority: 0.8,
        ...(a.profileImage ? { images: [a.profileImage.startsWith("http") ? a.profileImage : `${SITE.url}${a.profileImage}`] } : {}),
      });
    }
  } catch (err) {
    console.error("[sitemap] could not list artists", err);
  }
  return entries;
}
