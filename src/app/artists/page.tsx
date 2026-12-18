import type { Metadata } from "next";
import { PublicPage } from "../_components/PublicChrome";
import MarketplaceClient from "./MarketplaceClient";
import { SITE, absUrl } from "@/lib/site";
import { WEBSITE_ID, breadcrumbs, graph } from "@/lib/structuredData";
import { pageMeta } from "@/lib/seo";

const title = "Find a makeup or mehndi artist";
const description = "Search makeup and mehndi artists by name or city, see their services and photos, and send your event dates. No account needed.";
export const metadata: Metadata = { title, description, ...pageMeta({ title, description, path: "/artists" }) };

export default function ArtistsPage() {
  return (
    <PublicPage>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: graph(
        { "@type": "CollectionPage", "@id": absUrl("/artists"), url: absUrl("/artists"), name: "Find a makeup or mehndi artist", isPartOf: { "@id": WEBSITE_ID } },
        breadcrumbs([{ name: SITE.name, path: "/" }, { name: "Find an artist", path: "/artists" }]),
      ) }} />
      <MarketplaceClient />
    </PublicPage>
  );
}
