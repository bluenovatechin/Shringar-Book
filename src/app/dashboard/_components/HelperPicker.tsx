"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MapPin, Search, X } from "lucide-react";
import { useBackToClose } from "@/lib/backStack";
import { api, errMsg, fieldCls, labelCls } from "../_lib/ui";

export type ArtistSuggestion = {
  username: string; displayName: string; fullName: string; profileImage: string | null; city: string | null;
};

function Avatar({ a, size = "h-10 w-10" }: { a: ArtistSuggestion; size?: string }) {
  return a.profileImage ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={a.profileImage} alt="" className={`${size} shrink-0 rounded-full object-cover`} />
  ) : (
    <span className={`${size} flex shrink-0 items-center justify-center rounded-full bg-[#6b0f2b]/10 text-sm font-bold text-[#6b0f2b]`} aria-hidden>
      {a.displayName[0]?.toUpperCase()}
    </span>
  );
}

/** Second line under a name: the person's own name if the display name is a studio, then the city. */
const subline = (a: ArtistSuggestion) =>
  [`@${a.username}`, a.fullName && a.fullName.toLowerCase() !== a.displayName.toLowerCase() ? a.fullName : null].filter(Boolean).join(" · ");

/**
 * Find another artist to invite: type a name, studio name or username and pick from
 * suggestions (photo, name, @username, city). Reports the chosen username, or "" when cleared.
 */
export default function HelperPicker({ label = "Helper artist", onChange, required }: {
  label?: string; onChange: (username: string) => void; required?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ArtistSuggestion[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [picked, setPicked] = useState<ArtistSuggestion | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef("");
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const id = useId();
  useBackToClose(open, () => setOpen(false));
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  // Close the list when tapping elsewhere.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!boxRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  function type(text: string) {
    setQuery(text);
    setActive(0);
    const q = text.trim().replace(/^@/, "");
    latest.current = q;
    if (timer.current) clearTimeout(timer.current);
    if (q.length < 2) { setResults([]); setState("idle"); setOpen(q.length > 0); return; }
    setOpen(true);
    setState("loading");
    timer.current = setTimeout(async () => {
      const r = await api<{ artists: ArtistSuggestion[] }>(`/api/artists/search?q=${encodeURIComponent(q)}`);
      if (latest.current !== q) return; // a newer search is on its way
      if (!r.ok) { setState("error"); setError(errMsg(r, "Could not search right now")); return; }
      setResults(r.data?.artists ?? []);
      setState("done");
    }, 250);
  }

  function pick(a: ArtistSuggestion) {
    setPicked(a);
    setOpen(false);
    setQuery("");
    setResults([]);
    setState("idle");
    onChange(a.username);
  }

  function clear() {
    setPicked(null);
    onChange("");
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open || results.length === 0) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); pick(results[active]); }
    else if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
  }

  if (picked) {
    return (
      <div className="space-y-1">
        <span className={labelCls}>{label}</span>
        <div className="flex items-center gap-3 rounded-xl border border-[#6b0f2b]/30 bg-[#6b0f2b]/[0.04] p-2.5">
          <Avatar a={picked} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-stone-900">{picked.displayName}</p>
            <p className="truncate text-xs text-stone-500">{subline(picked)}{picked.city ? ` · ${picked.city}` : ""}</p>
          </div>
          <button type="button" onClick={clear} aria-label={`Choose someone other than ${picked.displayName}`}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-stone-500 hover:bg-white hover:text-stone-700">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  const listId = `${id}-list`;
  return (
    <div ref={boxRef} className="relative space-y-1">
      <label htmlFor={`${id}-input`} className={labelCls}>{label}{required ? " *" : ""}</label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500" aria-hidden />
        <input ref={inputRef} id={`${id}-input`} value={query} onChange={(e) => type(e.target.value)} onKeyDown={onKeyDown}
          onFocus={() => { if (query.trim().length >= 2) setOpen(true); }}
          placeholder="Name, studio name or @username" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
          role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={open && results[active] ? `${id}-opt-${active}` : undefined}
          className={`${fieldCls} pl-10`} />
      </div>
      {/* Keeps the form's "required" check, since the real value is the picked username. */}
      {required && <input tabIndex={-1} aria-hidden required value="" onChange={() => {}} onFocus={() => inputRef.current?.focus()} className="pointer-events-none absolute bottom-0 left-4 h-px w-px opacity-0" />}

      {open && (
        <div id={listId} role="listbox" aria-label="Matching artists"
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-80 overflow-y-auto overscroll-contain rounded-xl border border-stone-200 bg-white py-1 shadow-xl">
          {state === "idle" && <p className="px-3.5 py-3 text-sm text-stone-500">Type at least 2 letters…</p>}
          {state === "loading" && results.length === 0 && <p className="px-3.5 py-3 text-sm text-stone-500">Searching…</p>}
          {state === "error" && <p className="px-3.5 py-3 text-sm text-red-600">{error}</p>}
          {state === "done" && results.length === 0 && (
            <p className="px-3.5 py-3 text-sm text-stone-500">No artist found for “{query.trim()}”. Check the spelling, or ask them for their username.</p>
          )}
          {results.map((a, i) => (
            <div key={a.username} id={`${id}-opt-${i}`} role="option" aria-selected={i === active}
              onPointerEnter={() => setActive(i)} onClick={() => pick(a)}
              className={`flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2 ${i === active ? "bg-[#6b0f2b]/[0.06]" : ""}`}>
              <Avatar a={a} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-stone-900">{a.displayName}</p>
                <p className="truncate text-xs text-stone-500">{subline(a)}</p>
              </div>
              {a.city && <span className="hidden shrink-0 items-center gap-1 text-xs text-stone-500 min-[380px]:flex"><MapPin className="h-3 w-3" />{a.city}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
