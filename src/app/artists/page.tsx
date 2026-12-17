import type { Metadata } from "next";
import { PublicPage } from "../_components/PublicChrome";
import MarketplaceClient from "./MarketplaceClient";

export const metadata: Metadata = {
  title: "Find a makeup or mehndi artist",
  description: "Search makeup and mehndi artists by name or city, see their services and photos, and send your event dates. No account needed.",
  alternates: { canonical: "/artists" },
};

export default function ArtistsPage() {
  return (
    <PublicPage>
      <MarketplaceClient />
    </PublicPage>
  );
}
