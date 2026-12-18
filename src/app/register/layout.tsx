import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";

const title = "Create Your Artist Account: 30 Days Free";
const description = "Start a 30-day free trial with every feature: a booking form link for clients, one calendar for every function, helpers and bills on WhatsApp. No card needed.";
export const metadata: Metadata = { title, description, ...pageMeta({ title, description, path: "/register" }) };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
