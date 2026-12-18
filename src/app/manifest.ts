import type { MetadataRoute } from "next";

/**
 * Web app manifest — makes Shringar Book installable on phones, tablets and
 * laptops ("Add to Home screen" / "Install app"). Icons live in /public/icons.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/dashboard",
    name: "Shringar Book: Artist Bookings",
    short_name: "Shringar",
    description: "Bookings, clients, helpers and payments for makeup & mehndi artists.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#fdf8f3",
    theme_color: "#6b0f2b",
    categories: ["business", "productivity", "lifestyle"],
    lang: "en-IN",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
