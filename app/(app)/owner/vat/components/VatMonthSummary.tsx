import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { formatMoney } from "@/app/lib/formatters/money";
import { formatDateInputValue } from "@/app/lib/formatters/date";
import { formatMonthValue } from "@/app/lib/formatters/month";
import type { VatMonth, VatWarnings } from "@/app/lib/owner/vat";

export function VatMonthSummary({ month }: { month: VatMonth }) {
  const cards = [
    { label: "Przewidywany VAT do zapłaty", value: month.vatPayable, help: `Termin: ${formatDateInputValue(month.paymentDueDate) || "nie podano"} · kwota w pełnych złotych`, highlight: true },
    { label: "VAT do przeniesienia", value: month.carryForwardOut, help: "Nadwyżka na kolejny miesiąc" },
    { label: "VAT ze sprzedaży", value: month.outputVat, help: "Po uwzględnieniu zwrotów" },
    { label: "VAT do odliczenia", value: month.deductibleInputVat, help: `Wydatki: ${month.inputExpenseCount} · VAT z faktur: ${formatMoney(month.inputVat)}` },
    { label: "Nadwyżka z poprzedniego miesiąca", value: month.carryForwardIn, help: "Pomniejsza VAT do zapłaty" },
    { label: "Wynik przed zaokrągleniem", value: month.balance, help: "Sprzedaż − odliczenie − nadwyżka" },
  ];
  return <section aria-label={`Podsumowanie VAT: ${formatMonthValue(month.month)}`}>
    <div className="mb-4 flex flex-wrap items-center gap-2"><h2 className="mr-2 text-lg font-semibold">{formatMonthValue(month.month)}</h2><span className="rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary-light">Prognoza</span>{month.isPartialMonth ? <span className="rounded-full bg-warning/10 px-3 py-1 text-xs text-warning-light">Miesiąc trwa — kwoty mogą się zmienić</span> : null}</div>
    <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">{cards.map(card => <article key={card.label} className={`min-w-0 rounded-[var(--radius-xl)] border p-5 ${card.highlight ? "border-primary-light/25 bg-primary/10" : "border-white/5 bg-surface-container"}`}>
      <p className="text-xs leading-5 text-on-surface-muted">{card.label}</p><p className={`mt-3 break-words text-2xl font-semibold tabular-nums ${card.highlight ? "text-primary-light" : "text-on-surface"}`}>{formatMoney(card.value)}</p><p className="mt-2 text-xs leading-5 text-on-surface-muted">{card.help}</p>
    </article>)}</div>
    <VatMonthWarnings warnings={month.warnings} month={month.month} />
  </section>;
}

export function VatMonthWarnings({ warnings, month }: { warnings: VatWarnings; month: string }) {
  if (!warnings.paymentsWithoutReceiptCount && !warnings.expensesWithVatWithoutRateCount && !warnings.nonPlnItemsCount) return null;
  const incomplete = warnings.paymentsWithoutReceiptCount > 0 || warnings.nonPlnItemsCount > 0;
  return <aside role="note" className="mt-4 rounded-[var(--radius-xl)] border border-warning/20 bg-warning/5 p-4">
    <div className="flex items-center gap-2 text-sm font-semibold text-warning-light"><TriangleAlert size={18} aria-hidden="true" />{incomplete ? "Prognoza nie obejmuje wszystkich pozycji" : "Sprawdź dane wydatków"}</div>
    <ul className="mt-3 space-y-3 text-sm leading-6 text-on-surface-variant">
      {warnings.paymentsWithoutReceiptCount > 0 ? <li>Wpłaty bez wystawionego paragonu: <strong>{warnings.paymentsWithoutReceiptCount}</strong>, razem <strong>{formatMoney(warnings.paymentsWithoutReceiptGross)}</strong>. Nie są uwzględnione w prognozie. Kwota podatku może być wyższa. <Link className="font-semibold text-primary-light underline underline-offset-4" href={`/owner/payments?month=${month}&hasReceipt=false&status=2`}>Sprawdź wpłaty bez paragonu</Link><p className="text-xs text-on-surface-muted">Lista płatności może obejmować inne firmy. Sprawdź firmę przy każdej wpłacie i wybraną lokalizację.</p></li> : null}
      {warnings.expensesWithVatWithoutRateCount > 0 ? <li>Wydatki z kwotą VAT, ale bez wskazanej stawki: <strong>{warnings.expensesWithVatWithoutRateCount}</strong>. Ich VAT jest uwzględniony w odliczeniu. Sprawdź faktury w szczegółach poniżej.</li> : null}
      {warnings.nonPlnItemsCount > 0 ? <li>Pozycje w walutach innych niż PLN: <strong>{warnings.nonPlnItemsCount}</strong>. Są pominięte — uzgodnij ich rozliczenie z księgową.</li> : null}
    </ul>
  </aside>;
}
