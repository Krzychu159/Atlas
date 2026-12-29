"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/app/components/ui/button";
import { PaymentPagination } from "@/app/components/payments/PaymentPagination";
import { formatMoney } from "@/app/lib/formatters/money";
import { formatDateInputValue } from "@/app/lib/formatters/date";
import { formatVatPaymentDate, vatRateSourceLabel } from "@/app/lib/owner/vat-utils";
import type { VatMonthDetails, VatSale } from "@/app/lib/owner/vat";

const PAGE_SIZE = 25;
const cell = "px-4 py-3 align-top text-sm";

export function VatDetails({ details, onEditRate, onEditExpense }: { details: VatMonthDetails; onEditRate: (sale: VatSale) => void; onEditExpense: (id: number) => void }) {
  const [tab, setTab] = useState<"sales" | "expenses">("sales");
  const [salesPage, setSalesPage] = useState(1);
  const [expensesPage, setExpensesPage] = useState(1);
  const totals = [...details.summary.sales.map(row => ({ ...row, label: "Sprzedaż" })), ...details.summary.refunds.map(row => ({ ...row, label: "Zwroty" }))];

  return <>
    <section className="card-shell min-w-0 overflow-hidden">
      <div className="p-5"><h2 className="text-lg font-semibold">Sprzedaż według stawek</h2><p className="mt-2 text-xs leading-5 text-on-surface-muted">Podsumowanie jest liczone dla całego miesiąca. Suma VAT z pojedynczych wpłat może różnić się o grosze.</p></div>
      {totals.length ? <div className="overflow-x-auto"><table className="w-full text-left">
        <caption className="sr-only">Miesięczne kwoty sprzedaży i zwrotów według stawek VAT</caption>
        <thead className="bg-surface-container-low text-xs text-on-surface-muted"><tr>{["Rodzaj i stawka", "Liczba", "Brutto", "Netto", "VAT"].map(label => <th scope="col" key={label} className="whitespace-nowrap px-4 py-3 font-medium">{label}</th>)}</tr></thead>
        <tbody className="divide-y divide-white/5">{totals.map(row => <tr key={`${row.label}-${row.rate}`}><th scope="row" className={`${cell} whitespace-nowrap font-medium`}>{row.label} · {row.rate}%</th><td className={cell}>{row.count}</td>{[row.gross, row.net, row.vat].map((amount, index) => <td key={index} className={`${cell} whitespace-nowrap tabular-nums`}>{formatMoney(amount)}</td>)}</tr>)}</tbody>
      </table></div> : <p className="px-5 pb-5 text-sm text-on-surface-muted">Brak sprzedaży i zwrotów uwzględnionych w tym miesiącu.</p>}
    </section>

    <section className="card-shell min-w-0 overflow-hidden">
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"><h2 className="text-lg font-semibold">Szczegóły prognozy</h2><div className="flex gap-1 rounded-[var(--radius-lg)] bg-surface-container-low p-1">
        <button type="button" aria-pressed={tab === "sales"} onClick={() => setTab("sales")} className={`min-h-10 rounded-[var(--radius-md)] px-3 text-xs font-semibold ${tab === "sales" ? "bg-primary text-on-primary" : "text-on-surface-muted"}`}>Wpłaty i zwroty ({details.sales.length})</button>
        <button type="button" aria-pressed={tab === "expenses"} onClick={() => setTab("expenses")} className={`min-h-10 rounded-[var(--radius-md)] px-3 text-xs font-semibold ${tab === "expenses" ? "bg-primary text-on-primary" : "text-on-surface-muted"}`}>Wydatki ({details.expenses.length})</button>
      </div></div>
      {tab === "sales" ? details.sales.length ? <>
        <div className="overflow-x-auto"><table className="w-full min-w-[790px] text-left">
          <caption className="sr-only">Wpłaty i zwroty uwzględnione w prognozie VAT</caption>
          <thead className="bg-surface-container-low text-xs text-on-surface-muted"><tr>{["Klient i pakiet", "Data i paragon", "Stawka", "Brutto / netto", "VAT", "Działania"].map(label => <th scope="col" key={label} className="px-4 py-3 font-medium">{label}</th>)}</tr></thead>
          <tbody className="divide-y divide-white/5">{details.sales.slice((salesPage - 1) * PAGE_SIZE, salesPage * PAGE_SIZE).map((sale, index) => <tr key={`${sale.kind}-${sale.paymentId}-${sale.clientPackageId}-${index}`}>
            <th scope="row" className={`${cell} max-w-[240px] font-medium`}><p className="break-words">{sale.clientId ? <Link className="text-primary-light hover:underline" href={`/owner/clients/${sale.clientId}/payments`}>{sale.clientName || "Płatności klienta"}</Link> : sale.clientName || "Wpłata bez klienta"}</p><p className="mt-1 text-xs font-normal text-on-surface-muted">{sale.packageName || "Bez pakietu"}</p>{sale.kind === "Refund" ? <span className="mt-1 inline-block rounded bg-warning/10 px-2 py-0.5 text-xs text-warning-light">Zwrot</span> : null}</th>
            <td className={cell}><p>{formatVatPaymentDate(sale.date)}</p><p className="mt-1 break-all text-xs text-on-surface-muted">{sale.receiptNumber || (sale.kind === "Refund" ? "Zwrot pakietu" : "Brak numeru paragonu")}</p></td>
            <td className={cell}><p className="font-semibold">{sale.rate}%</p><p className="mt-1 max-w-[160px] text-xs text-on-surface-muted">{vatRateSourceLabel(sale.rateSource)}</p></td>
            <td className={`${cell} whitespace-nowrap tabular-nums`}><p>{formatMoney(sale.gross)}</p><p className="mt-1 text-xs text-on-surface-muted">{formatMoney(sale.net)} netto</p></td>
            <td className={`${cell} whitespace-nowrap font-semibold tabular-nums`}>{formatMoney(sale.vat)}</td>
            <td className={cell}>{sale.kind === "Payment" && sale.paymentId ? <Button type="button" size="sm" variant="secondary" onClick={() => onEditRate(sale)} aria-label={`Zmień stawkę VAT wpłaty ${sale.clientName || "klienta"} z ${formatVatPaymentDate(sale.date)}`}>Zmień stawkę</Button> : <span className="text-xs text-on-surface-muted">Stawka wynika z wpłat</span>}</td>
          </tr>)}</tbody>
        </table></div>
        <PaymentPagination page={salesPage} pageSize={PAGE_SIZE} totalItems={details.sales.length} onPageChange={setSalesPage} itemLabel="wpłat i zwrotów" ariaLabel="Strony wpłat i zwrotów VAT" />
      </> : <p className="px-5 pb-5 text-sm text-on-surface-muted">Brak wpłat i zwrotów uwzględnionych w tej prognozie.</p> : details.expenses.length ? <>
        <div className="overflow-x-auto"><table className="w-full min-w-[740px] text-left">
          <caption className="sr-only">Wydatki uwzględnione w prognozie VAT</caption>
          <thead className="bg-surface-container-low text-xs text-on-surface-muted"><tr>{["Kontrahent i dokument", "Data wystawienia", "Stawka", "VAT z faktury", "Do odliczenia", "Działania"].map(label => <th scope="col" key={label} className="px-4 py-3 font-medium">{label}</th>)}</tr></thead>
          <tbody className="divide-y divide-white/5">{details.expenses.slice((expensesPage - 1) * PAGE_SIZE, expensesPage * PAGE_SIZE).map(expense => <tr key={expense.expenseId}>
            <th scope="row" className={`${cell} max-w-[240px] break-words font-medium`}>{expense.vendorName}<p className="mt-1 text-xs font-normal text-on-surface-muted">{expense.invoiceNumber || "Bez numeru dokumentu"}</p></th>
            <td className={cell}>{formatDateInputValue(expense.issueDate)}{expense.deductionMonthOverridden ? <p className="mt-1 max-w-[170px] text-xs text-on-surface-muted">Odliczenie w wybranym miesiącu, innym niż wystawienie</p> : null}</td>
            <td className={cell}>{expense.vatRate == null ? <span className="text-xs text-warning-light">Brak jednej stawki</span> : `${expense.vatRate}%`}</td>
            <td className={`${cell} whitespace-nowrap tabular-nums`}>{formatMoney(expense.vatAmount)}</td>
            <td className={`${cell} whitespace-nowrap tabular-nums`}><p className="font-semibold">{formatMoney(expense.deductibleVat)}</p><p className="mt-1 text-xs text-on-surface-muted">Odliczenie {expense.vatDeductionPercent}%</p></td>
            <td className={cell}><Button type="button" size="sm" variant="secondary" onClick={() => onEditExpense(expense.expenseId)} aria-label={`Edytuj wydatek: ${expense.vendorName}, ${expense.invoiceNumber || "bez numeru"}`}>Edytuj wydatek</Button></td>
          </tr>)}</tbody>
        </table></div>
        <PaymentPagination page={expensesPage} pageSize={PAGE_SIZE} totalItems={details.expenses.length} onPageChange={setExpensesPage} itemLabel="wydatków" ariaLabel="Strony wydatków VAT" />
      </> : <p className="px-5 pb-5 text-sm text-on-surface-muted">Brak wydatków z VAT uwzględnionych w tym miesiącu.</p>}
    </section>
  </>;
}
