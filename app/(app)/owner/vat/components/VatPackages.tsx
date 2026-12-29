"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { Button } from "@/app/components/ui/button";
import { TextField } from "@/app/components/ui/input";
import { PaymentPagination } from "@/app/components/payments/PaymentPagination";
import { getVatPackages, type VatPackage } from "@/app/lib/owner/vat";
import { vatRateSourceLabel } from "@/app/lib/owner/vat-utils";
import { OwnerReadState } from "../../components/OwnerReadState";
import { useOwnerRead } from "../../components/use-owner-read";

export function VatPackages({ revision, onEdit }: { revision: number; onEdit: (item: VatPackage) => void }) {
  const load = useCallback((signal: AbortSignal) => getVatPackages(signal), []);
  const read = useOwnerRead(`vat-packages:${revision}`, load, "Nie udało się pobrać stawek VAT pakietów.");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const filtered = read.data?.filter(item => item.name.toLocaleLowerCase("pl-PL").includes(search.trim().toLocaleLowerCase("pl-PL"))) ?? [];
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / 25)));
  return <section className="card-shell min-w-0 overflow-hidden"><div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-end sm:justify-between"><div><h2 className="text-lg font-semibold">Stawki VAT pakietów</h2><p className="mt-2 max-w-[680px] text-sm leading-6 text-on-surface-muted">Ustawienia dotyczą wszystkich firm studia. Zmiana stawki przelicza również wcześniejsze wpłaty. Ręczna stawka wpłaty ma pierwszeństwo przed ustawieniem pakietu.</p></div><TextField label="Szukaj pakietu" value={search} onChange={value => { setSearch(value); setPage(1); }} className="w-full shrink-0 sm:w-64" /></div>
    <OwnerReadState loading={read.loading} error={read.error} retry={read.retry} label="Pobieranie stawek VAT…" />
    {read.data && !read.loading && !read.error ? filtered.length ? <>
      <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm"><caption className="sr-only">Stawki VAT pakietów we wszystkich firmach studia</caption><thead className="bg-surface-container-low text-xs text-on-surface-muted"><tr>{["Pakiet", "Stawka VAT", "Źródło stawki", "Działania"].map(label => <th scope="col" key={label} className="px-4 py-3 font-medium">{label}</th>)}</tr></thead><tbody className="divide-y divide-white/5">{filtered.slice((currentPage - 1) * 25, currentPage * 25).map(item => <tr key={item.packageId}><th scope="row" className="max-w-[360px] break-words px-4 py-3 text-left font-medium"><Link href={`/owner/packages/${item.packageId}`} className="text-primary-light hover:underline">{item.name}</Link><p className="mt-1 text-xs font-normal text-on-surface-muted">{item.billingMode === "PeriodBased" ? "Usługa okresowa" : "Pakiet wejść"}</p></th><td className="px-4 py-3 font-semibold">{item.effectiveVatRate}%</td><td className="px-4 py-3 text-xs text-on-surface-muted">{vatRateSourceLabel(item.rateSource)}</td><td className="px-4 py-3"><Button type="button" size="sm" variant="secondary" onClick={() => onEdit(item)} aria-label={`Zmień stawkę VAT pakietu ${item.name}`}>Zmień stawkę</Button></td></tr>)}</tbody></table></div>
      <PaymentPagination page={currentPage} pageSize={25} totalItems={filtered.length} onPageChange={setPage} itemLabel="pakietów" ariaLabel="Strony stawek VAT pakietów" />
    </> : <p className="px-5 pb-5 text-sm text-on-surface-muted">{search ? "Nie znaleziono pakietów pasujących do wyszukiwania." : "Brak pakietów do wyświetlenia."}</p> : null}
  </section>;
}
