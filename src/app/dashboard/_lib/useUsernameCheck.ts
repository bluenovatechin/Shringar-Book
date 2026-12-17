"use client";

import { useEffect, useRef, useState } from "react";
import { api, errMsg } from "./ui";

export type UsernameCheck = { state: "idle" | "checking" | "ok" } | { state: "bad"; reason: string };

/** Keeps what a username may contain while it is typed. */
export const cleanUsernameInput = (raw: string) => raw.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 24);

/**
 * Live "is this username free?" check while typing: waits for a short pause,
 * then asks the server, and ignores answers for text that has since changed.
 */
export function useUsernameCheck(current: string, initial = "") {
  const [value, setValueState] = useState(initial);
  const [check, setCheck] = useState<UsernameCheck>({ state: "idle" });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef("");
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function setValue(raw: string) {
    const v = cleanUsernameInput(raw);
    setValueState(v);
    latest.current = v;
    if (timer.current) clearTimeout(timer.current);
    if (!v || v === current) { setCheck({ state: "idle" }); return; }
    if (v.length < 3) { setCheck({ state: "bad", reason: "At least 3 characters" }); return; }
    setCheck({ state: "checking" });
    timer.current = setTimeout(async () => {
      const r = await api<{ available: boolean; reason?: string }>(`/api/auth/username?u=${encodeURIComponent(v)}`);
      if (latest.current !== v) return;
      if (!r.ok) setCheck({ state: "bad", reason: errMsg(r, "Could not check right now") });
      else setCheck(r.data?.available ? { state: "ok" } : { state: "bad", reason: r.data?.reason ?? "Not available" });
    }, 400);
  }

  function reset() {
    if (timer.current) clearTimeout(timer.current);
    latest.current = "";
    setValueState("");
    setCheck({ state: "idle" });
  }

  return { value, setValue, check, reset };
}
