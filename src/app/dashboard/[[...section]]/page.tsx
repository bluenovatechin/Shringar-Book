import type { Metadata } from "next";
import DashboardApp from "../DashboardApp";

// Private screens: never listed by search engines.
export const metadata: Metadata = { title: "My dashboard", robots: { index: false, follow: false } };

/**
 * Every dashboard screen: /dashboard, /dashboard/calendar, /dashboard/clients …
 * One route, so moving between screens never reloads the app. See lib/appPaths.ts.
 */
export default function DashboardPage() {
  return <DashboardApp />;
}
