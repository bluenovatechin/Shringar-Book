import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import TabSlotInit from "./TabSlotInit";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Shringar Book",
  description: "Bookings, clients and billing for makeup and mehndi artists",
  applicationName: "Shringar Book",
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
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <TabSlotInit />
        {children}
      </body>
    </html>
  );
}
