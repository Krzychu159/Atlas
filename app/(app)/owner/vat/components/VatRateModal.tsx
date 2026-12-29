"use client";

import { useRef, useState, type FormEvent } from "react";
import { Percent } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { CustomSelect } from "@/app/components/ui/custom-select";
import { ModalFooter, ModalHeader, ModalOverlay } from "@/app/components/ui/modal";
import { showAppSuccess } from "@/app/components/ui/app-toast";
import { getErrorMessage } from "@/app/lib/backend";
import { updateVatPackageRate, updateVatPaymentRate, type VatPackage, type VatSale } from "@/app/lib/owner/vat";
import { formatVatPaymentDate, isVatRate, VAT_RATES, vatRateSourceLabel } from "@/app/lib/owner/vat-utils";
import { VatForecastNotice } from "./VatForecastNotice";

export type VatRateTarget = { kind: "package"; item: VatPackage } | { kind: "payment"; sale: VatSale };

export function VatRateModal({ target, onClose, onSaved }: { target: VatRateTarget; onClose: () => void; onSaved: () => void }) {
  const initialRate = target.kind === "package" ? target.item.vatRate : target.sale.rateSource === "Payment" ? target.sale.rate : null;
  const [rate, setRate] = useState(initialRate === null ? "" : String(initialRate));
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = useRef(false);
  const currentRate = target.kind === "package" ? target.item.effectiveVatRate : target.sale.rate;
  const source = target.kind === "package" ? target.item.rateSource : target.sale.rateSource;
  const title = target.kind === "package" ? target.item.name : `${target.sale.clientName || "Wpłata klienta"} · ${formatVatPaymentDate(target.sale.date)}`;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (active.current || !confirmed) return;
    const next = rate === "" ? null : Number(rate);
    if (next !== null && !isVatRate(next)) { setError("Wybierz stawkę VAT z listy."); return; }
    active.current = true; setSaving(true); setError(null);
    try {
      if (target.kind === "package") await updateVatPackageRate(target.item.packageId, next);
      else {
        if (target.sale.kind !== "Payment" || !target.sale.paymentId) throw new Error("Stawkę możesz zmienić tylko przy wpłacie. Odśwież prognozę.");
        await updateVatPaymentRate(target.sale.paymentId, next);
      }
      onSaved(); showAppSuccess("Stawka VAT zapisana. Prognoza zostanie odświeżona."); onClose();
    } catch (reason) { setError(getErrorMessage(reason, "Nie udało się zapisać stawki VAT. Spróbuj ponownie.")); }
    finally { active.current = false; setSaving(false); }
  }

  return <ModalOverlay onClose={saving ? undefined : onClose}>
    <form onSubmit={submit} className="relative z-10 flex max-h-full w-full max-w-[640px] flex-col overflow-hidden rounded-[var(--radius-xl)] border border-white/8 bg-surface-container shadow-ambient">
      <fieldset disabled={saving} className="min-h-0 min-w-0 overflow-y-auto p-5 md:p-6">
        <ModalHeader title={target.kind === "package" ? "Stawka VAT pakietu" : "Stawka VAT wpłaty"} description={title} icon={<Percent size={20} />} onClose={onClose} />
        <div className="mt-5"><VatForecastNotice /></div>
        <p className="my-5 text-sm text-on-surface-variant">Obecnie: <strong>{currentRate}%</strong> · {vatRateSourceLabel(source)}</p>
        <CustomSelect label="Stawka VAT" value={rate} onChange={setRate} options={[{ value: "", label: "Automatyczna" }, ...VAT_RATES.map(value => ({ value: String(value), label: `${value}%` }))]} />
        <p className="mt-3 text-xs leading-5 text-on-surface-muted">{target.kind === "package" ? "Ustawienie dotyczy wszystkich firm studia i wszystkich wpłat za ten pakiet, również wcześniejszych. Ręczna stawka pojedynczej wpłaty ma pierwszeństwo." : "Ustawienie dotyczy tej wpłaty. Stawka automatyczna przywraca ustawienie pakietu lub stawkę domyślną."} Zmiana prognozy nie zmienia wystawionego paragonu.</p>
        <label className="mt-5 flex items-start gap-3 rounded-[var(--radius-lg)] bg-warning/10 p-4 text-sm leading-5 text-on-surface-variant"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-primary" required />Rozumiem, że zmiana może wpłynąć na wcześniejsze miesiące, zwroty i nadwyżki przenoszone dalej.</label>
        {error ? <p role="alert" className="mt-4 text-sm text-error-light">{error}</p> : null}
      </fieldset>
      <ModalFooter><Button type="button" variant="secondary" disabled={saving} onClick={onClose}>Anuluj</Button><Button type="submit" disabled={saving || !confirmed}>{saving ? "Zapisywanie…" : "Zapisz stawkę VAT"}</Button></ModalFooter>
    </form>
  </ModalOverlay>;
}
