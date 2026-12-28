import { AlertCircle, Check, ChevronRight } from "lucide-react";
import { formatMoney } from "@/app/lib/formatters/money";
import { getExpenseCurrencyTotals, getExpenseReportIssues, groupExpenseReportItems, type ExpenseMonthlyReport } from "@/app/lib/owner/expense-report";
import { expenseCountLabel, expenseDocumentCountLabel } from "@/app/lib/owner/expense-documents";
import { formatExpenseDate, getDictionaryLabel, type DictionaryOption } from "../expense-config";

type Props = {
  report: ExpenseMonthlyReport;
  categories: DictionaryOption[];
  editingExpenseId: number | null;
  onEditExpense: (id: number) => void;
};

function amountLabel(amount: number, currency: string | null) {
  return currency ? formatMoney(amount, currency)
    : `${new Intl.NumberFormat("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount)} · brak waluty`;
}

export default function ExpenseReportSummary({ report, categories, editingExpenseId, onEditExpense }: Props) {
  const expenses = report.expenses ?? [];
  const totals = getExpenseCurrencyTotals(expenses);
  const issues = getExpenseReportIssues(report);
  const groups = [
    { title: "Brak dokumentów do PDF", items: issues.filter(item => item.missingDocuments) },
    { title: "Brak faktury w PDF", items: issues.filter(item => !item.missingDocuments && item.missingInvoice) },
    { title: "Nie wszystkie pliki trafią do PDF", items: issues.filter(item => !item.missingDocuments && !item.missingInvoice) },
  ].filter(group => group.items.length);
  const multipleCurrencies = totals.length > 1 || (report.currencies?.length ?? 0) > 1;

  if (!report.expenseCount) return <div className="py-10 text-center">
    <p className="text-sm font-semibold">Brak wydatków w zestawieniu</p>
    <p className="mt-1 text-xs text-on-surface-muted">Wybierz inny miesiąc lub działalność.</p>
  </div>;

  return <div className="space-y-5">
    <section aria-label="Kwoty kosztów" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-muted">
        <span>Koszty miesiąca</span>
        <span>{expenseCountLabel(report.expenseCount)} · {expenseDocumentCountLabel(report.documentCount)} do PDF</span>
      </div>
      {totals.map(total => <div key={total.currency ?? "none"}>
        <p className="text-[1.8rem] font-semibold leading-tight tracking-tight text-on-surface">
          {amountLabel(total.grossAmount, total.currency)}
        </p>
        <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-on-surface-muted">
          <span>Netto <span className="text-on-surface-variant">{amountLabel(total.netAmount, total.currency)}</span></span>
          <span>VAT <span className="text-on-surface-variant">{amountLabel(total.vatAmount, total.currency)}</span></span>
        </p>
      </div>)}
      {multipleCurrencies ? <p className="text-xs text-warning-light">Wydatki w różnych walutach pokazujemy osobno.</p> : null}
      {totals.some(total => !total.currency) ? <p className="text-xs text-warning-light">Uzupełnij walutę przy wydatkach bez podanej waluty.</p> : null}
    </section>

    {groups.length ? <section aria-label="Wydatki wymagające sprawdzenia" className="border-t border-white/7 pt-4">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-warning-light">
        <AlertCircle size={16} aria-hidden="true" />
        Do sprawdzenia <span className="rounded-full bg-warning-container/30 px-2 py-0.5 text-xs">{issues.length}</span>
      </div>
      <div className="space-y-3">
        {groups.map(group => <details key={group.title} open className="group rounded-[var(--radius-lg)] border border-white/7">
          <summary className="cursor-pointer px-3 py-2.5 text-xs font-medium text-on-surface-variant">
            {group.title} <span className="ml-1 text-on-surface-muted">({group.items.length})</span>
          </summary>
          <ul className="divide-y divide-white/5 border-t border-white/5">
            {group.items.map(({ expense, skippedDocuments }) => <li key={expense.id}>
              <button type="button" disabled={editingExpenseId !== null} onClick={() => onEditExpense(expense.id)}
                aria-label={`Uzupełnij dokumenty: ${expense.vendorName || "wydatek"}`}
                className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-white/3 disabled:opacity-50">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{expense.vendorName || "Wydatek bez nazwy kontrahenta"}</span>
                  <span className="mt-0.5 block truncate text-[11px] text-on-surface-muted">
                    {formatExpenseDate(expense.issueDate)}{expense.invoiceNumber ? ` · ${expense.invoiceNumber}` : ""}
                  </span>
                  {skippedDocuments.length ? <span className="mt-1 block truncate text-[11px] text-warning-light">
                    {skippedDocuments.map(doc => doc.fileName || "Dokument bez nazwy").join(", ")}
                  </span> : null}
                </span>
                <span className="shrink-0 text-xs tabular-nums text-on-surface-variant">{amountLabel(expense.grossAmount, expense.currency)}</span>
                <ChevronRight size={15} aria-hidden="true" className={`shrink-0 text-on-surface-muted ${editingExpenseId === expense.id ? "animate-pulse" : ""}`} />
              </button>
            </li>)}
          </ul>
        </details>)}
      </div>
      {report.skippedDocumentCount > 0 ? <p className="mt-2 text-[11px] leading-5 text-on-surface-muted">
        Pominięte pliki: {report.skippedDocumentCount}. Pliki WEBP i dokumenty pod samym linkiem zastąp plikiem PDF, JPG lub PNG.
      </p> : null}
    </section> : <p className="flex items-center gap-2 border-t border-white/7 pt-4 text-xs text-tertiary-light">
      <Check size={15} aria-hidden="true" /> Przy każdym wydatku jest faktura do PDF.
    </p>}

    <details className="border-t border-white/7 pt-3">
      <summary className="cursor-pointer text-xs font-medium text-on-surface-muted">Szczegóły kwot i podział kosztów</summary>
      <div className="mt-4 space-y-4">
        {totals.map(total => <dl key={total.currency ?? "none"} className="flex flex-wrap gap-x-6 gap-y-2 text-xs">
          <div><dt className="text-on-surface-muted">Opłacone</dt><dd className="mt-1 font-medium">{amountLabel(total.paidGrossAmount, total.currency)}</dd></div>
          <div><dt className="text-on-surface-muted">Do zapłaty</dt><dd className="mt-1 font-medium">{amountLabel(total.unpaidGrossAmount, total.currency)}</dd></div>
        </dl>)}
        <div className="grid gap-4 sm:grid-cols-2">
          {(["location", "category"] as const).map(by => <section key={by}>
            <h4 className="text-[11px] font-medium text-on-surface-muted">{by === "location" ? "Lokalizacje" : "Kategorie"}</h4>
            <dl className="mt-2 space-y-2">
              {groupExpenseReportItems(report, by).map(group => <div key={group.key} className="flex items-start justify-between gap-3 text-xs">
                <dt className="min-w-0 text-on-surface-variant">{by === "category" ? getDictionaryLabel(Number(group.key), categories) : group.label}</dt>
                <dd className="shrink-0 text-right font-medium">{getExpenseCurrencyTotals(group.expenses).map(total =>
                  <p key={total.currency ?? "none"}>{amountLabel(total.grossAmount, total.currency)}</p>)}</dd>
              </div>)}
            </dl>
          </section>)}
        </div>
        <p className="text-[11px] leading-5 text-on-surface-muted">Według daty wystawienia, również nieopłacone wydatki.
          Bez anulowanych wydatków i wypłat na umowę zlecenie. Liczymy dokumenty, a nie strony PDF.</p>
      </div>
    </details>
  </div>;
}
