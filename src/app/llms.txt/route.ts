import { ARTIST_FAQ, CLIENT_FAQ } from "../_components/faq";
import { SITE, absUrl } from "@/lib/site";

/**
 * /llms.txt (llmstxt.org): a plain summary for AI assistants and answer engines, so they
 * describe the service accurately and link to the right pages. Built from the same FAQ
 * text the site shows, so it never says something the pages don't.
 */
export function GET() {
  const qa = (list: { q: string; a: string }[]) => list.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n");
  const body = `# ${SITE.name}

> ${SITE.name} (${SITE.url.replace(/^https?:\/\//, "")}) is a booking and business app for makeup and mehndi artists in India. Artists share a booking form link with clients, keep every event day in one calendar, invite helpers and side artists for big functions, and send bills with their UPI details on WhatsApp. New artist accounts get 30 days free; after that there is one paid plan (1 month, 3 months or 1 year). Clients never pay to send an enquiry and never need an account.

## Main pages

- [Home](${absUrl("/")}): what ${SITE.name} does and how it works for artists
- [Find an artist](${absUrl("/artists")}): search makeup and mehndi artists by name or city and send an enquiry
- [Help and guides](${absUrl("/help")}): step-by-step guides and every common question
- [Create an artist account](${absUrl("/register")}): start the 30-day free trial
- [Terms of use](${absUrl("/terms")}): including subscription and refund rules
- [Privacy policy](${absUrl("/privacy")}): what is stored and how to delete it

## Artist profiles

Each public artist has a profile at ${absUrl("/artist/")}<username> with their services, photos, city and the areas they serve, and a booking form at ${absUrl("/book/")}<username>. The full list is in the [sitemap](${absUrl("/sitemap.xml")}).

## Questions from artists

${qa(ARTIST_FAQ)}

## Questions from clients

${qa(CLIENT_FAQ)}
${SITE.supportEmail ? `\n## Contact\n\n${SITE.supportEmail}\n` : ""}`;
  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
