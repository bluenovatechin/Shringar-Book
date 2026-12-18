import type { MetadataRoute } from "next";
import { IS_INDEXABLE, SITE } from "@/lib/site";

/** Private screens, the API and one-time links never belong in search results. */
const PRIVATE = ["/dashboard", "/admin", "/api/", "/welcome", "/reset-password"];
/** Artist photos are served from the API; search engines may show them with the profile. */
const PUBLIC_API = ["/api/photos/"];

/**
 * AI answer engines (ChatGPT, Claude, Perplexity, Gemini, Copilot…) are welcome on the
 * public pages, so they can answer questions about the service accurately. They get the
 * same rules as everyone else; naming them makes that choice explicit.
 */
const AI_CRAWLERS = [
  "GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User",
  "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended", "bingbot", "CCBot",
];

export default function robots(): MetadataRoute.Robots {
  // Preview and development copies: keep every crawler out.
  if (!IS_INDEXABLE) return { rules: [{ userAgent: "*", disallow: "/" }] };
  return {
    rules: [
      { userAgent: "*", allow: ["/", ...PUBLIC_API], disallow: PRIVATE },
      { userAgent: AI_CRAWLERS, allow: ["/", ...PUBLIC_API], disallow: PRIVATE },
    ],
    sitemap: `${SITE.url}/sitemap.xml`,
    host: SITE.url,
  };
}
