import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";

const title = "Artist Login: Bookings, Calendar and Bills";
const description = "Log in to your Shringar Book artist account to see new enquiries, every event day in your calendar, bills, payments and your profit reports in one place.";
export const metadata: Metadata = { title, description, ...pageMeta({ title, description, path: "/login" }) };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
