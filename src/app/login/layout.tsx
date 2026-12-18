import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";

const title = "Log in";
const description = "Log in to your Shringar Book artist account to see new enquiries, your calendar, bills and reports.";
export const metadata: Metadata = { title, description, ...pageMeta({ title, description, path: "/login" }) };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
