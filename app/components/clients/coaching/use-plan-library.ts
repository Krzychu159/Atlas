"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createDemoData, parseDemoData, type PlanTemplate } from "./demo-data";

function seed(): PlanTemplate[] {
  return [
    { id: "full-body", name: "Całe ciało · A / B", description: "2 spotkania w tygodniu · siła i regularność", routines: createDemoData().plan.routines },
    { id: "return", name: "Spokojny powrót", description: "Kontrola ruchu i stopniowy powrót do aktywności", routines: createDemoData("mobility").plan.routines.slice(0, 1) },
    { id: "conditioning", name: "Siła i kondycja", description: "Trening siłowy z krótką częścią kondycyjną", routines: createDemoData("conditioning").plan.routines.slice(0, 1) },
  ];
}
function parse(raw: string | null): PlanTemplate[] | null {
  if (!raw) return null;
  try {
    const items = JSON.parse(raw) as PlanTemplate[];
    if (!Array.isArray(items) || !items.every(item => item && typeof item.id === "string" && typeof item.name === "string" && Array.isArray(item.routines) && item.routines.length && parseDemoData(JSON.stringify({ ...createDemoData(), templates: item.routines })))) return null;
    return items;
  } catch { return null; }
}
export function usePlanLibrary(organization: string) {
  const key = `atlas:coaching-library:v1:${organization}`;
  const [items, setItems] = useState<PlanTemplate[]>([]);
  const current = useRef<PlanTemplate[]>([]);
  useEffect(() => {
    const apply = (next: PlanTemplate[]) => { current.current = next; setItems(next); };
    const timer = window.setTimeout(() => { try { apply(parse(localStorage.getItem(key)) ?? seed()); } catch { apply(seed()); } }, 0);
    const sync = (event: StorageEvent) => { if (event.key === key) apply(parse(event.newValue) ?? seed()); };
    const local = (event: Event) => { const detail = (event as CustomEvent<{ key: string; items: PlanTemplate[] }>).detail; if (detail.key === key) apply(detail.items); };
    window.addEventListener("storage", sync); window.addEventListener("atlas-plan-library", local);
    return () => { window.clearTimeout(timer); window.removeEventListener("storage", sync); window.removeEventListener("atlas-plan-library", local); };
  }, [key]);
  const save = useCallback((item: PlanTemplate) => {
    const next = current.current.some(previous => previous.id === item.id) ? current.current.map(previous => previous.id === item.id ? item : previous) : [...current.current, item];
    current.current = next; setItems(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* The example remains usable for this visit. */ }
    window.dispatchEvent(new CustomEvent("atlas-plan-library", { detail: { key, items: next } }));
  }, [key]);
  return { items, save };
}
