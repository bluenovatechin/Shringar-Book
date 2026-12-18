import Link from "next/link";
import { PublicPage } from "./PublicChrome";
import { SITE } from "@/lib/site";

/** Shared layout for the privacy policy and terms: readable width, clear headings. */
export default function LegalPage({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  return (
    <PublicPage>
      <article className="mx-auto max-w-3xl px-4 py-12 text-[15px] leading-relaxed text-stone-700 [&_h2]:mt-10 [&_h2]:scroll-mt-24 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-stone-900 [&_li]:mt-1.5 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
        <h1 className="font-serif text-4xl font-semibold tracking-tight text-stone-900">{title}</h1>
        <p className="!mt-2 text-sm text-stone-500">Last updated {SITE.legalUpdated}</p>
        <p className="text-base">{intro}</p>
        {children}
      </article>
    </PublicPage>
  );
}

/** "write to x@y" when a support email is set, else a pointer to the Help page. */
export function ContactLine() {
  return SITE.supportEmail ? (
    <>write to <a href={`mailto:${SITE.supportEmail}`} className="font-semibold text-[#6b0f2b] underline underline-offset-2">{SITE.supportEmail}</a></>
  ) : (
    <>use the contact details on our <Link href="/help" className="font-semibold text-[#6b0f2b] underline underline-offset-2">Help page</Link></>
  );
}
