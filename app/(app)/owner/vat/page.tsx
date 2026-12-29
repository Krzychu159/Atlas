"use client";

import Link from "next/link";
import { Suspense, useCallback, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Calculator, RefreshCw, Settings2 } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { CustomSelect } from "@/app/components/ui/custom-select";
import { TextField } from "@/app/components/ui/input";
import { currentPolishMonthValue, parseMonthValue, shiftMonthValue } from "@/app/lib/formatters/month";
import { getVatLegalEntities, getVatMonth, getVatMonths, type VatLegalEntity } from "@/app/lib/owner/vat";
import { vatHistoryRange } from "@/app/lib/owner/vat-utils";
import { OwnerReadState } from "../components/OwnerReadState";
import { useOwnerRead } from "../components/use-owner-read";
import { readPositiveInt, useListUrlSync } from "../components/list-url-state";
import { VatForecastNotice } from "./components/VatForecastNotice";
import { VatMonthSummary } from "./components/VatMonthSummary";
import { VatHistory } from "./components/VatHistory";
import { VatDetails } from "./components/VatDetails";
import { VatPackages } from "./components/VatPackages";
import { VatSettingsModal } from "./components/VatSettingsModal";
import { VatRateModal, type VatRateTarget } from "./components/VatRateModal";
import { VatExpenseEditor } from "./components/VatExpenseEditor";

const URL_KEYS = ["company", "month", "tab", "settings"] as const;

export default function OwnerVatPage() {
  return <Suspense fallback={<div role="status" className="card-shell p-5">Pobieranie prognozy VAT…</div>}><OwnerVatContent /></Suspense>;
}

export function OwnerVatContent() {
  const params = useSearchParams();
  const currentMonth = currentPolishMonthValue();
  const [selectedId, setSelectedId] = useState(() => readPositiveInt(params.get("company")));
  const [month, setMonth] = useState(() => {
    const requested = params.get("month");
    return requested && parseMonthValue(requested) && requested <= currentMonth && shiftMonthValue(requested, -11) ? requested : currentMonth;
  });
  const [tab, setTab] = useState<"month" | "packages">(() => params.get("tab") === "packages" ? "packages" : "month");
  const [settingsOpen, setSettingsOpen] = useState(() => params.get("settings") === "vat");
  const [rateTarget, setRateTarget] = useState<VatRateTarget | null>(null);
  const [expenseId, setExpenseId] = useState<number | null>(null);
  const [revision, setRevision] = useState(0);
  const loadCompanies = useCallback((signal: AbortSignal) => getVatLegalEntities(signal), []);
  const companies = useOwnerRead("vat-companies", loadCompanies, "Nie udało się pobrać ustawień VAT firm.");
  const company = selectedId === null ? companies.data?.[0] : companies.data?.find(item => item.legalEntityId === selectedId);
  const companyId = company?.legalEntityId;
  const validMonth = Boolean(parseMonthValue(month) && month <= currentMonth && shiftMonthValue(month, -11));
  const canLoad = companyId !== undefined && validMonth && tab === "month";
  const scope = `${companyId ?? "none"}:${month}:${revision}`;
  const loadMonth = useCallback((signal: AbortSignal) => getVatMonth(companyId!, month, signal), [companyId, month]);
  const loadHistory = useCallback((signal: AbortSignal) => {
    const range = vatHistoryRange(month);
    return getVatMonths(companyId!, range.from, range.to, signal);
  }, [companyId, month]);
  const details = useOwnerRead(`vat-month:${scope}`, loadMonth, "Nie udało się pobrać prognozy VAT.", 0, 0, canLoad);
  const history = useOwnerRead(`vat-history:${scope}`, loadHistory, "Nie udało się pobrać historii prognozy VAT.", 0, 0, canLoad);
  useListUrlSync({ company: companyId ? String(companyId) : selectedId ? String(selectedId) : null, month, tab: tab === "packages" ? "packages" : null, settings: settingsOpen ? "vat" : null }, URL_KEYS, companies.data !== undefined);

  function invalidateForecasts() { setRevision(value => value + 1); }
  function savedSettings(saved: VatLegalEntity) {
    companies.setData(current => current?.map(item => item.legalEntityId === saved.legalEntityId ? saved : item));
    invalidateForecasts();
  }
  function refresh() { companies.retry(); invalidateForecasts(); }
  const readableDetails = !details.loading && !details.error ? details.data : undefined;

  return <div className="mx-auto flex w-full min-w-0 max-w-[1400px] flex-col gap-5 pb-12">
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-label text-primary-light">Finanse firmy</p><h1 className="mt-2 flex items-center gap-3 font-display text-[1.75rem] font-semibold tracking-tight md:text-[2.75rem]"><Calculator className="shrink-0 text-primary-light" size={28} aria-hidden="true" />Prognoza VAT</h1><p className="mt-2 max-w-[740px] text-sm leading-6 text-on-surface-variant">Sprawdź przewidywany podatek i kwotę, którą warto odłożyć. Każda firma ma osobne rozliczenie.</p></div><div className="flex flex-wrap gap-2"><Button type="button" variant="secondary" size="sm" disabled={!company || companies.loading || Boolean(companies.error)} icon={<Settings2 size={16} />} onClick={() => setSettingsOpen(true)}>Ustawienia VAT firmy</Button><Button type="button" variant="secondary" size="sm" icon={<RefreshCw size={16} className={companies.loading || details.loading || history.loading ? "animate-spin" : undefined} />} disabled={companies.loading || details.loading || history.loading} onClick={refresh}>Odśwież</Button></div></header>
    <VatForecastNotice />
    <div className="flex w-full rounded-[var(--radius-xl)] bg-surface-container-low p-1 sm:w-fit">{([{ value: "month", label: "Prognoza miesięczna" }, { value: "packages", label: "Stawki pakietów" }] as const).map(item => <button key={item.value} type="button" aria-pressed={tab === item.value} onClick={() => setTab(item.value)} className={`min-h-11 flex-1 rounded-[var(--radius-lg)] px-4 text-sm font-semibold sm:flex-none ${tab === item.value ? "bg-primary text-on-primary" : "text-on-surface-muted hover:text-on-surface"}`}>{item.label}</button>)}</div>
    <OwnerReadState loading={companies.loading && !companies.data} error={companies.error} retry={companies.retry} label="Pobieranie firm…" />
    {companies.data?.length === 0 ? <div className="card-shell p-5 text-sm leading-6"><p>Dodaj firmę, aby skonfigurować prognozę VAT.</p><Link className="mt-2 inline-block font-semibold text-primary-light underline" href="/owner/settings">Przejdź do ustawień firm</Link></div> : null}
    {tab === "month" ? <>
      {companies.data && companies.data.length > 0 ? <section aria-label="Wybór firmy i miesiąca" className="card-shell grid gap-4 p-5 sm:grid-cols-[minmax(0,1fr)_240px]">
        <CustomSelect label="Firma" value={companyId ? String(companyId) : ""} options={[...(!company ? [{ value: "", label: "Wybierz dostępną firmę" }] : []), ...companies.data.map(item => ({ value: String(item.legalEntityId), label: item.legalEntityName }))]} onChange={value => { setSelectedId(Number(value)); setSettingsOpen(false); }} />
        <TextField type="month" label="Miesiąc" value={month} min="0001-12" max={currentMonth} error={validMonth ? null : "Wybierz miesiąc nie późniejszy niż bieżący."} onChange={setMonth} />
        <p className="text-xs leading-5 text-on-surface-muted sm:col-span-2">Prognoza obejmuje całą wybraną firmę, we wszystkich jej lokalizacjach. Filtr lokalizacji z górnego paska nie ogranicza tych kwot.</p>
      </section> : null}
      {selectedId !== null && companies.data && !company ? <p role="alert" className="card-shell p-5 text-sm text-error-light">Wybrana firma nie jest dostępna. Wybierz inną firmę z listy.</p> : null}
      {canLoad ? <>
        <OwnerReadState loading={details.loading} error={details.error} retry={details.retry} label="Pobieranie prognozy miesiąca…" />
        {readableDetails ? readableDetails.summary.isVatPayer ? <><VatMonthSummary month={readableDetails.summary} /><VatDetails key={scope} details={readableDetails} onEditRate={sale => setRateTarget({ kind: "payment", sale })} onEditExpense={setExpenseId} /></> : <section className="card-shell p-5"><h2 className="text-lg font-semibold">Firma nie rozlicza VAT w tym miesiącu</h2><p className="mt-2 text-sm leading-6 text-on-surface-muted">Sprawdź pierwszy i ostatni miesiąc VAT w ustawieniach firmy. Dla miesiąca poza tym okresem prognoza VAT nie jest liczona.</p><Button type="button" size="sm" variant="secondary" className="mt-4" onClick={() => setSettingsOpen(true)}>Sprawdź ustawienia VAT</Button></section> : null}
        <OwnerReadState loading={history.loading} error={history.error} retry={history.retry} label="Pobieranie przeglądu miesięcy…" />
        {history.data && !history.loading && !history.error ? <VatHistory months={history.data.months} selectedMonth={month} onSelect={setMonth} /> : null}
      </> : null}
    </> : <VatPackages revision={revision} onEdit={item => setRateTarget({ kind: "package", item })} />}
    {settingsOpen && company ? <VatSettingsModal key={company.legalEntityId} company={company} onSaved={savedSettings} onClose={() => setSettingsOpen(false)} /> : null}
    {rateTarget ? <VatRateModal target={rateTarget} onSaved={invalidateForecasts} onClose={() => setRateTarget(null)} /> : null}
    {expenseId !== null ? <VatExpenseEditor key={expenseId} expenseId={expenseId} onSaved={invalidateForecasts} onClose={() => setExpenseId(null)} /> : null}
  </div>;
}
