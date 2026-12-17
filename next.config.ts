import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Shown at the bottom of the More screen, e.g. "v0.1.0 · 3f2a9c1", to tell which build someone is on.
  env: {
    NEXT_PUBLIC_APP_VERSION: [process.env.npm_package_version, process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7)].filter(Boolean).join(" · "),
  },
  partialPrefetching: true,
  async headers() {
    return [
      {
        // Basic protection for every page.
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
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
