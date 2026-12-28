"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Download, LoaderCircle, RefreshCw } from "lucide-react";
import { Button, ButtonLink } from "@/app/components/ui/button";
import { MonthPicker } from "@/app/components/ui/month-picker";
import { shiftMonthValue } from "@/app/lib/formatters/month";
import { ModalFooter, ModalHeader, ModalOverlay } from "@/app/components/ui/modal";
import { getPaymentConfiguration } from "@/app/lib/owner/payment-configuration";
import { downloadExpenseMonthlyReport, expensePacketFileName, getExpenseMonthlyReport, getPreviousExpenseMonth, parseExpenseReportMonth } from "@/app/lib/owner/expense-report";
import { downloadFile } from "@/app/lib/download-file";
import { getExpenseErrorMessage } from "@/app/lib/owner/expense-errors";
import { OwnerReadState } from "../../components/OwnerReadState";
import { useOwnerRead } from "../../components/use-owner-read";
import type { DictionaryOption } from "../expense-config";
import ExpenseReportSummary from "./ExpenseReportSummary";
import ExpensePacketResult, { type ExpensePacketResultData } from "./ExpensePacketResult";

type Props = {
  categories: DictionaryOption[];
  revision: number;
  editingExpenseId: number | null;
  onEditExpense: (id: number) => void;
  onClose: () => void;
};

export default function ExpenseReportModal({ categories, revision, editingExpenseId, onEditExpense, onClose }: Props) {
  const [selectedEntity, setSelectedEntity] = useState("");
  const [monthValue, setMonthValue] = useState(getPreviousExpenseMonth);
  const loadCompanies = useCallback((signal: AbortSignal) => getPaymentConfiguration(signal), []);
  const companies = useOwnerRead("expense-report-companies", loadCompanies, "Nie udało się pobrać działalności. Spróbuj ponownie.");
  const entities = [...(companies.data?.legalEntities ?? [])].sort((a, b) =>
    Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name, "pl"));
  const selection = selectedEntity || (entities.length === 1 ? String(entities[0].id) : "");
  const legalEntityId = Number(selection) || 0;
  const selectionAvailable = entities.some(entity => entity.id === legalEntityId);
  const period = parseExpenseReportMonth(monthValue);
  const year = period?.year ?? 0, month = period?.month ?? 0;
  const enabled = selectionAvailable && period !== null && !companies.loading && !companies.error;
  const loadReport = useCallback((signal: AbortSignal) =>
    getExpenseMonthlyReport({ legalEntityId, year, month }, signal), [legalEntityId, year, month]);
  const report = useOwnerRead(`${legalEntityId}:${year}:${month}`, loadReport,
    "Nie udało się pobrać zestawienia kosztów. Spróbuj ponownie.", revision, 0, enabled);
  const scope = `${legalEntityId}:${year}:${month}:${revision}`;
  const controller = useRef<AbortController | null>(null);
  const [download, setDownload] = useState<{
    scope: string; loading: boolean; error?: string; result?: ExpensePacketResultData;
  } | null>(null);
  const currentDownload = download?.scope === scope ? download : null;
  const downloading = Boolean(currentDownload?.loading);
  const canDownload = enabled && !report.loading && !report.error && (report.data?.documentCount ?? 0) > 0;
  const previousMonth = shiftMonthValue(monthValue, -1);
  const nextMonth = shiftMonthValue(monthValue, 1);

  useEffect(() => () => controller.current?.abort(), []);

  async function handleDownload() {
    if (!canDownload || !report.data || controller.current) return;
    const snapshot = report.data;
    const active = new AbortController();
    controller.current = active;
    setDownload({ scope, loading: true });
    try {
      const result = await downloadExpenseMonthlyReport({ legalEntityId, year, month }, active.signal);
      if (active.signal.aborted) return;
      downloadFile(result.blob, result.fileName || expensePacketFileName(snapshot));
      setDownload({ scope, loading: false, result: {
        report: snapshot, documentCount: result.documentCount, skippedDocuments: result.skippedDocuments,
      } });
    } catch (error) {
      if (!active.signal.aborted) setDownload({ scope, loading: false,
        error: getExpenseErrorMessage(error, "Nie udało się pobrać PDF. Spróbuj ponownie.") });
    } finally {
      if (controller.current === active) controller.current = null;
    }
  }

  function cancelDownload() {
    controller.current?.abort();
    controller.current = null;
    setDownload(null);
  }

  return (
    <ModalOverlay onClose={onClose} className="py-5">
      <div className="relative z-10 flex max-h-full w-full max-w-[760px] flex-col overflow-hidden rounded-[var(--radius-xl)] border border-white/8 bg-surface-container shadow-ambient">
        <div className="shrink-0 border-b border-white/5 px-4 py-4 sm:px-5">
          <ModalHeader title="Dokumenty dla księgowej" onClose={onClose} />
        </div>
        <div className="shrink-0 border-b border-white/5 p-4 sm:px-5">
          <OwnerReadState loading={companies.loading} error={companies.error} retry={companies.retry} label="Pobieranie działalności…" />
          {companies.data && !companies.error && entities.length ? (
            <fieldset disabled={downloading} className="grid min-w-0 gap-3 disabled:opacity-60 sm:grid-cols-[minmax(0,1fr)_235px]">
              <label className="block min-w-0">
                <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-on-surface-label">Działalność</span>
                <span className="relative block">
                  <select value={selection} onChange={event => setSelectedEntity(event.target.value)}
                    className="h-11 w-full min-w-0 appearance-none truncate rounded-[var(--radius-lg)] border border-white/7 bg-surface-container-lowest pl-3 pr-9 text-sm font-semibold text-on-surface outline-none transition focus:border-primary-light/40 md:h-10">
                    <option value="">Wybierz działalność</option>
                    {entities.map(entity => <option key={entity.id} value={String(entity.id)}>
                      {entity.name}{entity.nip ? ` · NIP ${entity.nip}` : ""}{entity.isActive ? "" : " · Nieaktywna"}
                    </option>)}
                  </select>
                  <ChevronDown size={15} aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-muted" />
                </span>
              </label>
              <div className="min-w-0">
                <span aria-hidden="true" className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-on-surface-label">Miesiąc</span>
                <div role="group" aria-label="Miesiąc zestawienia" className="flex h-11 min-w-0 items-center rounded-[var(--radius-lg)] border border-white/7 bg-surface-container-lowest md:h-10">
                  <button type="button" aria-label="Poprzedni miesiąc" title="Poprzedni miesiąc"
                    disabled={downloading || !previousMonth || previousMonth < "2000-01"}
                    onClick={() => { if (previousMonth) setMonthValue(previousMonth); }}
                    className="flex h-full w-9 shrink-0 items-center justify-center rounded-l-[var(--radius-lg)] text-on-surface-muted hover:bg-white/5 hover:text-on-surface disabled:opacity-30">
                    <ChevronLeft size={16} />
                  </button>
                  <div className="min-w-0 flex-1">
                    <MonthPicker ariaLabel="Miesiąc" value={monthValue} onChange={setMonthValue} min="2000-01" max="2100-12"
                      disabled={downloading} align="end" icon={null}
                      className="h-10 w-full truncate rounded-[var(--radius-md)] px-1 text-center text-sm font-semibold text-on-surface outline-none transition hover:text-primary-light focus-visible:shadow-[0_0_0_2px_var(--color-primary-light)] disabled:opacity-60" />
                  </div>
                  <button type="button" aria-label="Następny miesiąc" title="Następny miesiąc"
                    disabled={downloading || !nextMonth || nextMonth > "2100-12"}
                    onClick={() => { if (nextMonth) setMonthValue(nextMonth); }}
                    className="flex h-full w-9 shrink-0 items-center justify-center rounded-r-[var(--radius-lg)] text-on-surface-muted hover:bg-white/5 hover:text-on-surface disabled:opacity-30">
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </fieldset>
          ) : null}
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:px-5">
          {companies.data && !companies.error ? entities.length ? <>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] leading-5 text-on-surface-muted">Wszystkie lokalizacje, również wydatki bez lokalizacji</p>
              {enabled ? <button type="button" onClick={() => { setDownload(null); report.retry(); }} disabled={report.loading || downloading}
                aria-label="Odśwież zestawienie" title="Odśwież zestawienie" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-on-surface-muted hover:bg-white/5 hover:text-on-surface disabled:opacity-40">
                <RefreshCw size={14} className={report.loading ? "animate-spin" : ""} />
              </button> : null}
            </div>
            {!legalEntityId ? <p className="text-sm text-on-surface-muted">Wybierz działalność, aby zobaczyć zestawienie.</p> : null}
            {enabled ? <>
              <OwnerReadState loading={report.loading} error={report.error} retry={report.retry} label="Przygotowywanie zestawienia kosztów…" />
              {report.data && !report.loading && !report.error ? <>
                <ExpenseReportSummary report={report.data} categories={categories}
                  editingExpenseId={downloading ? -1 : editingExpenseId} onEditExpense={onEditExpense} />
              </> : null}
            </> : null}
          </> : <div className="rounded-[var(--radius-lg)] bg-surface-container-low p-5">
            <p className="font-semibold">Dodaj działalność, aby przygotować zestawienie</p>
            <p className="mt-2 text-sm text-on-surface-muted">Uzupełnij dane firmy w ustawieniach.</p>
            <ButtonLink href="/owner/settings" variant="secondary" size="sm" className="mt-4">Przejdź do ustawień</ButtonLink>
          </div> : null}
          {currentDownload?.error ? <p role="alert" className="rounded-[var(--radius-lg)] bg-error-container/25 p-3 text-sm text-error-light">{currentDownload.error}</p> : null}
          {currentDownload?.result ? <ExpensePacketResult result={currentDownload.result}
            editingExpenseId={downloading ? -1 : editingExpenseId} onEditExpense={onEditExpense} /> : null}
        </div>
        <ModalFooter className="sm:items-center">
          {downloading ? <span role="status" className="mr-auto text-xs text-on-surface-muted">Przygotowujemy dokumenty…</span>
            : report.data && !report.loading && report.data.documentCount === 0 ? <span className="mr-auto text-xs text-on-surface-muted">Brak dokumentów do pobrania</span> : null}
          <Button type="button" size="sm" variant="secondary" onClick={downloading ? cancelDownload : onClose}>
            {downloading ? "Anuluj przygotowanie" : "Zamknij"}
          </Button>
          <Button type="button" size="sm" onClick={() => void handleDownload()} disabled={!canDownload || downloading}
            icon={downloading ? <LoaderCircle size={15} className="animate-spin" /> : <Download size={15} />}>
            {downloading ? "Przygotowujemy PDF…" : "Pobierz PDF"}
          </Button>
        </ModalFooter>
      </div>
    </ModalOverlay>
  );
}
