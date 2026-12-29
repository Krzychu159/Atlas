"use client";

import { useState } from "react";
import { countLabel } from "@/app/lib/formatters/plural";
import { CalendarDays, Check, ChevronRight, Copy, Dumbbell, History, Layers2, Pencil, Plus, ShieldCheck } from "lucide-react";
import { Action, Dialog, EmptyState, Field, coachingToast as toast } from "./CoachingUI";
import { WorkoutEditor } from "./WorkoutEditor";
import { WorkoutDetails, ProgressView } from "./WorkoutHistory";
import ClientPlanEditor, { blankPlan } from "./ClientPlanEditor";
import { usePlanLibrary } from "./use-plan-library";
import { allWorkouts, clonePlan, defaultVisit, formatDate, newId, saveVisitWorkout, visitKey, visitLabel, visitReadOnly, workoutForVisit, workoutStats, type ClientPlan, type CoachingData, type CoachingVisit, type Workout, type WorkoutTemplate } from "./demo-data";
import s from "./coaching.module.css";

type Update = (change: (previous: CoachingData) => CoachingData) => void;
const stateLabel = (workout?: Workout) => !workout ? "Do przygotowania" : workout.status === "prepared" ? "Trening przygotowany" : workout.status === "draft" ? "W trakcie zapisu" : workout.status === "partial" ? "Zapis częściowy" : "Zapisany trening";

export default function TrainingWorkspace({ data, update, author, persistent, clientName, openInfo, visits, loading = false, visitsError = false, retryVisits, initialVisitId, fixedVisit, organization }: {
  data: CoachingData; update: Update; author: string; persistent: boolean; clientName: string; openInfo?: () => void;
  visits: CoachingVisit[]; loading?: boolean; visitsError?: boolean; retryVisits?: () => void;
  initialVisitId?: number; fixedVisit?: CoachingVisit; organization: string;
}) {
  const [view, setView] = useState<"entry" | "plan" | "history" | "progress">("entry");
  const [selectedVisit, setSelectedVisit] = useState<number | undefined>(initialVisitId);
  const [routineChoices, setRoutineChoices] = useState<Record<string, string>>({});
  const [editingPlan, setEditingPlan] = useState<ClientPlan | null>(null);
  const [libraryEditingId, setLibraryEditingId] = useState<string | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [templateName, setTemplateName] = useState<string | null>(null);
  const [detail, setDetail] = useState<Workout | null>(null);
  const [focused, setFocused] = useState(false);
  const [editingRecord, setEditingRecord] = useState<string | null>(null);
  const [replacement, setReplacement] = useState<WorkoutTemplate | null>(null);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const library = usePlanLibrary(organization);
  const visit = fixedVisit ?? (selectedVisit !== undefined ? visits.find(item => item.sessionId === selectedVisit) : defaultVisit(visits));
  const key = visit ? visitKey(visit) : "";
  const saved = data.visitWorkouts[key];
  const routine = data.plan.routines.find(item => item.id === routineChoices[key]);
  const workout = visit ? workoutForVisit(data, visit, routine) : null;
  const history = allWorkouts(data);
  const finished = saved?.status === "completed" || saved?.status === "partial";
  const locked = Boolean(visit && visitReadOnly(visit));
  const readOnly = locked || (finished && editingRecord !== key);
  const last = history.find(item => item.status === "completed" || item.status === "partial");
  const outstanding = Object.values(data.visitWorkouts).filter(item => item.status === "draft" && item.visit && (!fixedVisit || item.visit.sessionId === fixedVisit.sessionId));

  function chooseVisit(id: number) {
    setSelectedVisit(id); setEditingRecord(null); setView("entry");
    if (!fixedVisit) { const url = new URL(window.location.href); url.searchParams.set("visit", String(id)); window.history.replaceState(null, "", url); }
  }
  function changeWorkout(next: Workout) {
    if (!visit || locked) return;
    update(previous => saveVisitWorkout(previous, visit, { ...next, status: "draft" }));
  }
  function finishWorkout(next: Workout) {
    if (!visit || locked) return;
    update(previous => saveVisitWorkout(previous, visit, next));
    setEditingRecord(null); setFocused(false); toast.success("Wyniki treningu zapisane.");
  }
  function newPlan() { setLibraryEditingId(null); setEditingPlan(blankPlan(author)); }
  function editPlan() { setLibraryEditingId(null); setEditingPlan(structuredClone(data.plan)); }
  const editor = workout && visit ? <>
    {readOnly ? <div className={s.recordBanner}><span>{locked ? "Ta wizyta lub udział klienta są odwołane. Zapis jest dostępny do wglądu." : "Wyniki zapisane. Wybierz „Edytuj zapis”, aby je uzupełnić lub poprawić."}</span>{!locked ? <Action onClick={() => setEditingRecord(key)}><Pencil size={13} />Edytuj zapis</Action> : null}</div> : null}
    <fieldset disabled={readOnly} className={s.readOnly}><WorkoutEditor key={key} workout={workout} persistent={persistent} preview={!saved} onChange={changeWorkout} onFinish={finishWorkout} onFocus={focused ? undefined : () => setFocused(true)} onDiscard={() => { update(previous => { const next = { ...previous.visitWorkouts }; delete next[key]; return { ...previous, visitWorkouts: next }; }); setFocused(false); setEditingRecord(null); }} /></fieldset>
  </> : null;
  const toolbar = workout ? <div className={s.trainingToolbar}>
    <div className={s.templateSelector}><select className={s.templateSelect} aria-label="Trening na tę wizytę" value={saved?.templateId ?? workout.templateId} disabled={Boolean(saved) || locked} onChange={event => setRoutineChoices(previous => ({ ...previous, [key]: event.target.value }))}>
      {saved && !data.plan.routines.some(item => item.id === saved.templateId) ? <option value={saved.templateId}>{saved.name}</option> : null}{data.plan.routines.map(item => <option key={item.id} value={item.id}>{saved?.templateId === item.id ? saved.name : item.name}</option>)}
    </select><button type="button" className={s.templatePencil} onClick={editPlan} aria-label="Edytuj cały plan klienta" title="Edytuj cały plan klienta"><Pencil size={15} /></button></div>
    <span className={s.templateDescription}>{saved ? "Ćwiczenia przygotowane na tę wizytę" : `Z planu: ${data.plan.name}`}</span>
    {saved && !readOnly ? <button type="button" className={s.textButton} onClick={() => setReplaceOpen(true)}>Zmień trening</button> : null}
    {!saved && !locked ? <Action soft onClick={() => { if (visit) { update(previous => saveVisitWorkout(previous, visit, { ...workout, status: "prepared" })); toast.success("Trening na tę wizytę jest przygotowany."); } }}><Check size={13} />Przygotuj trening</Action> : <span className={`${s.tag} ${finished ? s.success : ""}`}>{stateLabel(saved)}</span>}
  </div> : null;

  return <>
    <section className={s.trainingPanel}>
      <header className={s.trainingHeader}><div className={s.trainingTitle}><span><Dumbbell size={15} /></span><h2>Treningi</h2></div><div className={s.trainingViews} aria-label="Widoki treningów">{([{ key: "entry", label: "Zapis treningu" }, { key: "plan", label: "Plan klienta" }, { key: "history", label: "Historia" }, { key: "progress", label: "Postępy" }] as const).map(item => <button key={item.key} type="button" aria-pressed={view === item.key} className={view === item.key ? s.trainingViewActive : ""} onClick={() => setView(item.key)}>{item.label}</button>)}</div><button type="button" className={s.textButton} onClick={() => setLibraryOpen(true)}><Layers2 size={13} />Szablony planów</button></header>
      {view === "entry" ? <>
        {loading ? <EmptyState>Wczytujemy wizyty klienta…</EmptyState> : visitsError ? <div className={s.visitEmpty}><p>Nie udało się wczytać wizyt. Spróbuj ponownie, aby wybrać właściwy termin.</p><Action onClick={retryVisits}>Wczytaj ponownie</Action></div> : <>
          <div className={s.visitContext}><CalendarDays size={18} /><div className={s.visitMain}><span className={s.infoLabel}>Wizyta · {clientName}</span>{fixedVisit ? <strong>{visitLabel(fixedVisit)}</strong> : <select className={s.visitSelect} aria-label="Wybierz wizytę klienta" value={visit?.sessionId ?? ""} onChange={event => chooseVisit(Number(event.target.value))}>
            {!visit ? <option value="">{selectedVisit ? "Ta wizyta nie jest dostępna" : "Brak wizyt w grafiku"}</option> : null}{visits.map(item => <option key={item.sessionId} value={item.sessionId}>{visitLabel(item)} · {item.trainer}{visitReadOnly(item) ? " · odwołana / nieobecność" : ""}{data.visitWorkouts[visitKey(item)] ? ` · ${stateLabel(data.visitWorkouts[visitKey(item)])}` : ""}</option>)}
          </select>}<span className={s.visitMeta}>{visit ? `${visit.trainer} · ${visit.location || "Lokalizacja niepodana"} · ${visit.mode}` : "Zapis ćwiczeń jest przypisany do konkretnej wizyty z grafiku."}</span></div></div>
          {visit && workout ? <>{toolbar}<details className={s.trainingContext}><summary><ShieldCheck size={12} />Wskazówki przed treningiem<span>{data.info.important}</span></summary><div><p>{data.info.important}</p>{last?.nextNote ? <p><strong>Z ostatniego treningu: </strong>{last.nextNote}</p> : null}{openInfo ? <button type="button" className={s.textButton} onClick={openInfo}>Informacje o kliencie<ChevronRight size={12} /></button> : null}</div></details>{!focused ? editor : null}</> : <div className={s.visitEmpty}><p>{selectedVisit ? "Wybierz inną wizytę lub wróć do grafiku." : "Najpierw dodaj wizytę klienta w grafiku. W tym czasie możesz przygotować jego plan."}</p><Action onClick={() => setView("plan")}>Przejdź do planu klienta</Action></div>}
        </>}
        {!fixedVisit && outstanding.some(item => item.visit && visitKey(item.visit) !== key) ? <div className={s.outstanding}><span>Rozpoczęte zapisy</span>{outstanding.filter(item => item.visit && visitKey(item.visit) !== key).map(item => <button key={item.id} type="button" onClick={() => { if (item.visit) chooseVisit(item.visit.sessionId); }}>{item.visit ? visitLabel(item.visit) : item.date}<ChevronRight size={12} /></button>)}</div> : null}
      </> : null}
      {view === "plan" ? <div className={s.planContent}>
        <div className={s.planHeading}><div><span className={s.infoLabel}>Aktywny plan klienta</span><h3>{data.plan.name}</h3><p className={s.muted}>{data.plan.goal}</p><span className={s.historyMeta}>{formatDate(data.plan.startsAt, true)}{data.plan.endsAt ? ` – ${formatDate(data.plan.endsAt, true)}` : " · bez daty końcowej"} · {data.plan.author}</span></div><Action primary onClick={editPlan}><Pencil size={14} />Edytuj cały plan</Action></div>
        <div className={s.planRoutines}>{data.plan.routines.map(item => <button type="button" className={s.planRoutine} key={item.id} onClick={editPlan}><strong>{item.name}</strong><span>{countLabel(item.exercises.length, "ćwiczenie", "ćwiczenia", "ćwiczeń")} · {item.description}</span><p>{item.exercises.map(exercise => `${exercise.name} ${exercise.plannedSets}×${exercise.target}`).join(" · ")}</p><Pencil size={13} /></button>)}</div>
        <div className={s.planActions}><Action onClick={newPlan}><Plus size={14} />Nowy pusty plan</Action><Action onClick={() => setLibraryOpen(true)}><Layers2 size={14} />Wybierz szablon</Action><Action onClick={() => setTemplateName(data.plan.name)}><Copy size={14} />Zapisz jako szablon</Action></div><p className={s.draftHint}>Treningi z tego planu możesz wybrać przy kolejnych wizytach. Wyniki uzupełniaj w zakładce „Zapis treningu”.</p>
        {data.planHistory.length ? <details className={s.archivedPlans}><summary>Poprzednie plany · {data.planHistory.length}</summary>{data.planHistory.map(plan => <div key={plan.id} className={s.libraryItem}><div><strong>{plan.name}</strong><p className={s.historyMeta}>{formatDate(plan.startsAt, true)} · {countLabel(plan.routines.length, "trening", "treningi", "treningów")}</p></div><Action onClick={() => { setLibraryEditingId(null); setEditingPlan(clonePlan(plan, author)); }}>Użyj jako nowego planu</Action></div>)}</details> : null}
      </div> : null}
      {view === "history" ? <div className={s.historyContent}>{history.length ? history.map(item => {
        const currentVisit = item.visit ? visits.find(visit => visit.sessionId === item.visit?.sessionId && visit.clientId === item.visit?.clientId) : undefined;
        const visitRecord = currentVisit ?? item.visit;
        return <button key={item.id} type="button" className={s.compactHistory} onClick={() => { if (currentVisit && (!fixedVisit || currentVisit.sessionId === fixedVisit.sessionId)) { chooseVisit(currentVisit.sessionId); } else setDetail(item); }}><span className={s.historyDate}>{visitRecord ? visitLabel(visitRecord) : formatDate(item.date, true)}</span><span className={s.historyInfo}><span className={s.historyName}>{item.name}</span><span className={s.historyMeta} style={{ display: "block" }}>{visitRecord?.trainer ?? item.trainer} · {visitRecord ? "Wizyta w grafiku" : "Przykładowy zapis poza grafikiem"}</span></span><span className={`${s.tag} ${item.status === "partial" ? s.warning : item.status === "completed" ? s.success : ""}`}>{item.status === "prepared" ? "Przygotowany" : `${workoutStats(item).done}/${workoutStats(item).total} serii`}</span><ChevronRight size={14} /></button>;
      }) : <EmptyState icon={<History size={22} />}>Zapisane treningi pojawią się w tym miejscu.</EmptyState>}</div> : null}
      {view === "progress" ? <ProgressView history={history.filter(item => item.status === "completed" || item.status === "partial")} /> : null}
    </section>
    {view === "entry" && visit ? <p className={s.draftHint}>Serie zapisują się podczas wpisywania. Po treningu wybierz „Zapisz trening”, aby potwierdzić wyniki.</p> : null}
    {editingPlan ? <ClientPlanEditor key={editingPlan.id} plan={editingPlan} isTemplate={Boolean(libraryEditingId)} title={libraryEditingId ? "Edytuj szablon planu" : "Edytuj plan klienta"} onClose={() => { setEditingPlan(null); setLibraryEditingId(null); }} onSave={next => {
      if (libraryEditingId) library.save({ id: libraryEditingId, name: next.name, description: next.goal, routines: structuredClone(next.routines) });
      else update(previous => ({ ...previous, plan: { ...next, author }, planHistory: next.id !== previous.plan.id ? [previous.plan, ...previous.planHistory] : previous.planHistory }));
      setEditingPlan(null); setLibraryEditingId(null); toast.success(libraryEditingId ? "Szablon planu zapisany." : "Plan klienta zapisany.");
    }} /> : null}
    {libraryOpen ? <Dialog wide title="Szablony planów" description="Szablony zawierają gotowe treningi z ćwiczeniami, seriami i obciążeniami. Wybierz szablon, a następnie dostosuj plan do potrzeb klienta." onClose={() => setLibraryOpen(false)} footer={<Action primary onClick={() => { setLibraryOpen(false); newPlan(); }}><Plus size={14} />Zacznij od pustego planu</Action>}><div className={s.stack}>{library.items.map(item => <div key={item.id} className={s.libraryItem}><div><div className={s.historyName}>{item.name}</div><p className={s.historyMeta}>{countLabel(item.routines.length, "trening", "treningi", "treningów")} · {item.description}</p></div><div className={s.actions}><button type="button" className={s.iconButton} aria-label={`Edytuj szablon: ${item.name}`} onClick={() => { setLibraryOpen(false); setLibraryEditingId(item.id); setEditingPlan(clonePlan({ name: item.name, goal: item.description, routines: item.routines }, author)); }}><Pencil size={14} /></button><Action primary onClick={() => { setLibraryOpen(false); setLibraryEditingId(null); setEditingPlan(clonePlan({ name: item.name, goal: item.description, routines: item.routines }, author)); }}>Przygotuj plan</Action></div></div>)}</div></Dialog> : null}
    {templateName !== null ? <Dialog title="Zapisz plan jako szablon" description="Szablon obejmuje treningi, ćwiczenia oraz zaplanowane serie i obciążenia. Możesz go wykorzystać przy przygotowywaniu kolejnych planów." onClose={() => setTemplateName(null)} footer={<><Action onClick={() => setTemplateName(null)}>Anuluj</Action><Action primary disabled={!templateName.trim()} onClick={() => { library.save({ id: newId("library"), name: templateName.trim(), description: data.plan.goal, routines: clonePlan(data.plan, author).routines }); setTemplateName(null); toast.success("Szablon planu zapisany."); }}>Zapisz szablon</Action></>}><Field label="Nazwa szablonu"><input className={s.input} aria-label="Nazwa szablonu planu" value={templateName} onChange={event => setTemplateName(event.target.value)} /></Field></Dialog> : null}
    {detail ? <WorkoutDetails workout={detail} onClose={() => setDetail(null)} onEdit={detail.visit && visits.some(visit => visit.sessionId === detail.visit?.sessionId) && !fixedVisit ? () => { if (detail.visit) chooseVisit(detail.visit.sessionId); setDetail(null); } : undefined} onRepeat={() => { const plan = clonePlan({ name: `Plan na bazie: ${detail.name}`, goal: "", routines: [{ id: newId("routine"), name: detail.name, description: "", exercises: detail.exercises }] }, author); setDetail(null); setLibraryEditingId(null); setEditingPlan(plan); }} /> : null}
    {replaceOpen && workout && visit ? <Dialog title="Zmień trening dla tej wizyty" description="Zastąpisz ćwiczenia i usuniesz dotychczasowe wyniki tylko z tej wizyty. Plan klienta pozostanie bez zmian." onClose={() => { setReplaceOpen(false); setReplacement(null); }} footer={<><Action onClick={() => { setReplaceOpen(false); setReplacement(null); }}>Zachowaj zapis</Action><Action danger disabled={!replacement} onClick={() => { if (!replacement) return; update(previous => { const clean = { ...previous, visitWorkouts: { ...previous.visitWorkouts } }; delete clean.visitWorkouts[key]; return saveVisitWorkout(clean, visit, { ...workoutForVisit(clean, visit, replacement), status: "prepared" }); }); setReplaceOpen(false); setReplacement(null); }}>Zmień trening tej wizyty</Action></>}><select className={s.select} aria-label="Nowy zestaw na wizytę" value={replacement?.id ?? ""} onChange={event => setReplacement(data.plan.routines.find(item => item.id === event.target.value) ?? null)}><option value="">Wybierz trening z planu klienta</option>{data.plan.routines.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Dialog> : null}
    {focused && workout ? <Dialog wide title={clientName} description={visit ? `Zapis wizyty · ${visitLabel(visit)}` : ""} onClose={() => setFocused(false)}>{toolbar}{editor}</Dialog> : null}
  </>;
}
