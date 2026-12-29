import { Info } from "lucide-react";

export function VatForecastNotice() {
  return <aside role="note" className="flex gap-3 rounded-[var(--radius-xl)] border border-primary-light/15 bg-primary/5 p-4 text-sm leading-6 text-on-surface-variant">
    <Info size={19} className="mt-0.5 shrink-0 text-primary-light" aria-hidden="true" />
    <p><strong className="text-on-surface">To prognoza VAT.</strong> Pomaga zaplanować środki na podatek. Ostateczną kwotę i rozliczenie JPK_V7M potwierdź z księgową. Zmiany wpłat, paragonów i wydatków mogą zmienić także prognozy wcześniejszych miesięcy.</p>
  </aside>;
}
