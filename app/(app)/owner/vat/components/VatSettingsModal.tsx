"use client";

import { useRef, useState, type FormEvent } from "react";
import { Building2 } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { TextField } from "@/app/components/ui/input";
import { ModalFooter, ModalHeader, ModalOverlay } from "@/app/components/ui/modal";
import { getErrorMessage } from "@/app/lib/backend";
import { showAppSuccess } from "@/app/components/ui/app-toast";
import { updateVatSettings, type VatLegalEntity } from "@/app/lib/owner/vat";
import { vatSettingsError, vatSettingsForm, vatSettingsPayload } from "@/app/lib/owner/vat-utils";
import { VatForecastNotice } from "./VatForecastNotice";

export function VatSettingsModal({ company, onClose, onSaved }: { company: VatLegalEntity; onClose: () => void; onSaved: (company: VatLegalEntity) => void }) {
  const [form, setForm] = useState(() => vatSettingsForm(company));
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (active.current || !confirmed) return;
    const invalid = vatSettingsError(form);
    if (invalid) { setError(invalid); return; }
    active.current = true; setSaving(true); setError(null);
    try {
      const saved = await updateVatSettings(company.legalEntityId, vatSettingsPayload(form));
      onSaved(saved);
      showAppSuccess("Ustawienia VAT zapisane. Prognoza zostanie odświeżona.");
      onClose();
    } catch (reason) { setError(getErrorMessage(reason, "Nie udało się zapisać ustawień VAT. Spróbuj ponownie.")); }
    finally { active.current = false; setSaving(false); }
  }

  return <ModalOverlay onClose={saving ? undefined : onClose}>
    <form onSubmit={submit} className="relative z-10 flex max-h-full w-full max-w-[680px] flex-col overflow-hidden rounded-[var(--radius-xl)] border border-white/8 bg-surface-container shadow-ambient">
      <fieldset disabled={saving} className="min-h-0 min-w-0 overflow-y-auto p-5 md:p-6">
        <ModalHeader title="Ustawienia VAT" description={company.legalEntityName} icon={<Building2 size={20} />} onClose={onClose} />
        <div className="mt-5"><VatForecastNotice /></div>
        <label className="mt-5 flex items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={form.enabled} onChange={event => setForm(current => ({ ...current, enabled: event.target.checked }))} className="h-4 w-4 accent-primary" />Firma rozlicza VAT</label>
        <fieldset disabled={!form.enabled} className="mt-5 grid min-w-0 gap-4 disabled:opacity-50 sm:grid-cols-2">
          <TextField type="month" label="Pierwszy miesiąc VAT" value={form.from} required={form.enabled} onChange={from => setForm(current => ({ ...current, from }))} />
          <TextField type="month" label="Ostatni miesiąc VAT (opcjonalnie)" value={form.until} min={form.from || undefined} onChange={until => setForm(current => ({ ...current, until }))} />
          <TextField label="Nadwyżka z poprzedniego rozliczenia (zł)" value={form.opening} inputMode="decimal" className="sm:col-span-2" onChange={opening => setForm(current => ({ ...current, opening }))} />
        </fieldset>
        <p className="mt-3 text-xs leading-5 text-on-surface-muted">Nadwyżka pomniejszy VAT w pierwszym wskazanym miesiącu. Jeśli firma kończy rozliczanie VAT, uzupełnij ostatni miesiąc. Wyłączenie opcji powyżej usuwa okres rozliczania VAT z prognozy.</p>
        <label className="mt-5 flex items-start gap-3 rounded-[var(--radius-lg)] bg-warning/10 p-4 text-sm leading-5 text-on-surface-variant"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-primary" required />Rozumiem, że zmiana przeliczy prognozy wcześniejszych miesięcy i nadwyżki przenoszone na kolejne miesiące.</label>
        {error ? <p role="alert" className="mt-4 text-sm text-error-light">{error}</p> : null}
      </fieldset>
      <ModalFooter><Button type="button" variant="secondary" disabled={saving} onClick={onClose}>Anuluj</Button><Button type="submit" disabled={saving || !confirmed}>{saving ? "Zapisywanie…" : "Zapisz ustawienia VAT"}</Button></ModalFooter>
    </form>
  </ModalOverlay>;
}
