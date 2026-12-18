import type { Metadata } from "next";
import { PublicPage } from "../_components/PublicChrome";
import MarketplaceClient from "./MarketplaceClient";
import { SITE, absUrl } from "@/lib/site";
import { WEBSITE_ID, breadcrumbs, graph } from "@/lib/structuredData";
import { pageMeta } from "@/lib/seo";

const title = "Find Makeup and Mehndi Artists by City";
const description = "Find makeup and mehndi artists by name or city. See their services, photos and the areas they cover, then send your event dates. No account or fee needed.";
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
