import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import TabSlotInit from "./TabSlotInit";
import { SITE } from "@/lib/site";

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
  description: "Bookings, helpers and bills for makeup and mehndi artists",
  applicationName: SITE.name,
  // How links look when shared on WhatsApp, Instagram or Facebook.
  openGraph: {
    type: "website",
    siteName: SITE.name,
    locale: "en_IN",
    title: SITE.name,
    description: "Bookings, helpers and bills for makeup and mehndi artists",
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
      </body>
    </html>
  );
}
