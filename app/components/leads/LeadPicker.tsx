"use client";

import { useCallback, useState } from "react";
import { Button } from "@/app/components/ui/button";
import { PaymentPagination } from "@/app/components/payments/PaymentPagination";
import { useOwnerRead } from "@/app/(app)/owner/components/use-owner-read";
import { getOwnerLeads, leadStatusLabels, type SessionLead } from "@/app/lib/owner/leads";
import { leadName } from "@/app/lib/lead-forms";
import SessionLeadContact from "./SessionLeadContact";

export default function LeadPicker({ value, initialLead, onChange, disabled = false }: {
  value: string; initialLead?: SessionLead | null; onChange: (value: string) => void; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false), [search, setSearch] = useState(""), [page, setPage] = useState(1);
  const [chosen, setChosen] = useState<SessionLead | null>(null);
  const load = useCallback((signal: AbortSignal) => getOwnerLeads({ page, pageSize: 25, search: search.trim() || undefined }, signal), [page, search]);
  const list = useOwnerRead(JSON.stringify([page, search.trim()]), load, "Nie udało się pobrać leadów. Spróbuj ponownie.", 0, 250, open && !disabled);
  const selected = [chosen, initialLead, ...(list.data?.items ?? [])].find(lead => lead && String(lead.id) === value);
  return <section className="mt-4 rounded-[var(--radius-lg)] border border-white/10 p-4" aria-label="Wybór leada na konsultację">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="text-sm font-semibold">Lead na konsultacji (opcjonalnie)</h3>
      <div className="flex gap-2">
        <Button type="button" variant="secondary" size="sm" disabled={disabled} onClick={() => setOpen(current => !current)}>{open ? "Zamknij wybór" : value ? "Zmień leada" : "Wybierz leada"}</Button>
        {value ? <Button type="button" variant="secondary" size="sm" disabled={disabled} onClick={() => { onChange(""); setOpen(false); }}>Odłącz leada</Button> : null}
      </div>
    </div>
    {selected ? <SessionLeadContact lead={selected} /> : <p className="mt-2 text-sm text-on-surface-variant">{value ? "Dane przypisanego leada są niedostępne." : "Możesz też dodać konsultację bez leada."}</p>}
    {open && !disabled ? <div className="mt-4 border-t border-white/10 pt-4">
      <label className="text-sm font-semibold">Szukaj leada<input type="search" maxLength={100} value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} placeholder="Nazwisko, e-mail lub telefon" className="mt-2 h-11 w-full rounded-lg bg-surface-container-lowest px-3 font-normal outline-primary-light" /></label>
      {list.loading ? <p role="status" className="py-4 text-sm text-on-surface-variant">Wyszukiwanie…</p> : list.error ? <div role="alert" className="py-4 text-sm"><p>{list.error}</p><Button type="button" variant="secondary" size="sm" onClick={list.retry}>Spróbuj ponownie</Button></div> : list.data?.items.length ? <ul className="mt-2 max-h-64 overflow-y-auto divide-y divide-white/5">{list.data.items.map(lead => <li key={lead.id}>
        <button type="button" disabled={lead.status === "Converted" || Boolean(lead.clientId)} aria-pressed={String(lead.id) === value} onClick={() => { setChosen(lead); onChange(String(lead.id)); setOpen(false); }} className="flex min-h-14 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-container-high disabled:opacity-50">
          <span><span className="block font-semibold">{leadName(lead)}</span><span className="mt-1 block text-on-surface-variant">{lead.phoneNumber}</span></span><span className="text-xs text-on-surface-muted">{leadStatusLabels[lead.status] ?? "Etap niedostępny"}</span>
        </button>
      </li>)}</ul> : <p className="py-4 text-sm text-on-surface-variant">Nie znaleziono takiej osoby.</p>}
      {list.data && list.data.totalPages > 1 && !list.loading && !list.error ? <PaymentPagination page={list.data.page} pageSize={list.data.pageSize} totalItems={list.data.totalCount} totalPages={list.data.totalPages} onPageChange={setPage} itemLabel="leadów" ariaLabel="Strony wyboru leadów" /> : null}
    </div> : null}
  </section>;
}
