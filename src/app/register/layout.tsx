import type { Metadata } from "next";

export const metadata: Metadata = { title: "Create your free artist account", description: "Join free: a booking form link for your clients, one calendar for every function, helpers and bills on WhatsApp.", alternates: { canonical: "/register" } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
