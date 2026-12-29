"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createDemoData, parseDemoData, type CoachingData } from "./demo-data";

// Only fictional demo data is stored here. This module never calls the application's services.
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
    return () => { window.clearTimeout(timer); window.removeEventListener("storage", synchronize); };
  }, [storageKey, profile]);

  const update = useCallback((change: (previous: CoachingData) => CoachingData) => {
    if (!current.current) return;
    const next = change(current.current);
    current.current = next; setData(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); setPersistent(true); }
    catch { setPersistent(false); }
  }, [storageKey]);

  const reset = useCallback(() => update(() => createDemoData(profile)), [update, profile]);
  return { data, update, reset, persistent };
}
