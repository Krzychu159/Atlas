"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, UserPlus, UsersRound, X } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { CustomSelect } from "@/app/components/ui/custom-select";
import { FilterSearchField, FilterToolbar } from "@/app/components/ui/list/FilterToolbar";
import { ListState } from "@/app/components/ui/list/ListState";
import { PaymentPagination } from "@/app/components/payments/PaymentPagination";
import { countLabel } from "@/app/lib/formatters/plural";
import { getOwnerLeads, readLeadStatus, type Lead, type OwnerLeadsQuery } from "@/app/lib/owner/leads";
import { getTrainerLeads } from "@/app/lib/trainer/leads";
import { OwnerReadState } from "@/app/(app)/owner/components/OwnerReadState";
import { listUrlKey, readPositiveInt, useListScrollRestoration, useListUrlSync } from "@/app/(app)/owner/components/list-url-state";
import { useOwnerRead } from "@/app/(app)/owner/components/use-owner-read";
import { leadName } from "@/app/lib/lead-forms";
import LeadContactLinks from "./LeadContactLinks";
import LeadFormModal from "./LeadFormModal";
import LeadStatusBadge from "./LeadStatusBadge";

const URL_KEYS = ["q", "status", "page", "locationId"] as const;
const statusOptions = [
  { value: "all", label: "Wszystkie" },
  { value: "New", label: "Do kontaktu" },
  { value: "Scheduled", label: "Konsultacja umówiona" },
  { value: "Converted", label: "Zostali klientami" },
  { value: "Rejected", label: "Rezygnacja lub brak kontaktu" },
];

export default function LeadListPage({ trainerAccess = false }: { trainerAccess?: boolean } = {}) {
  return <Suspense><LeadsContent trainerAccess={trainerAccess} /></Suspense>;
}

function LeadsContent({ trainerAccess }: { trainerAccess: boolean }) {
  const [adding, setAdding] = useState(false);
  const base = trainerAccess ? "/trainer" : "/owner";
  const params = useSearchParams();
  const source = JSON.stringify([params.get("q"), params.get("status"), params.get("page")]);
  const fromUrl = () => ({ source, search: (params.get("q") ?? "").slice(0, 100), status: params.get("status") ?? "all", page: readPositiveInt(params.get("page")) ?? 1 });
  const [storedFilters, setFilters] = useState(fromUrl);
  const filters = storedFilters.source === source ? storedFilters : fromUrl();
  if (storedFilters.source !== source) setFilters(filters);
  const { search, status, page } = filters;
  const leadStatus = readLeadStatus(status);
  const invalidStatus = status !== "all" && !leadStatus;
  const setPage = useCallback((next: number) => setFilters(current => ({ ...current, page: next })), []);
  const query = useMemo<OwnerLeadsQuery>(() => ({ page, pageSize: 25, search: search.trim() || undefined, status: leadStatus }), [page, search, leadStatus]);
  const load = useCallback((signal: AbortSignal) => trainerAccess ? getTrainerLeads(query, signal) : getOwnerLeads(query, signal), [query, trainerAccess]);
  const list = useOwnerRead(`${base}:${JSON.stringify(query)}`, load, "Nie udało się pobrać leadów. Spróbuj ponownie.", 0, 250, !invalidStatus);
  const result = list.data;
  useEffect(() => {
    if (!result || result.totalPages <= 0 || page <= result.totalPages) return;
    let active = true;
    void Promise.resolve().then(() => { if (active) setPage(result.totalPages); });
    return () => { active = false; };
  }, [result, page, setPage]);
  const url = { q: search.trim() || null, status: status === "all" ? null : status, page: page > 1 ? String(page) : null, locationId: null };
  useListUrlSync(url, URL_KEYS);
  useListScrollRestoration(listUrlKey(`${base}/leads`, url), Boolean(result) && !list.loading);
  const clear = () => setFilters(current => ({ ...current, search: "", status: "all", page: 1 }));
  const hasFilters = Boolean(search.trim()) || status !== "all";
  const error = invalidStatus ? "Ten etap kontaktu jest niedostępny. Wybierz inny z listy." : list.error;

  return <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 pb-10">
    <header>
      <Link href={base} prefetch={false} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary-light"><ArrowLeft size={17} aria-hidden="true" />{trainerAccess ? "Mój pulpit" : "Przegląd studia"}</Link>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3"><h1 className="font-display text-[1.75rem] font-semibold tracking-tight md:text-[2.25rem]">Leady</h1>
        {result && !list.loading && !error ? <span className="rounded-full bg-surface-container px-3 py-1 text-sm">{countLabel(result.totalCount, "lead", "leady", "leadów")}</span> : null}</div>
        {!trainerAccess ? <Button className="w-full sm:w-auto" icon={<UserPlus size={17} aria-hidden="true" />} onClick={() => setAdding(true)}>Dodaj leada</Button> : null}
      </div>
      <p className="mt-2 text-sm leading-6 text-on-surface-variant">Osoby zainteresowane treningami w Twoim studiu.</p>
      <p className="mt-1 text-xs text-on-surface-muted">{trainerAccess ? "Leady z Twoich konsultacji" : "Całe studio"}</p>
    </header>
    <FilterToolbar
      search={<FilterSearchField value={search} onChange={value => setFilters(current => ({ ...current, search: value, page: 1 }))} placeholder="Nazwisko, e-mail lub telefon" />}
      gridClassName="md:grid-cols-[minmax(240px,1fr)_280px_auto]"
      canClear={hasFilters} onClear={clear}
    >
      <CustomSelect label="Etap kontaktu" value={status} options={statusOptions} onChange={value => setFilters(current => ({ ...current, status: value, page: 1 }))} />
    </FilterToolbar>
    {status === "New" ? <div><button type="button" onClick={() => setFilters(current => ({ ...current, status: "all", page: 1 }))} aria-label="Usuń filtr: Do kontaktu" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary/10 px-4 py-2 text-sm font-semibold text-primary-light">Do kontaktu<X size={15} aria-hidden="true" /></button></div> : null}
    <section aria-label="Lista leadów" aria-busy={list.loading} className="flex flex-col gap-3">
      <OwnerReadState loading={list.loading} error={error} retry={list.retry} label="Ładowanie leadów…" />
      {!list.loading && !error && result ? result.items.length ? result.items.map(lead => <LeadRow key={lead.id} lead={lead} trainerAccess={trainerAccess} />) : <ListState
        variant="empty" icon={<UsersRound size={28} aria-hidden="true" />}
        title={status === "New" && !search.trim() ? "Nie ma nowych leadów do umówienia" : hasFilters ? "Brak leadów dla wybranych filtrów" : "Lista leadów jest pusta"}
        message={hasFilters ? "Zmień lub wyczyść filtry, aby zobaczyć pozostałe leady." : trainerAccess ? "Tutaj pojawią się leady przypisane do Twoich konsultacji." : "Dodaj pierwszego leada, aby umówić konsultację."}
        action={hasFilters ? <Button variant="secondary" size="sm" onClick={clear}>Pokaż wszystkie leady</Button> : !trainerAccess ? <Button size="sm" onClick={() => setAdding(true)}>Dodaj leada</Button> : undefined}
      /> : null}
      {result && result.totalPages > 1 && !list.loading && !error && page <= result.totalPages ? <PaymentPagination page={result.page} pageSize={result.pageSize} totalItems={result.totalCount} totalPages={result.totalPages} onPageChange={setPage} itemLabel="leadów" ariaLabel="Strony leadów" /> : null}
    </section>
    {adding && !trainerAccess ? <LeadFormModal onClose={() => setAdding(false)} onSaved={() => { setAdding(false); setFilters(current => ({ ...current, search: "", status: "New", page: 1 })); list.retry(); }} /> : null}
  </div>;
}

function LeadRow({ lead, trainerAccess }: { lead: Lead; trainerAccess: boolean }) {
  const name = leadName(lead);
  const base = trainerAccess ? "/trainer" : "/owner";
  const nextConsultation = lead.nextConsultationAt ? new Date(lead.nextConsultationAt) : null;
  return <article className="card-shell flex min-w-0 flex-col gap-4 p-5 md:flex-row md:items-start md:justify-between">
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2"><h2 className="break-words text-lg font-semibold">{name}</h2><LeadStatusBadge status={lead.status} /></div>
      <LeadContactLinks lead={lead} />
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm text-on-surface-variant"><p>Trener: {lead.trainerFullName || "Nie przypisano"}</p>{lead.campaign ? <p>Kampania: {lead.campaign}</p> : null}</div>
      {nextConsultation && !Number.isNaN(nextConsultation.getTime()) ? <p className="mt-2 text-sm text-on-surface-variant">Konsultacja: {new Intl.DateTimeFormat("pl-PL", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Warsaw" }).format(nextConsultation)}</p> : null}
      {lead.notes ? <p className="mt-3 line-clamp-2 whitespace-pre-line break-words text-sm leading-6 text-on-surface-variant">{lead.notes}</p> : null}
    </div>
    <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row md:min-w-44 md:flex-col">
      <Link href={`${base}/leads/${lead.id}`} prefetch={false} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-surface-container px-4 text-sm font-semibold text-primary-light">Szczegóły leada</Link>
      {lead.clientId ? <Link href={`${base}/clients/${lead.clientId}`} prefetch={false} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-surface-container px-4 text-sm font-semibold text-primary-light">Zobacz klienta</Link> : !trainerAccess && lead.status !== "Converted" ? <Link href={`/owner/schedule?leadId=${lead.id}`} prefetch={false} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary/10 px-4 text-sm font-semibold text-primary-light">Umów konsultację</Link> : null}
    </div>
  </article>;
}
