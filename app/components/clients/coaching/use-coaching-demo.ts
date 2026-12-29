"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createDemoData, parseDemoData, type CoachingData } from "./demo-data";

// Exercise results and plans stay local. Visit references come from the read-only calendar adapters.
export function useCoachingDemo(storageKey: string, profile: string) {
  const [data, setData] = useState<CoachingData | null>(null);
  const [persistent, setPersistent] = useState(true);
  const current = useRef<CoachingData | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      let restored: CoachingData | null = null;
      try { restored = parseDemoData(localStorage.getItem(storageKey)); } catch { setPersistent(false); }
      current.current = restored ?? createDemoData(profile);
      setData(current.current);
    }, 0);
    const synchronize = (event: StorageEvent) => {
      if (event.key !== storageKey) return;
      const restored = parseDemoData(event.newValue);
      if (restored) { current.current = restored; setData(restored); }
    };
    window.addEventListener("storage", synchronize);
    const sameTab = (event: Event) => {
      const detail = (event as CustomEvent<{ key: string; data: CoachingData }>).detail;
      if (detail.key === storageKey) { current.current = detail.data; setData(detail.data); }
    };
    window.addEventListener("atlas-coaching-change", sameTab);
    return () => { window.clearTimeout(timer); window.removeEventListener("storage", synchronize); window.removeEventListener("atlas-coaching-change", sameTab); };
  }, [storageKey, profile]);

  const update = useCallback((change: (previous: CoachingData) => CoachingData) => {
    if (!current.current) return;
    const next = change(current.current);
    current.current = next; setData(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); setPersistent(true); }
    catch { setPersistent(false); }
    window.dispatchEvent(new CustomEvent("atlas-coaching-change", { detail: { key: storageKey, data: next } }));
  }, [storageKey]);

  const reset = useCallback(() => update(() => createDemoData(profile)), [update, profile]);
  return { data, update, reset, persistent };
}
