"use client";

import { useEffect, useRef, useState } from "react";
import { api, errMsg } from "./ui";

export type UsernameCheck =
  | { state: "idle" | "checking" | "ok" }
  | { state: "bad"; reason: string };

/** Keeps what a username may contain while it is typed. */
export const cleanUsernameInput = (raw: string) => raw.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 24);

/**
 * Live "is this username free?" check while typing: waits for a short pause,
 * then asks the server, and ignores answers for text that has since changed.
 * Also returns Instagram-style available `suggestions` when taken/invalid or
 * based on `fullName`.
 */
export function useUsernameCheck(
  current: string,
  initial = "",
  opts?: { publicCheck?: boolean; fullName?: string },
) {
  const publicCheck = !!opts?.publicCheck;
  const fullName = opts?.fullName ?? "";

  const [value, setValueState] = useState(initial);
  const [check, setCheck] = useState<UsernameCheck>({ state: "idle" });
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [hadInvalidChars, setHadInvalidChars] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef("");

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  async function queryServer(u: string, nameHint: string) {
    const url = `/api/auth/username?u=${encodeURIComponent(u)}${nameHint ? `&name=${encodeURIComponent(nameHint)}` : ""}`;
    if (publicCheck) {
      try {
        const res = await fetch(url);
        const data = await res.json().catch(() => null);
        return { ok: res.ok, data: data as { available?: boolean; reason?: string; suggestions?: string[]; error?: string } | null };
      } catch {
        return { ok: false, data: null };
      }
    }
    return api<{ available: boolean; reason?: string; suggestions?: string[] }>(url);
  }

  // Suggest handles automatically from Full Name while the username field is still empty.
  useEffect(() => {
    if (value || !fullName.trim() || fullName.trim().length < 2) return;
    const t = setTimeout(async () => {
      const r = await queryServer("", fullName.trim());
      if (latest.current !== "") return;
      if (r.ok && r.data?.suggestions) setSuggestions(r.data.suggestions);
    }, 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullName, value]);

  function setValue(raw: string) {
    const lowered = raw.toLowerCase();
    const v = cleanUsernameInput(lowered);
    setHadInvalidChars(lowered !== v);
    setValueState(v);
    latest.current = v;
    if (timer.current) clearTimeout(timer.current);
    if (!v || v === current) {
      setCheck({ state: "idle" });
      if (!v && !fullName.trim()) setSuggestions([]);
      return;
    }
    if (v.length < 3) {
      setCheck({ state: "bad", reason: "At least 3 characters" });
      return;
    }
    setCheck({ state: "checking" });
    timer.current = setTimeout(async () => {
      const r = await queryServer(v, fullName.trim());
      if (latest.current !== v) return;
      if (!r.ok) {
        setCheck({ state: "bad", reason: r.data?.error || (publicCheck ? "Could not check right now" : errMsg(r as Parameters<typeof errMsg>[0], "Could not check right now")) });
        return;
      }
      if (r.data?.available) {
        setCheck({ state: "ok" });
        setSuggestions([]);
      } else {
        setCheck({ state: "bad", reason: r.data?.reason ?? "That username is already taken" });
        setSuggestions(r.data?.suggestions ?? []);
      }
    }, 350);
  }

  function reset() {
    if (timer.current) clearTimeout(timer.current);
    latest.current = "";
    setValueState("");
    setCheck({ state: "idle" });
    setSuggestions([]);
    setHadInvalidChars(false);
  }

  return { value, setValue, check, suggestions, hadInvalidChars, reset };
}
