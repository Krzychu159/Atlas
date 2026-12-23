"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CalendarPlus, Pencil, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { ConfirmDialog } from "@/app/components/ui/confirm-dialog";
import { showAppSuccess } from "@/app/components/ui/app-toast";
import { OwnerReadState } from "@/app/(app)/owner/components/OwnerReadState";
import { useOwnerRead } from "@/app/(app)/owner/components/use-owner-read";
import { useListReturnHref } from "@/app/(app)/owner/components/list-url-state";
import { getSessionStatusLabel } from "@/app/(app)/owner/schedule/session-utils";
import { archiveLead, getOwnerLead, type ConvertedLead } from "@/app/lib/owner/leads";
import { getTrainerLead } from "@/app/lib/trainer/leads";
import { leadMutationError, leadName } from "@/app/lib/lead-forms";
import LeadContactLinks from "./LeadContactLinks";
import LeadFormModal from "./LeadFormModal";
import LeadConvertModal from "./LeadConvertModal";
import LeadStatusBadge from "./LeadStatusBadge";

export default function LeadDetailsPage(props: { id: number; trainerAccess?: boolean }) {
  return <Suspense><DetailsContent {...props} /></Suspense>;
}
function DetailsContent({ id, trainerAccess = false }: { id: number; trainerAccess?: boolean }) {
  const base = trainerAccess ? "/trainer" : "/owner", router = useRouter(), params = useSearchParams();
  const validId = Number.isSafeInteger(id) && id > 0;
  const load = useCallback((signal: AbortSignal) => trainerAccess ? getTrainerLead(id, signal) : getOwnerLead(id, signal), [id, trainerAccess]);
  const details = useOwnerRead(`${base}/leads/${id}`, load, "Nie udało się pobrać danych leada. Może być już niedostępny.", 0, 0, validId);
  const lead = details.data;
  const [editing, setEditing] = useState(false), [converting, setConverting] = useState(params.get("action") === "client"), [archiving, setArchiving] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const saving = useRef(false), mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const returnHref = useListReturnHref(`${base}/leads`);
  function closeConvert() {
    setConverting(false);
    if (params.get("action") === "client") router.replace(`${base}/leads/${id}`, { scroll: false });
  }
  function converted(result: ConvertedLead) {
    if (!Number.isSafeInteger(result.clientId) || result.clientId <= 0) { details.retry(); closeConvert(); return; }
    showAppSuccess("Lead jest już klientem. Możesz teraz wybrać pakiet.");
    router.push(`${base}/clients/${result.clientId}`);
  }
  async function remove() {
    if (saving.current || !lead || trainerAccess) return;
    saving.current = true; setBusy(true); setError(null);
    try { await archiveLead(lead.id); if (mounted.current) { showAppSuccess("Usunięto leada z listy."); router.push(returnHref); } }
    catch (error) { if (mounted.current) setError(leadMutationError(error, "archive")); }
    finally { saving.current = false; if (mounted.current) setBusy(false); }
  }
  const consultations = [...(lead?.consultations ?? [])].sort((a, b) => Date.parse(b.startAt) - Date.parse(a.startAt));
  return <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 pb-10">
    <Link href={returnHref} prefetch={false} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary-light"><ArrowLeft size={17} aria-hidden="true" />Leady</Link>
    <OwnerReadState loading={details.loading} error={validId ? details.error : "Nie znaleziono takiego leada."} retry={details.retry} label="Ładowanie danych leada…" />
    {lead ? <>
      <header className="card-shell p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0"><p className="text-label text-primary-light">Lead</p><h1 className="mt-2 break-words font-display text-3xl font-semibold">{leadName(lead)}</h1><div className="mt-3"><LeadStatusBadge status={lead.status} /></div></div>
          <div className="flex flex-wrap gap-2">
            {!trainerAccess ? <Button variant="secondary" icon={<Pencil size={16} />} onClick={() => setEditing(true)}>Edytuj dane</Button> : null}
            {lead.clientId ? <Link href={`${base}/clients/${lead.clientId}`} prefetch={false} className="inline-flex min-h-12 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary">Zobacz klienta</Link> : lead.status !== "Converted" ? <>
              {!trainerAccess ? <Link href={`/owner/schedule?leadId=${lead.id}`} prefetch={false} className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-surface-container px-4 text-sm font-semibold text-primary-light"><CalendarPlus size={16} />Umów konsultację</Link> : null}
              <Button icon={<UserPlus size={16} />} onClick={() => setConverting(true)}>Zrób klientem</Button>
            </> : null}
          </div>
        </div>
        <div className="mt-3"><LeadContactLinks lead={lead} /></div>
        <dl className="mt-3 grid gap-4 text-sm sm:grid-cols-3"><div><dt className="text-on-surface-muted">Trener</dt><dd className="mt-1 font-semibold">{lead.trainerFullName || "Nie przypisano"}</dd></div><div><dt className="text-on-surface-muted">Źródło kontaktu</dt><dd className="mt-1">{lead.source === "Meta" ? "Kampania Meta" : "Kontakt bezpośredni"}</dd></div>{lead.campaign ? <div><dt className="text-on-surface-muted">Kampania</dt><dd className="mt-1 break-words">{lead.campaign}</dd></div> : null}</dl>
      </header>
      {lead.notes ? <section className="card-shell p-5"><h2 className="font-semibold">Notatka</h2><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-on-surface-variant">{lead.notes}</p></section> : null}
      <section className="card-shell p-5"><h2 className="text-lg font-semibold">Konsultacje</h2>{consultations.length ? <ul className="mt-3 divide-y divide-white/5">{consultations.map(consultation => <li key={consultation.sessionId} className="flex flex-wrap items-center justify-between gap-3 py-4">
        <div className="text-sm"><p className="font-semibold">{dateLabel(consultation.startAt)}–{timeLabel(consultation.endAt)}</p><p className="mt-1 text-on-surface-variant">{consultation.trainerFullName || "Trener"} · {consultation.locationName || "Lokalizacja"}</p><p className="mt-1 text-on-surface-muted">{getSessionStatusLabel(consultation.status)}</p></div>
        <Link href={`${base}/schedule?sessionId=${consultation.sessionId}&date=${consultation.startAt.slice(0, 10)}`} prefetch={false} className="inline-flex min-h-11 items-center rounded-lg bg-surface-container px-4 text-sm font-semibold text-primary-light">Szczegóły konsultacji</Link>
      </li>)}</ul> : <p className="mt-3 text-sm text-on-surface-variant">Ten lead nie ma jeszcze umówionej konsultacji.</p>}</section>
      {!trainerAccess ? <div><Button variant="danger" icon={<Trash2 size={16} />} onClick={() => { setError(null); setArchiving(true); }}>Usuń z listy</Button></div> : null}
      {editing && !trainerAccess ? <LeadFormModal lead={lead} onClose={() => setEditing(false)} onSaved={saved => { setEditing(false); details.setData(current => current ? { ...current, ...saved } : undefined); details.retry(); }} /> : null}
      {converting && !lead.clientId && lead.status !== "Converted" ? <LeadConvertModal lead={lead} trainerAccess={trainerAccess} onClose={closeConvert} onConverted={converted} /> : null}
      {archiving && !trainerAccess ? <ConfirmDialog title="Usunąć leada z listy?" description="Lead zniknie z listy. Historia dotychczasowych konsultacji zostanie zachowana." confirmLabel="Usuń z listy" busyLabel="Usuwanie…" busy={busy} tone="danger" error={error} onConfirm={() => void remove()} onClose={() => { if (!saving.current) setArchiving(false); }} /> : null}
    </> : null}
  </div>;
}
function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Termin niedostępny" : new Intl.DateTimeFormat("pl-PL", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Warsaw" }).format(date);
}
function timeLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("pl-PL", { timeStyle: "short", timeZone: "Europe/Warsaw" }).format(date);
}
