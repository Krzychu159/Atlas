import { AlertCircle, Check, ChevronRight } from "lucide-react";
import { expenseDocumentProblem, type ExpenseMonthlyReport, type ExpensePacketSkippedDocument } from "@/app/lib/owner/expense-report";
import { expenseDocumentCountLabel } from "@/app/lib/owner/expense-documents";

export type ExpensePacketResultData = {
  report: ExpenseMonthlyReport;
  documentCount: number | null;
  skippedDocuments: ExpensePacketSkippedDocument[] | null;
};

export default function ExpensePacketResult({ result, editingExpenseId, onEditExpense }: {
  result: ExpensePacketResultData; editingExpenseId: number | null; onEditExpense: (id: number) => void;
}) {
  const uncertain = result.documentCount === null || result.skippedDocuments === null;
  const skipped = result.skippedDocuments ?? [];
  const warning = uncertain || skipped.length > 0;
  const groups = new Map<string, ExpensePacketSkippedDocument[]>();
  for (const item of skipped) groups.set(item.status, [...(groups.get(item.status) ?? []), item]);

  return <section aria-label="Wynik pobrania PDF" className={`rounded-[var(--radius-lg)] border p-3 ${warning ? "border-warning-light/20 bg-warning-container/10" : "border-tertiary-light/20 bg-tertiary-container/15"}`}>
    <div role="status" className="flex items-start gap-2 text-sm">
      {warning ? <AlertCircle size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-warning-light" />
        : <Check size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-tertiary-light" />}
      <div>
        <p className="font-medium">{skipped.length ? "PDF pobrany z pominięciami" : "PDF pobrany"}</p>
        {result.documentCount !== null ? <p className="mt-1 text-xs text-on-surface-muted">W pliku: {expenseDocumentCountLabel(result.documentCount)}.</p> : null}
        {uncertain ? <p className="mt-1 text-xs leading-5 text-warning-light">Nie udało się potwierdzić pełnej listy dołączonych dokumentów. Sprawdź pobrany PDF.</p> : null}
      </div>
    </div>
    {Array.from(groups, ([status, items]) => <div key={status} className="mt-3 border-t border-white/7 pt-3">
      <p className="text-xs leading-5 text-on-surface-variant">{expenseDocumentProblem(status)}</p>
      <ul className="mt-1 divide-y divide-white/5">
        {items.map(item => {
          const expense = result.report.expenses?.find(expense => expense.id === item.expenseId);
          const document = expense?.documents?.find(document => document.attachmentId === item.attachmentId);
          return <li key={`${item.expenseId}:${item.attachmentId ?? "main"}`}>
            <button type="button" disabled={editingExpenseId !== null} onClick={() => onEditExpense(item.expenseId)}
              className="flex w-full items-center gap-2 py-2 text-left text-xs disabled:opacity-50">
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{document?.fileName || "Dokument wydatku"}</span>
                {expense?.vendorName ? <span className="mt-0.5 block truncate text-on-surface-muted">{expense.vendorName}</span> : null}</span>
              <ChevronRight size={14} className="shrink-0 text-on-surface-muted" />
            </button>
          </li>;
        })}
      </ul>
    </div>)}
  </section>;
}
