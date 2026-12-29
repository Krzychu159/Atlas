"use client";

import { useState, type ReactNode } from "react";
import { ClipboardList, Dumbbell, Info, ReceiptText, RotateCcw, Ruler, UserRound } from "lucide-react";
import { ProfileTabs } from "@/app/components/ui/profile-hero";
import { Action, Dialog, coachingToast as toast } from "./CoachingUI";
import { InformationTab, MeasurementsTab } from "./CoachingDetails";
import TrainingWorkspace from "./TrainingWorkspace";
import { useCoachingDemo } from "./use-coaching-demo";
import { useClientCoachingVisits } from "./coaching-visits";
import type { CoachingRole } from "./demo-data";
import s from "./coaching.module.css";

export type CoachingSection = "profile" | "training" | "info" | "measurements";

export default function ClientCoachingWorkspace({ storageKey, role, profileHref, children, readOnly = false, clientId, clientName, author, organization, initialVisitId, initialSection, renderHeader }: {
  storageKey: string; role: CoachingRole; profileHref: string; children: ReactNode; readOnly?: boolean;
  clientName: string; initialSection: CoachingSection; renderHeader: (navigation: ReactNode) => ReactNode;
  clientId: number; author: string; organization: string; initialVisitId?: number;
}) {
  const { data, update, reset, persistent } = useCoachingDemo(storageKey, "strength");
  const [section, setSection] = useState(initialSection);
  const [resetOpen, setResetOpen] = useState(false);
  const calendar = useClientCoachingVisits(clientId, clientName, role, initialVisitId);

  function navigate(next: CoachingSection) {
    setSection(next);
    const url = new URL(window.location.href);
    url.searchParams.set("section", next);
    window.history.replaceState(null, "", url);
  }
  const navigation = <ProfileTabs label="Sekcje klienta" tabs={[
    ...([
      { key: "profile", label: "Profil", icon: <UserRound size={14} /> },
      { key: "training", label: "Treningi", icon: <Dumbbell size={14} /> },
      { key: "info", label: "Informacje", icon: <ClipboardList size={14} /> },
      { key: "measurements", label: "Pomiary", icon: <Ruler size={14} /> },
    ] as const).map(item => ({ href: `${profileHref}?section=${item.key}`, label: item.label, icon: item.icon, active: section === item.key, onSelect: () => navigate(item.key) })),
    { href: `${profileHref}/payments`, label: "Płatności", icon: <ReceiptText size={14} />, active: false },
  ]} />;

  return <>
    {renderHeader(navigation)}
    {section === "profile" ? children : <section className={`${s.workspace} ${s.integrated}`} aria-label="Treningi, informacje i pomiary klienta">
      <div className={s.demoBar}><span className={s.demoBadge}>Demo</span><span>Dane przykładowe · {persistent ? "zapis w tej przeglądarce" : "zapis tylko do zamknięcia strony"}</span><button type="button" className={s.textButton} onClick={() => setResetOpen(true)} disabled={!data || readOnly}><RotateCcw size={11} />Przywróć przykład</button></div>
      {!data ? <div className={s.empty} role="status">Przygotowujemy przykładową dokumentację…</div> : <>
        {readOnly ? <div className={s.notice}><Info size={15} />Klient jest zarchiwizowany. Przykładowa dokumentacja jest dostępna do wglądu.</div> : null}
        <fieldset disabled={readOnly} className={s.readOnly}>
          {section === "training" ? <TrainingWorkspace data={data} update={update} author={author} persistent={persistent} clientName={clientName} openInfo={() => navigate("info")} visits={calendar.visits} loading={calendar.loading} visitsError={calendar.error} retryVisits={calendar.retry} initialVisitId={initialVisitId} organization={organization} /> : null}
          {section === "info" ? <InformationTab data={data} update={update} author={author} /> : null}
          {section === "measurements" ? <MeasurementsTab data={data} update={update} author={author} /> : null}
        </fieldset>
      </>}
      {resetOpen ? <Dialog title="Przywrócić przykładowe dane?" description="Usuniesz zmiany wprowadzone w demie dla tego klienta." onClose={() => setResetOpen(false)} footer={<><Action onClick={() => setResetOpen(false)}>Zachowaj zmiany</Action><Action danger onClick={() => { reset(); setResetOpen(false); toast.success("Przykładowe dane przywrócone."); }}>Przywróć przykład</Action></>}><p className={s.body}>Przywrócenie przykładu nie zmieni wizyt w grafiku, pakietów ani płatności klienta.</p></Dialog> : null}
    </section>}
  </>;
}
