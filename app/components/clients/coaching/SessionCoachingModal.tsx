"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Dumbbell } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { useCurrentUser } from "@/app/components/current-user-provider";
import { Dialog } from "./CoachingUI";
import TrainingWorkspace from "./TrainingWorkspace";
import { useCoachingDemo } from "./use-coaching-demo";
import { coachingStorageKey, sessionVisits, type CoachingSession } from "./coaching-visits";
import { type CoachingRole, type CoachingVisit } from "./demo-data";
import s from "./coaching.module.css";

export function SessionCoachingButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return <div className={s.calendarLaunch}><div><strong>Ćwiczenia i wyniki klientów</strong><span>Przygotuj ćwiczenia na tę wizytę lub zapisz wykonane serie i obciążenia.</span></div><Button type="button" variant="secondary" size="sm" disabled={disabled} onClick={onClick} icon={<Dumbbell size={16} />}>Otwórz zapis treningu</Button></div>;
}
export default function SessionCoachingModal({ session, role, readOnly = false, onClose }: { session: CoachingSession; role: CoachingRole; readOnly?: boolean; onClose: () => void }) {
  const visits = sessionVisits(session);
  const [selected, setSelected] = useState(visits[0]?.clientId);
  const visit = visits.find(item => item.clientId === selected) ?? visits[0];
  return <Dialog wide title="Przebieg treningu" description="Wybierz uczestnika i uzupełnij wykonane ćwiczenia, powtórzenia oraz obciążenia." onClose={onClose}>
    <div className={s.calendarDemo}><span className={s.demoBadge}>Demo</span><span>Przykładowe ćwiczenia i wyniki · zapis w tej przeglądarce</span></div>
    <div className={s.participantTabs} aria-label="Wybierz uczestnika treningu">{visits.map(item => <button key={item.clientId} type="button" aria-pressed={visit?.clientId === item.clientId} onClick={() => setSelected(item.clientId)}>{item.clientName}</button>)}</div>
    {visit ? <VisitWorkspace key={visit.clientId} visit={visit} role={role} readOnly={readOnly} /> : <p className={s.empty}>Do tej wizyty nie przypisano klientów.</p>}
  </Dialog>;
}
function VisitWorkspace({ visit, role, readOnly }: { visit: CoachingVisit; role: CoachingRole; readOnly: boolean }) {
  const { user } = useCurrentUser();
  const organization = user?.organizationId ? `org-${user.organizationId}` : `account-${user?.id}`;
  const { data, update, persistent } = useCoachingDemo(coachingStorageKey(organization, visit.clientId), "strength");
  return <>
    <div className={s.calendarProfile}><strong>{visit.clientName}</strong><Link href={`/${role}/clients/${visit.clientId}?section=training&visit=${visit.sessionId}`}>Otwórz w profilu klienta<ArrowUpRight size={13} /></Link></div>
    {readOnly ? <p className={s.notice}>Ta dokumentacja jest dostępna do wglądu.</p> : null}
    {data ? <fieldset disabled={readOnly} className={s.readOnly}><TrainingWorkspace data={data} update={update} author={user?.fullName || "Trener"} persistent={persistent} clientName={visit.clientName} visits={[visit]} fixedVisit={visit} organization={organization} /></fieldset> : <p className={s.empty}>Wczytujemy dokumentację…</p>}
  </>;
}
