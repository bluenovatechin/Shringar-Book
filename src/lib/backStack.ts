"use client";

import { useEffect, useRef } from "react";

/**
 * Makes the phone's back button (and the browser's) work inside the app.
 *
 * The dashboard changes sections and opens sheets without changing page, so by
 * default "back" leaves the site. Here every open sheet/modal/sub-view and every
 * section change adds a history entry; back then closes the top sheet, or returns
 * to the previous section, before it ever leaves the app.
 *
 * Entries are added with history.pushState, which Next.js supports (it copies its
 * own router state into the entry, so its router ignores these back steps).
 */

type Layer = { id: number; close: () => void; alive: boolean };

const layers: Layer[] = [];
let seq = 0;
/** Back steps we triggered ourselves (closing a layer from its own button). */
let ownBacks = 0;
/** Pushes asked for while one of our own back steps is still in flight. */
const afterOwnBack: (() => void)[] = [];
let sectionHandler: ((state: unknown) => void) | null = null;
let listening = false;

function onPop(e: PopStateEvent) {
  if (ownBacks > 0) {
    ownBacks--;
    if (ownBacks === 0) afterOwnBack.splice(0).forEach((fn) => fn());
    return;
  }
  const top = layers.pop();
  if (top) {
    top.close();
    // Closing was refused (e.g. "discard unsaved changes?" → Cancel): keep it, and its back step.
    setTimeout(() => {
      if (top.alive && !layers.includes(top)) {
        layers.push(top);
        window.history.pushState({ bmaLayer: top.id }, "");
      }
    }, 0);
    return;
  }
  sectionHandler?.(e.state);
}

function listen() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("popstate", onPop);
}

/** Run now, or right after our own pending back step lands (so the new entry isn't the one undone). */
function whenSettled(fn: () => void) {
  if (ownBacks > 0) afterOwnBack.push(fn);
  else fn();
}

/**
 * While `open`, the back button calls `onClose` instead of leaving the page.
 * Use for sheets, modals, menus and "detail" sub-views.
 */
export function useBackToClose(open: boolean, onClose: () => void) {
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });

  useEffect(() => {
    if (!open) return;
    listen();
    const layer: Layer = { id: ++seq, close: () => closeRef.current(), alive: true };
    layers.push(layer);
    whenSettled(() => window.history.pushState({ bmaLayer: layer.id }, ""));
    return () => {
      layer.alive = false;
      const i = layers.indexOf(layer);
      if (i === -1) return; // closed by the back button: its entry is already gone
      layers.splice(i, 1);
      // Closed from inside (X, Save, Cancel): remove its back step too, if it's the latest one.
      if ((window.history.state as { bmaLayer?: number } | null)?.bmaLayer === layer.id) {
        ownBacks++;
        window.history.back();
      }
    };
  }, [open]);
}

/** Add a back step for a new section of a single-page screen (dashboard tabs, setup steps). */
export function pushSection(state: Record<string, unknown>, url?: string) {
  listen();
  whenSettled(() => window.history.pushState(state, "", url));
}

/** Called with the history state when back/forward lands on a section entry (no sheet open). */
export function onSectionChange(handler: ((state: unknown) => void) | null) {
  listen();
  sectionHandler = handler;
}
