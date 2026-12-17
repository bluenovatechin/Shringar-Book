import type { Faq } from "./faq";

/** Questions that open in place (no script needed, works with the keyboard). */
export default function FaqList({ items }: { items: Faq[] }) {
  return (
    <div className="mt-6 divide-y divide-stone-200 border-y border-stone-200">
      {items.map((f) => (
        <details key={f.q} className="group">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-base font-semibold text-stone-900 [&::-webkit-details-marker]:hidden">
            {f.q}
            <span aria-hidden className="text-xl leading-none text-[#6b0f2b] transition group-open:rotate-45">+</span>
          </summary>
          <p className="pb-4 text-sm leading-relaxed text-stone-700">{f.a}</p>
        </details>
      ))}
    </div>
  );
}
