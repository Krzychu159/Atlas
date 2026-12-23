"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/app/components/ui/button";
import { CustomSelect } from "@/app/components/ui/custom-select";
import { TextArea, TextField } from "@/app/components/ui/input";
import { ModalFooter, ModalHeader, ModalOverlay } from "@/app/components/ui/modal";
import { showAppSuccess } from "@/app/components/ui/app-toast";
import { leadForm, leadMutationError, toLeadPayload, toLeadUpdatePayload, validateLeadForm, type LeadFormErrors } from "@/app/lib/lead-forms";
import { createLead, leadStatusLabels, updateLead, type Lead } from "@/app/lib/owner/leads";

export default function LeadFormModal({ lead, onClose, onSaved }: { lead?: Lead | null; onClose: () => void; onSaved: (lead: Lead) => void }) {
  const [form, setForm] = useState(() => leadForm(lead));
  const [errors, setErrors] = useState<LeadFormErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false), mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const close = () => { if (!saving.current) onClose(); };
  const update = <Key extends keyof typeof form>(key: Key, value: (typeof form)[Key]) => {
    setForm(current => ({ ...current, [key]: value })); setErrors(current => ({ ...current, [key]: undefined })); setError(null);
  };
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving.current) return;
    const invalid = validateLeadForm(form); setErrors(invalid);
    if (Object.keys(invalid).length) { setError("Popraw zaznaczone pola."); return; }
    saving.current = true; setBusy(true); setError(null);
    try {
      const saved = lead ? await updateLead(lead.id, toLeadUpdatePayload(form)) : await createLead(toLeadPayload(form));
      if (!mounted.current) return;
      showAppSuccess(lead ? "Dane kontaktowe zostały zapisane." : "Lead czeka na kontakt.");
      onSaved(saved);
    } catch (error) { if (mounted.current) setError(leadMutationError(error, "save")); }
    finally { saving.current = false; if (mounted.current) setBusy(false); }
  }
  return <ModalOverlay onClose={close} closeDisabled={busy}>
    <form onSubmit={submit} noValidate role="dialog" aria-modal="true" aria-label={lead ? "Edytuj dane leada" : "Dodaj leada"} className="relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-[var(--radius-xl)] bg-surface-container shadow-ambient">
      <div className="min-h-0 overflow-y-auto p-5 md:p-6">
        <ModalHeader title={lead ? "Edytuj dane leada" : "Dodaj leada"} description="Wpisz dane osoby zainteresowanej treningami, aby umówić konsultację." onClose={close} />
        <fieldset disabled={busy} className="mt-5 grid gap-4 sm:grid-cols-2">
          <TextField label="Imię" value={form.firstName} onChange={value => update("firstName", value)} required autoComplete="given-name" maxLength={100} error={errors.firstName ?? null} />
          <TextField label="Nazwisko" value={form.lastName} onChange={value => update("lastName", value)} required autoComplete="family-name" maxLength={100} error={errors.lastName ?? null} />
          <TextField label="Telefon" type="tel" value={form.phoneNumber} onChange={value => update("phoneNumber", value)} placeholder="+48 600 100 200" required autoComplete="tel" error={errors.phoneNumber ?? null} />
          <TextField label="E-mail (opcjonalnie)" type="email" value={form.email} onChange={value => update("email", value)} autoComplete="email" error={errors.email ?? null} />
          <CustomSelect label="Źródło kontaktu" value={form.source} onChange={value => update("source", value as Lead["source"])} options={[{ value: "Manual", label: "Kontakt bezpośredni" }, { value: "Meta", label: "Kampania Meta" }]} />
          <TextField label="Nazwa kampanii (opcjonalnie)" value={form.campaign} onChange={value => update("campaign", value)} />
          {lead && lead.status !== "Converted" ? <CustomSelect className="sm:col-span-2" label="Etap kontaktu" value={form.status} onChange={value => update("status", value as Lead["status"])} options={(["New", "Scheduled", "Rejected"] as const).map(value => ({ value, label: leadStatusLabels[value] }))} /> : null}
          <TextArea label="Notatka (opcjonalnie)" value={form.notes} onChange={value => update("notes", value)} rows={3} className="sm:col-span-2" />
        </fieldset>
        {error ? <p role="alert" className="mt-4 text-sm text-error-light">{error}</p> : null}
      </div>
      <ModalFooter><Button type="button" variant="secondary" disabled={busy} onClick={close}>Anuluj</Button><Button type="submit" disabled={busy}>{busy ? "Zapisywanie…" : lead ? "Zapisz zmiany" : "Dodaj leada"}</Button></ModalFooter>
    </form>
  </ModalOverlay>;
}
