"use client";

import { type ButtonHTMLAttributes, type ReactNode, useId } from "react";
import { ModalHeader, ModalOverlay } from "@/app/components/ui/modal";
import { toast as appToast } from "sonner";
import s from "./coaching.module.css";

export const coachingToast = {
  success: (message: string) => appToast.success(message, { id: "coaching-demo-feedback", duration: 3000 }),
  info: (message: string) => appToast.info(message, { id: "coaching-demo-feedback", duration: 3000 }),
  error: (message: string) => appToast.error(message, { id: "coaching-demo-feedback", duration: 4000 }),
};

export function Action({ children, primary, danger, soft, className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean; danger?: boolean; soft?: boolean }) {
  return <button type="button" className={`${s.button} ${primary ? s.primary : danger ? s.danger : soft ? s.soft : ""} ${className}`} {...props}>{children}</button>;
}
export function Field({ label, children, className = "", hint }: { label: string; children: ReactNode; className?: string; hint?: string }) {
  const id = useId();
  return <div className={`${s.field} ${className}`}><div id={id} className={s.label}>{label}</div><div role="group" aria-labelledby={id}>{children}</div>{hint ? <p className={`${s.muted} ${s.small}`} style={{ marginTop: 6 }}>{hint}</p> : null}</div>;
}
export function Dialog({ title, description, children, footer, onClose, wide }: { title: string; description?: string; children: ReactNode; footer?: ReactNode; onClose: () => void; wide?: boolean }) {
  return <ModalOverlay onClose={onClose}><section className={`${s.modal} ${wide ? s.modalWide : ""}`}><div className={s.modalHeader}><ModalHeader title={title} description={description} onClose={onClose} /></div><div className={`${s.modalBody} ${s.workspace}`}>{children}</div>{footer ? <div className={`${s.modalFooter} ${s.workspace}`}>{footer}</div> : null}</section></ModalOverlay>;
}
export function EmptyState({ children, icon }: { children: ReactNode; icon?: ReactNode }) { return <div className={s.empty}>{icon}{children}</div>; }

export function LineChart({ points, label, suffix = "" }: { points: { label: string; value: number }[]; label: string; suffix?: string }) {
  if (!points.length) return <EmptyState>Dodaj pierwszy wynik, aby zobaczyć wykres.</EmptyState>;
  const min = Math.min(...points.map(point => point.value));
  const max = Math.max(...points.map(point => point.value));
  const pad = Math.max((max - min) * .3, max * .015, 1);
  const low = Math.max(0, min - pad), high = max + pad;
  const coords = points.map((point, index) => ({ ...point, x: points.length === 1 ? 300 : 40 + index * 520 / (points.length - 1), y: 145 - ((point.value - low) / (high - low)) * 112 }));
  const path = coords.map((point, index) => `${index ? "L" : "M"}${point.x},${point.y}`).join(" ");
  return <svg className={s.chart} viewBox="0 0 600 190" role="img" aria-label={`${label}: ${points.map(point => `${point.label}: ${point.value}${suffix}`).join(", ")}`}>
    {[0, 1, 2].map(index => <g key={index}><line x1="40" x2="560" y1={33 + index * 56} y2={33 + index * 56} stroke="currentColor" opacity=".055" /><text x="4" y={37 + index * 56}>{(high - (high - low) * index / 2).toLocaleString("pl-PL", { maximumFractionDigits: 1 })}</text></g>)}
    {coords.length > 1 ? <path d={`${path} L${coords.at(-1)!.x},150 L${coords[0].x},150 Z`} fill="var(--color-primary-light)" opacity=".045" /> : null}
    <path d={path} stroke="var(--color-primary-light)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" fill="none" />
    {coords.map((point, index) => <g key={`${point.label}-${index}`}><circle cx={point.x} cy={point.y} r="4" fill="var(--color-surface-container-low)" stroke="var(--color-primary-light)" strokeWidth="2" /><text x={point.x} y={point.y - 12} textAnchor="middle" style={{ fill: "var(--color-on-surface-variant)", fontSize: 11 }}>{point.value.toLocaleString("pl-PL")}{suffix}</text>{(points.length <= 6 || index === 0 || index === points.length - 1 || index % Math.ceil(points.length / 5) === 0) ? <text x={point.x} y="177" textAnchor="middle">{point.label}</text> : null}</g>)}
  </svg>;
}
