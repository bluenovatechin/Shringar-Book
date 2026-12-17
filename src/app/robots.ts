import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

/** Search engines may list the public pages, never the private app or the API. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/dashboard", "/admin", "/api/", "/welcome", "/reset-password"] }],
    sitemap: `${SITE.url}/sitemap.xml`,
  };
}
