import { formatMoney } from "@/app/lib/formatters/money";
import { formatMonthValue } from "@/app/lib/formatters/month";
import type { VatMonth } from "@/app/lib/owner/vat";

export function VatHistory({ months, selectedMonth, onSelect }: { months: VatMonth[]; selectedMonth: string; onSelect: (month: string) => void }) {
  return <section className="card-shell min-w-0 overflow-hidden"><div className="p-5"><h2 className="text-lg font-semibold">Przegląd miesięcy</h2><p className="mt-2 text-xs leading-5 text-on-surface-muted">Ostatnie 12 miesięcy, łącznie z wybranym miesiącem: {formatMonthValue(selectedMonth).toLocaleLowerCase("pl-PL")}. Wybierz miesiąc, aby zobaczyć szczegóły. Nadwyżki uwzględniają także wcześniejsze rozliczenia firmy.</p></div>
    {months.length ? <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm"><caption className="sr-only">Historia prognozy VAT wybranej firmy</caption><thead className="bg-surface-container-low text-xs text-on-surface-muted"><tr>{["Miesiąc", "VAT ze sprzedaży", "Do odliczenia", "Do zapłaty", "Do przeniesienia"].map(label => <th scope="col" key={label} className="px-4 py-3 font-medium">{label}</th>)}</tr></thead>
      <tbody className="divide-y divide-white/5">{[...months].sort((a, b) => b.month.localeCompare(a.month)).map(month => {
        const warnings = month.warnings;
        const incomplete = warnings.paymentsWithoutReceiptCount > 0 || warnings.nonPlnItemsCount > 0;
        return <tr key={month.month} className={month.month === selectedMonth ? "bg-primary/5" : undefined}><th scope="row" className="px-4 py-3 text-left font-medium"><button type="button" aria-current={month.month === selectedMonth ? "date" : undefined} onClick={() => onSelect(month.month)} className="min-h-10 text-left font-semibold text-primary-light hover:underline">{formatMonthValue(month.month)}</button>{incomplete ? <p className="text-xs text-warning-light">Niepełne dane</p> : month.isPartialMonth ? <p className="text-xs text-on-surface-muted">Miesiąc trwa</p> : null}</th>
          {month.isVatPayer ? [month.outputVat, month.deductibleInputVat, month.vatPayable, month.carryForwardOut].map((amount, index) => <td key={index} className="whitespace-nowrap px-4 py-3 tabular-nums">{formatMoney(amount)}</td>) : <td colSpan={4} className="px-4 py-3 text-xs text-on-surface-muted">Firma nie rozlicza VAT w tym miesiącu</td>}
        </tr>;
      })}</tbody></table></div> : <p className="px-5 pb-5 text-sm text-on-surface-muted">Brak miesięcy do wyświetlenia.</p>}
  </section>;
}
