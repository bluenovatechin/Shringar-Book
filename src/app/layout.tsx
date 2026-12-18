import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import TabSlotInit from "./TabSlotInit";
import { IS_INDEXABLE, SITE } from "@/lib/site";
import ConsentManager from "./_components/ConsentManager";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Absolute links (sharing previews, canonical URLs) use the live domain.
  metadataBase: new URL(SITE.url),
  title: { default: SITE.name, template: `%s · ${SITE.name}` },
  description: SITE.tagline,
  applicationName: SITE.name,
  creator: SITE.name,
  publisher: SITE.legalName || SITE.name,
  category: "business",
  // Preview and development copies must never show up in search results.
  robots: IS_INDEXABLE
    ? { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } }
    : { index: false, follow: false },
  // How links look when shared on WhatsApp, Instagram or Facebook (image: app/opengraph-image.tsx).
  openGraph: {
    type: "website",
    siteName: SITE.name,
    locale: "en_IN",
    title: SITE.name,
    description: SITE.tagline,
  },
  twitter: { card: "summary_large_image", title: SITE.name, description: SITE.tagline },
  // Search Console / Bing Webmaster ownership, set on Vercel (DNS verification needs neither).
  verification: {
    ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION } : {}),
    ...(process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION ? { other: { "msvalidate.01": process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION } } : {}),
  },
  // iPhone / iPad "Add to Home Screen": open full-screen like an app.
  // (app/icon.png, app/apple-icon.png and app/manifest.ts are linked automatically.)
  appleWebApp: {
    capable: true,
    title: "Shringar",
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // lets us pad for the notch / home indicator
  themeColor: "#6b0f2b",
  interactiveWidget: "resizes-content", // keyboard pushes content up instead of covering inputs
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en-IN"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <TabSlotInit />
        {children}
        <ConsentManager />
      </body>
    </html>
  );
}
