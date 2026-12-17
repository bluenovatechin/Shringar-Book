import type { Metadata } from "next";
import AdminApp from "../AdminApp";

// Private screens: never listed by search engines.
export const metadata: Metadata = { title: "Admin panel", robots: { index: false, follow: false } };

/**
 * Every admin tab: /admin, /admin/artists, /admin/settings …
 * One route, so moving between tabs never reloads the panel. See lib/appPaths.ts.
 */
export default function AdminPage() {
  return <AdminApp />;
}
