"use client";

import { useEffect } from "react";
import { getTabSlot } from "@/lib/session";

/**
 * Registers this tab's login slot on every page, so a duplicated tab can
 * detect that the slot is already in use and move to its own slot.
 */
export default function TabSlotInit() {
  useEffect(() => {
    void getTabSlot();
  }, []);
  return null;
}
