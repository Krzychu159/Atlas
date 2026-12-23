"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/app/components/ui/button";
import { CustomSelect } from "@/app/components/ui/custom-select";
import { TextArea, TextField } from "@/app/components/ui/input";
import { ModalFooter, ModalHeader, ModalOverlay } from "@/app/components/ui/modal";
import { OwnerRemoteSelect } from "@/app/(app)/owner/components/OwnerRemoteSelect";
import { OwnerReadState } from "@/app/(app)/owner/components/OwnerReadState";
import { useOwnerRead } from "@/app/(app)/owner/components/use-owner-read";
import { leadMutationError, leadName, validLeadEmail } from "@/app/lib/lead-forms";
import { getLocations } from "@/app/lib/owner/locations";
import { convertOwnerLead, type ConvertedLead, type LeadDetails } from "@/app/lib/owner/leads";
import { convertTrainerLead } from "@/app/lib/trainer/leads";
import { getTrainerPortalMe } from "@/app/lib/trainer/portal";

export default function LeadConvertModal({ lead, trainerAccess = false, onClose, onConverted }: {
  lead: LeadDetails; trainerAccess?: boolean; onClose: () => void; onConverted: (result: ConvertedLead) => void;
}) {
  const loadLocations = useCallback(async (signal: AbortSignal) => {
    if (!trainerAccess) return (await getLocations(signal)).filter(location => location.isActive).map(location => ({ value: String(location.id), label: location.name || location.city || `Lokalizacja ${location.id}` }));
    const me = await getTrainerPortalMe(signal);
    return (me.locationIds ?? []).map((id, index) => ({ value: String(id), label: me.locationNames?.[index] || `Lokalizacja ${id}` }));
  }, [trainerAccess]);
  const locations = useOwnerRead(`convert-lead-locations:${trainerAccess}`, loadLocations, "Nie udało się pobrać lokalizacji. Spróbuj ponownie.");
  const [locationId, setLocationId] = useState("");
  const [trainerId, setTrainerId] = useState(lead.trainerId ? String(lead.trainerId) : "");
  const [email, setEmail] = useState(lead.email ?? "");
  const [goal, setGoal] = useState("");
  const [notes, setNotes] = useState(lead.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false), mounted = useRef(false), chosenLocation = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (!locations.data || chosenLocation.current) return;
    const latest = [...(lead.consultations ?? [])].sort((a, b) => Date.parse(b.startAt) - Date.parse(a.startAt))[0];
    const preferred = locations.data.find(location => location.value === String(latest?.locationId)) ?? (locations.data.length === 1 ? locations.data[0] : null);
    let active = true;
    void Promise.resolve().then(() => { if (active && !chosenLocation.current && preferred) setLocationId(preferred.value); });
    return () => { active = false; };
  }, [locations.data, lead.consultations]);
  const close = () => { if (!saving.current) onClose(); };
  async function submit(event: React.FormEvent) {
    event.preventDefault(); if (saving.current) return;
    if (!locations.data?.some(location => location.value === locationId)) { setError("Wybierz lokalizację klienta."); return; }
    if (!validLeadEmail(email)) { setError("Podaj poprawny adres e-mail albo zostaw to pole puste."); return; }
    if (lead.clientId || lead.status === "Converted") { setError("Ten lead jest już klientem. Otwórz jego profil."); return; }
    saving.current = true; setBusy(true); setError(null);
    const payload = { locationId: Number(locationId), email: email.trim() || null, goal: goal.trim() || null, notes: notes.trim() || null };
    try {
      const result = trainerAccess ? await convertTrainerLead(lead.id, payload) : await convertOwnerLead(lead.id, { ...payload, trainerId: trainerId ? Number(trainerId) : null });
      if (mounted.current) onConverted(result);
    } catch (error) { if (mounted.current) setError(leadMutationError(error, "convert")); }
    finally { saving.current = false; if (mounted.current) setBusy(false); }
  }
  return <ModalOverlay onClose={close} closeDisabled={busy}>
    <form onSubmit={submit} noValidate role="dialog" aria-modal="true" aria-label="Zrób klientem" className="relative z-10 flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-[var(--radius-xl)] bg-surface-container shadow-ambient">
      <div className="min-h-0 overflow-y-auto p-5 md:p-6">
        <ModalHeader title="Zrób klientem" description={`${leadName(lead)} trafi na listę klientów. W kolejnym kroku wybierzesz pakiet treningowy.`} onClose={close} />
        <OwnerReadState loading={locations.loading} error={locations.error} retry={locations.retry} label="Ładowanie lokalizacji…" />
        <fieldset disabled={busy || locations.loading || Boolean(locations.error)} className="mt-4 grid gap-4">
          <CustomSelect label="Lokalizacja klienta" value={locationId} onChange={value => { chosenLocation.current = true; setLocationId(value); setError(null); }} options={[{ value: "", label: "Wybierz lokalizację", disabled: true }, ...(locations.data ?? [])]} />
          {locations.data?.length === 0 ? <p role="alert" className="text-sm text-error-light">{trainerAccess ? "Nie masz przypisanej lokalizacji. Skontaktuj się z właścicielem studia." : "Dodaj aktywną lokalizację w ustawieniach studia."}</p> : null}
          {!trainerAccess ? <OwnerRemoteSelect kind="trainers" label="Trener" value={trainerId} initialName={lead.trainerFullName ?? undefined} allowAll={false} emptyLabel={lead.trainerId ? "Trener z konsultacji" : "Przypisz później"} locationId={Number(locationId) || undefined} onChange={setTrainerId} /> : null}
          <TextField label="E-mail (opcjonalnie)" type="email" value={email} onChange={setEmail} />
          <TextField label="Cel treningów (opcjonalnie)" value={goal} onChange={setGoal} />
          <TextArea label="Notatka do profilu klienta (opcjonalnie)" value={notes} onChange={setNotes} rows={3} />
        </fieldset>
        {error ? <p role="alert" className="mt-4 text-sm text-error-light">{error}</p> : null}
      </div>
      <ModalFooter><Button type="button" variant="secondary" disabled={busy} onClick={close}>Anuluj</Button><Button type="submit" disabled={busy || locations.loading || Boolean(locations.error) || !locations.data?.length}>{busy ? "Dodawanie do klientów…" : "Zrób klientem"}</Button></ModalFooter>
    </form>
  </ModalOverlay>;
}
