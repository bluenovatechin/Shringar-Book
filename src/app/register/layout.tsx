import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";

const title = "Create your artist account: 30 days free";
const description = "Start a 30-day free trial with every feature: a booking form link for your clients, one calendar for every function, helpers and bills on WhatsApp. No payment details needed.";
export const metadata: Metadata = { title, description, ...pageMeta({ title, description, path: "/register" }) };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
