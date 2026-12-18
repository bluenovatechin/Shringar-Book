import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";
/** Google Analytics 4 is allowed only when it is set up (and it still waits for consent). */
const ga = (process.env.NEXT_PUBLIC_GA_ID || "").trim() !== "";
const gaScript = ga ? " https://www.googletagmanager.com" : "";
const gaConnect = ga ? " https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com" : "";
const gaImg = ga ? " https://*.google-analytics.com https://*.googletagmanager.com" : "";

/**
 * Content-Security-Policy: the browser only runs scripts, loads images and sends
 * forms to this site. Blocks scripts injected from other sites, the page being shown
 * inside another site, and plugins. 'unsafe-inline' is needed by Next.js on cached
 * (prerendered) pages; see node_modules/next/dist/docs/app/guides/content-security-policy.md.
 * Development also needs 'unsafe-eval' and the hot-reload websocket.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}${gaScript}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' blob: data:${gaImg}`,
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws: wss:" : ""}${gaConnect}`,
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const nextConfig: NextConfig = {
  // Don't advertise the framework in every response.
  poweredByHeader: false,
  /* config options here */
  cacheComponents: true,
  // Shown at the bottom of the More screen, e.g. "v0.1.0 · 3f2a9c1", to tell which build someone is on.
  env: {
    NEXT_PUBLIC_APP_VERSION: [process.env.npm_package_version, process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7)].filter(Boolean).join(" · "),
  },
  partialPrefetching: true,
  /**
   * One address for everyone: www and the production *.vercel.app copy send visitors to
   * https://shringarbook.com with a permanent redirect (keeps search ranking on one domain).
   * Preview deployments (VERCEL_ENV=preview) stay reachable for testing. /api is left alone
   * so the daily cron job and any callbacks keep working on whichever host calls them.
   */
  async redirects() {
    const toLive = (host: string) => [
      { source: "/", has: [{ type: "host" as const, value: host }], destination: "https://shringarbook.com/", permanent: true },
      { source: "/:path((?!api/|_next/).+)", has: [{ type: "host" as const, value: host }], destination: "https://shringarbook.com/:path", permanent: true },
    ];
    return [
      ...toLive("www.shringarbook.com"),
      // Only once the domain is connected and NEXT_PUBLIC_APP_URL points at it, so the site
      // never redirects visitors to an address that doesn't work yet.
      ...(process.env.VERCEL_ENV === "production" && process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "") === "https://shringarbook.com"
        ? toLive("(?<project>.+)\\.vercel\\.app")
        : []),
    ];
  },
  async headers() {
    return [
      {
        // Basic protection for every page.
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          // HTTPS only, for two years, on this domain and its subdomains.
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // The app never needs these, so no page (or injected script) can ask for them.
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
          // Pages opened from here can't reach back into this tab (the support view opens a new tab).
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          { key: "X-DNS-Prefetch-Control", value: "on" },
        ],
      },
      {
        // The service worker must always be fetched fresh, so updates reach phones.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
