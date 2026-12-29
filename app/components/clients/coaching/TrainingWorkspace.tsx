"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Check, ChevronRight, Copy, Dumbbell, History, Info, Layers2, Pencil, Plus, Repeat2, ShieldCheck, Trash2 } from "lucide-react";
import { NativeDateInput } from "@/app/components/ui/native-date-input";
import { ModalHeader, ModalOverlay } from "@/app/components/ui/modal";
import { Action, Dialog, EmptyState, Field, LineChart, coachingToast as toast } from "./CoachingUI";
import { ExercisePicker, WorkoutEditor } from "./WorkoutEditor";
import { formatDate, localDate, newId, numeric, repeatWorkout, unit, workoutStats, type CoachingData, type CoachingExercise, type Workout, type WorkoutTemplate } from "./demo-data";
import s from "./coaching.module.css";

type Update = (change: (previous: CoachingData) => CoachingData) => void;

function previewWorkout(template: WorkoutTemplate, history: Workout[], author: string): Workout {
  return {
    id: "preview", templateId: template.id, name: template.name, date: localDate(), trainer: author,
    mode: template.id === "home" ? "Samodzielnie" : "Z trenerem", status: "draft", note: "", nextNote: "",
    exercises: template.exercises.map(exercise => {
      const previous = history.flatMap(workout => workout.exercises).find(item => !item.skipped && item.name === exercise.name && item.kind === exercise.kind && item.loadUnit === exercise.loadUnit && item.sets.some(set => set.done));
      return { ...structuredClone(exercise), skipped: false, note: "", quickValue: undefined, quickLoad: undefined,
        previous: previous ? previous.sets.filter(set => set.done).map(set => ({ value: set.value, load: set.load })) : exercise.previous,
        sets: Array.from({ length: exercise.plannedSets }, (_, index) => ({ id: `${exercise.id}-preview-${index}`, value: "", load: "", done: false })),
      };
    }),
  };
}

export default function TrainingWorkspace({ data, update, author, persistent, clientName, openInfo }: {
  data: CoachingData; update: Update; author: string; persistent: boolean; clientName: string; openInfo: () => void;
}) {
  const [view, setView] = useState<"entry" | "history" | "progress">("entry");
  const [selected, setSelected] = useState(data.templates[0]?.id ?? "");
  const [editing, setEditing] = useState<WorkoutTemplate | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [detail, setDetail] = useState<Workout | null>(null);
  const [focused, setFocused] = useState(false);
  const history = [...data.history].sort((a, b) => b.date.localeCompare(a.date));
  const template = data.templates.find(item => item.id === (data.draft?.templateId ?? selected)) ?? data.templates[0];
  const workout = data.draft ?? previewWorkout(template ?? { id: "custom", name: "Trening indywidualny", description: "", exercises: [] }, history, author);
  const last = history[0];

  function changeWorkout(next: Workout) {
    update(previous => ({ ...previous, draft: { ...next, id: next.id === "preview" ? newId("workout") : next.id } }));
  }
  function finishWorkout(next: Workout) {
    const saved = { ...next, id: next.id === "preview" ? newId("workout") : next.id };
    update(previous => ({ ...previous, draft: null, history: [saved, ...previous.history.filter(item => item.id !== saved.id)] }));
    setFocused(false); setView("history"); toast.success("Trening jest w historii klienta.");
  }
  function repeat(previous: Workout, edit = false) {
    if (data.draft) { toast.info("Masz rozpoczęty trening. Dokończ go lub usuń bieżący zapis."); setDetail(null); setView("entry"); return; }
    update(current => ({ ...current, draft: edit ? { ...structuredClone(previous), status: "draft" } : repeatWorkout(previous, localDate(), author) }));
    setDetail(null); setView("entry");
  }
  function editTemplate() {
    setEditing(structuredClone(template ?? { id: newId("template"), name: workout.name, description: "", exercises: workout.exercises }));
  }

  const editor = <WorkoutEditor workout={workout} persistent={persistent} preview={!data.draft} onChange={changeWorkout} onFinish={finishWorkout}
    onFocus={focused ? undefined : () => setFocused(true)} onDiscard={() => { update(previous => ({ ...previous, draft: null })); setFocused(false); }} />;
  const toolbar = <div className={s.trainingToolbar}>
    <div className={s.templateSelector}><label className="sr-only" htmlFor="coaching-template">Szablon treningu</label><select id="coaching-template" className={s.templateSelect} aria-label="Szablon treningu" value={data.draft?.templateId ?? selected} disabled={Boolean(data.draft)} onChange={event => setSelected(event.target.value)}>
      {data.draft && !data.templates.some(item => item.id === data.draft?.templateId) ? <option value={data.draft.templateId}>{data.draft.name}</option> : null}
      {data.templates.map(item => <option key={item.id} value={item.id}>{data.draft?.templateId === item.id ? data.draft.name : item.name}</option>)}
    </select><button type="button" className={s.templatePencil} onClick={editTemplate} aria-label="Edytuj cały szablon treningu" title="Edytuj cały szablon treningu"><Pencil size={15} /></button></div>
    <span className={s.templateDescription}>{template?.description}</span>
    <div className={s.workoutDate}><NativeDateInput type="date" aria-label="Data treningu" value={workout.date} max={localDate()} onChange={event => changeWorkout({ ...workout, date: event.target.value })} className={s.input} /></div>
    <select aria-label="Rodzaj treningu" className={s.modeSelect} value={workout.mode} onChange={event => changeWorkout({ ...workout, mode: event.target.value })}><option>Z trenerem</option><option>W małej grupie</option><option>Samodzielnie</option></select>
  </div>;

  return <>
    <section className={s.trainingPanel}>
      <header className={s.trainingHeader}><div className={s.trainingTitle}><span><Dumbbell size={15} /></span><h2>Treningi</h2></div><div className={s.trainingViews} aria-label="Widoki treningów">{([{ key: "entry", label: data.draft ? "Zapis · w trakcie" : "Zapis treningu" }, { key: "history", label: "Historia" }, { key: "progress", label: "Postępy" }] as const).map(item => <button key={item.key} type="button" aria-pressed={view === item.key} className={view === item.key ? s.trainingViewActive : ""} onClick={() => setView(item.key)}>{item.label}</button>)}</div><button type="button" className={s.textButton} onClick={() => setTemplatesOpen(true)}><Layers2 size={13} />Szablony</button></header>
      {view === "entry" ? <>
        {toolbar}
        <details className={s.trainingContext}><summary><ShieldCheck size={12} />Wskazówki przed treningiem<span>{data.info.important}</span></summary><div><p>{data.info.important}</p>{last?.nextNote ? <p><strong>Z ostatniego treningu: </strong>{last.nextNote}</p> : null}<button type="button" className={s.textButton} onClick={openInfo}>Informacje o kliencie<ChevronRight size={12} /></button></div></details>
        {!focused ? editor : null}
      </> : null}
      {view === "history" ? <div className={s.historyContent}>{history.length ? history.map(item => <button key={item.id} type="button" className={s.compactHistory} onClick={() => setDetail(item)}><span className={s.historyDate}>{formatDate(item.date, true)}</span><span className={s.historyInfo}><span className={s.historyName}>{item.name}</span><span className={s.historyMeta} style={{ display: "block" }}>{item.trainer} · {item.mode}</span></span><span className={`${s.tag} ${item.status === "partial" ? s.warning : s.success}`}>{workoutStats(item).done}/{workoutStats(item).total} serii</span><ChevronRight size={14} /></button>) : <EmptyState icon={<History size={22} />}>Zapisane treningi pojawią się w tym miejscu.</EmptyState>}</div> : null}
      {view === "progress" ? <ProgressView history={history} /> : null}
    </section>
    {view === "entry" ? <p className={s.draftHint}>{data.draft ? "Rozpoczęty zapis pozostaje przy kliencie. Możesz przejść do innych sekcji i wrócić później." : "Wpisuj dzisiejsze wyniki w puste pola. Poprzednie wyniki są podpowiedzią."}</p> : null}
    {editing ? <TemplateEditor template={editing} onClose={() => setEditing(null)} onSave={next => { update(previous => ({ ...previous, templates: previous.templates.some(item => item.id === next.id) ? previous.templates.map(item => item.id === next.id ? next : item) : [...previous.templates, next] })); setSelected(next.id); setEditing(null); toast.success("Szablon treningu zapisany."); }} /> : null}
    {templatesOpen ? <Dialog title="Szablony treningowe" description="Wybierz szablon, edytuj go lub przygotuj kolejny wariant." onClose={() => setTemplatesOpen(false)} footer={<Action primary onClick={() => { setTemplatesOpen(false); setEditing({ id: newId("template"), name: "Nowy trening", description: "", exercises: [] }); }}><Plus size={14} />Nowy szablon</Action>}><div className={s.stack}>{data.templates.map(item => <div key={item.id} className={s.libraryItem}><div><div className={s.historyName}>{item.name}</div><p className={s.historyMeta}>{item.exercises.length} ćwiczeń · {item.description}</p></div><div className={s.actions}><button type="button" className={s.iconButton} aria-label={`Edytuj szablon: ${item.name}`} onClick={() => { setTemplatesOpen(false); setEditing(structuredClone(item)); }}><Pencil size={14} /></button><button type="button" className={s.iconButton} aria-label={`Kopiuj szablon: ${item.name}`} onClick={() => { setTemplatesOpen(false); setEditing({ ...structuredClone(item), id: newId("template"), name: `${item.name} · kopia` }); }}><Copy size={14} /></button></div></div>)}</div></Dialog> : null}
    {detail ? <WorkoutDetails workout={detail} onClose={() => setDetail(null)} onEdit={() => repeat(detail, true)} onRepeat={() => repeat(detail)} /> : null}
    {focused ? <ModalOverlay onClose={() => setFocused(false)}><section className={`${s.modal} ${s.focusDialog}`}><div className={s.focusHeader}><ModalHeader title={clientName} eyebrow="Zapis treningu" onClose={() => setFocused(false)} /></div><div className={s.workspace}>{toolbar}{editor}</div></section></ModalOverlay> : null}
  </>;
}

function TemplateEditor({ template, onClose, onSave }: { template: WorkoutTemplate; onClose: () => void; onSave: (template: WorkoutTemplate) => void }) {
  const [draft, setDraft] = useState(template);
  const [picker, setPicker] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  function change(id: string, patch: Partial<CoachingExercise>) { setDraft({ ...draft, exercises: draft.exercises.map(item => item.id === id ? { ...item, ...patch } : item) }); }
  function move(index: number, offset: number) { const exercises = [...draft.exercises]; [exercises[index], exercises[index + offset]] = [exercises[index + offset], exercises[index]]; setDraft({ ...draft, exercises }); }
  return <><Dialog wide title="Edytuj cały szablon treningu" description="Ustal kolejność, serie, powtórzenia i obciążenia. Zmiany będą użyte w kolejnych treningach." onClose={onClose} footer={<><Action onClick={onClose}>Anuluj</Action><Action primary disabled={!draft.name.trim() || !draft.exercises.length || draft.exercises.some(item => !item.target.trim())} onClick={() => onSave({ ...draft, name: draft.name.trim() })}><Check size={14} />Zapisz szablon</Action></>}><div className={s.templateFormHeader}><Field label="Nazwa szablonu"><input className={s.input} aria-label="Nazwa szablonu" value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></Field><Field label="Cel / opis"><input className={s.input} aria-label="Opis szablonu" value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} /></Field></div><div className={s.templateEditScroll}><div className={s.templateEditTable}><div className={s.templateEditHead}><span>Ćwiczenie</span><span>Serie</span><span>Cel / seria</span><span>Obciążenie</span><span>Przerwa · s</span><span /></div>{draft.exercises.map((exercise, index) => <FragmentRow key={exercise.id}>
      <div className={s.templateEditRow}><div><div className={s.templateExerciseName}>{exercise.name}</div><button type="button" className={s.templateDetailsButton} onClick={() => setExpanded(expanded === exercise.id ? null : exercise.id)}>{exercise.section} · {unit(exercise.kind)}<Pencil size={10} /></button></div><input className={s.input} aria-label={`Serie: ${exercise.name}`} type="number" min="1" max="12" value={exercise.plannedSets} onFocus={event => event.currentTarget.select()} onChange={event => { const count = Number(event.target.value); if (Number.isInteger(count) && count >= 1 && count <= 12) change(exercise.id, { plannedSets: count, sets: Array.from({ length: count }, (_, i) => exercise.sets[i] ?? { id: newId("set"), value: "", load: "", done: false }) }); }} /><input className={s.input} aria-label={`Cel: ${exercise.name}`} value={exercise.target} onChange={event => change(exercise.id, { target: event.target.value })} /><input className={s.input} aria-label={`Obciążenie w szablonie: ${exercise.name}`} value={exercise.loadTarget} placeholder="—" onChange={event => change(exercise.id, { loadTarget: event.target.value })} /><input className={s.input} aria-label={`Przerwa: ${exercise.name}`} inputMode="numeric" value={exercise.rest} onChange={event => change(exercise.id, { rest: event.target.value })} /><div className={s.templateRowTools}><button type="button" className={s.iconButton} disabled={!index} aria-label={`Wyżej: ${exercise.name}`} onClick={() => move(index, -1)}><ArrowUp size={12} /></button><button type="button" className={s.iconButton} disabled={index === draft.exercises.length - 1} aria-label={`Niżej: ${exercise.name}`} onClick={() => move(index, 1)}><ArrowDown size={12} /></button><button type="button" className={s.iconButton} aria-label={`Zamień w szablonie: ${exercise.name}`} onClick={() => setPicker(exercise.id)}><Repeat2 size={12} /></button><button type="button" className={s.iconButton} aria-label={`Usuń z szablonu: ${exercise.name}`} onClick={() => setDraft({ ...draft, exercises: draft.exercises.filter(item => item.id !== exercise.id) })}><Trash2 size={12} /></button></div></div>
      {expanded === exercise.id ? <div className={s.templateAdvanced}><Field label="Część treningu / superseria"><input className={s.input} aria-label={`Część treningu: ${exercise.name}`} value={exercise.section} placeholder="np. Główne lub Superseria A" onChange={event => change(exercise.id, { section: event.target.value })} /></Field><Field label="Sposób zapisu"><select className={s.select} aria-label={`Sposób zapisu: ${exercise.name}`} value={exercise.kind} onChange={event => change(exercise.id, { kind: event.target.value as CoachingExercise["kind"] })}><option value="reps">Powtórzenia</option><option value="time">Czas · sekundy</option><option value="distance">Dystans · metry</option></select></Field><Field label="Jednostka obciążenia"><select className={s.select} aria-label={`Jednostka obciążenia: ${exercise.name}`} value={exercise.loadUnit} onChange={event => change(exercise.id, { loadUnit: event.target.value })}><option value="kg">kg · łącznie</option><option value="kg / szt.">kg · jedna hantla</option><option value="guma">Guma / opór</option><option value="ustawienie">Ustawienie sprzętu</option><option value="">Bez obciążenia</option></select></Field><Field label="Tempo / wskazówki"><input className={s.input} aria-label={`Tempo: ${exercise.name}`} value={exercise.tempo} placeholder="np. 3 s opuszczania" onChange={event => change(exercise.id, { tempo: event.target.value })} /></Field></div> : null}
    </FragmentRow>)}</div></div><button type="button" className={s.textButton} style={{ marginTop: 16 }} onClick={() => setPicker("add")}><Plus size={14} />Dodaj ćwiczenie do szablonu</button></Dialog>{picker ? <ExercisePicker title={picker === "add" ? "Dodaj ćwiczenie do szablonu" : "Zamień ćwiczenie w szablonie"} onClose={() => setPicker(null)} onChoose={exercise => { setDraft({ ...draft, exercises: picker === "add" ? [...draft.exercises, exercise] : draft.exercises.map(item => item.id === picker ? exercise : item) }); setPicker(null); }} /> : null}</>;
}

function FragmentRow({ children }: { children: React.ReactNode }) { return <>{children}</>; }

function WorkoutDetails({ workout, onClose, onEdit, onRepeat }: { workout: Workout; onClose: () => void; onEdit: () => void; onRepeat: () => void }) {
  return <Dialog wide title={workout.name} description={`${formatDate(workout.date)} · ${workout.trainer} · ${workout.mode}`} onClose={onClose} footer={<><Action onClick={onEdit}><Pencil size={14} />Edytuj zapis</Action><Action primary onClick={onRepeat}><Copy size={14} />Powtórz trening</Action></>}><div className={s.tableScroll}><table className={s.table}><thead><tr><th>Ćwiczenie</th><th>Założenia</th><th>Wykonane serie</th><th>Uwagi</th></tr></thead><tbody>{workout.exercises.map(exercise => <tr key={exercise.id}><td>{exercise.name}</td><td className={s.cellMuted}>{exercise.plannedSets} × {exercise.target} {unit(exercise.kind)}</td><td>{exercise.skipped ? "Pominięto" : exercise.sets.map(set => set.value ? `${set.value} ${unit(exercise.kind)}${set.load ? ` × ${set.load} ${exercise.loadUnit}` : ""}${set.done ? "" : " (niepotwierdzona)"}` : "—").join(" / ")}</td><td className={s.cellMuted}>{exercise.note || "—"}</td></tr>)}</tbody></table></div>{workout.note ? <div style={{ marginTop: 18 }}><div className={s.infoLabel}>Podsumowanie</div><p className={s.body}>{workout.note}</p></div> : null}{workout.nextNote ? <div className={s.notice} style={{ marginTop: 15 }}><Info size={14} />{workout.nextNote}</div> : null}</Dialog>;
}

function ProgressView({ history }: { history: Workout[] }) {
  const choices = [...new Map(history.flatMap(workout => workout.exercises).map(exercise => [`${exercise.name}|${exercise.kind}|${exercise.loadUnit}`, exercise])).entries()];
  const [selected, setSelected] = useState(choices[0]?.[0] ?? "");
  const exercise = choices.find(([key]) => key === selected)?.[1];
  const records = [...history].reverse().flatMap(workout => workout.exercises.filter(item => `${item.name}|${item.kind}|${item.loadUnit}` === selected && !item.skipped).map(item => ({ date: workout.date, exercise: item })));
  const weight = exercise?.loadUnit.startsWith("kg");
  const points = records.flatMap(record => { const values = record.exercise.sets.filter(set => set.done).map(set => numeric(weight ? set.load : set.value)).filter((value): value is number => value !== null); return values.length ? [{ label: formatDate(record.date, true), value: Math.max(...values) }] : []; });
  return <div className={s.progressContent}><div className={s.progressControls}><div><h3>{weight ? "Największe potwierdzone obciążenie" : "Najwyższy potwierdzony wynik serii"}</h3><p className={s.muted}>Ten sam wariant ćwiczenia i sposób liczenia obciążenia.</p></div><select className={s.select} aria-label="Ćwiczenie do porównania" value={selected} onChange={event => setSelected(event.target.value)}>{choices.map(([key, item]) => <option key={key} value={key}>{item.name}{item.loadUnit ? ` · ${item.loadUnit}` : ""}</option>)}</select></div><LineChart points={points} label={exercise?.name ?? "Postępy"} suffix={` ${weight ? exercise?.loadUnit : unit(exercise?.kind ?? "reps")}`} /><div className={s.tableScroll}><table className={s.table}><thead><tr><th>Data</th><th>Kolejne serie</th><th>Uwagi</th></tr></thead><tbody>{records.map((record, index) => <tr key={`${record.date}-${index}`}><td>{formatDate(record.date, true)}</td><td>{record.exercise.sets.filter(set => set.done).map(set => `${set.value} ${unit(record.exercise.kind)}${set.load ? ` × ${set.load} ${record.exercise.loadUnit}` : ""}`).join(" / ") || "Brak potwierdzonych serii"}</td><td className={s.cellMuted}>{record.exercise.note || "—"}</td></tr>)}</tbody></table></div></div>;
}
