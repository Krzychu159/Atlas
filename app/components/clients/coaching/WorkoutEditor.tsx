"use client";

import { Fragment, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Check, CheckCheck, ChevronDown, Copy, Maximize2, MessageSquare, MoreHorizontal, Plus, Repeat2, Search, SkipForward, Trash2 } from "lucide-react";
import { Action, Dialog, Field, coachingToast as toast } from "./CoachingUI";
import { applyQuickValues, canConfirmSet, exerciseLibrary, newId, prepareWorkoutForSave, unit, workoutStats, type CoachingExercise, type Workout, type WorkoutSet } from "./demo-data";
import s from "./coaching.module.css";

export function WorkoutEditor({ workout, onChange, onFinish, onDiscard, persistent, preview = false, onFocus }: {
  workout: Workout; onChange: (workout: Workout) => void; onFinish: (workout: Workout) => void;
  onDiscard: () => void; persistent: boolean; preview?: boolean; onFocus?: () => void;
}) {
  const [picker, setPicker] = useState<string | null>(null);
  const [finish, setFinish] = useState<Workout | null>(null);
  const [discard, setDiscard] = useState(false);
  const [notes, setNotes] = useState(false);
  const stats = workoutStats(workout);
  const columns = Math.max(3, ...workout.exercises.map(exercise => exercise.sets.length));
  const entered = workout.exercises.some(exercise => !exercise.skipped && (exercise.sets.some(set => set.value.trim()) || exercise.quickValue?.trim()));

  function changeExercise(next: CoachingExercise) {
    onChange({ ...workout, exercises: workout.exercises.map(exercise => exercise.id === next.id ? next : exercise) });
  }
  function review() {
    const prepared = prepareWorkoutForSave(workout);
    if (!prepared.ok) { toast.error(`Popraw wynik liczbowy: ${prepared.exercise}.`); return; }
    const ready = prepared.workout;
    if (!workoutStats(ready).done) { toast.info("Wpisz przynajmniej jedną serię."); return; }
    setFinish(ready);
  }

  return <>
    <div className={s.compactTable} style={{ "--series-count": columns } as CSSProperties} role="group" aria-label="Zapis serii treningowych">
      <div className={s.compactTableHead} aria-hidden="true"><span>Ćwiczenie / założenia</span><span>Poprzedni trening</span>{Array.from({ length: columns }, (_, index) => <span key={index}>Seria {index + 1}</span>)}<span /></div>
      {workout.exercises.map((exercise, index) => <Fragment key={exercise.id}>
        {workout.exercises[index - 1]?.section !== exercise.section ? <div className={s.compactSection}>{exercise.section || "Ćwiczenia"}</div> : null}
        <ExerciseRow exercise={exercise} index={index} columns={columns} onChange={changeExercise} onSwap={() => setPicker(exercise.id)} />
      </Fragment>)}
      {!workout.exercises.length ? <div className={s.empty}>Dodaj pierwsze ćwiczenie, aby rozpocząć zapis.</div> : null}
    </div>
    <div className={s.tableActions}>
      <button type="button" className={s.textButton} onClick={() => setPicker("add")}><Plus size={13} />Dodaj ćwiczenie</button>
      <button type="button" className={s.textButton} onClick={() => setNotes(!notes)} aria-expanded={notes}><MessageSquare size={13} />Podsumowanie{workout.note || workout.nextNote ? " · dodano" : ""}</button>
      {onFocus ? <button type="button" className={s.textButton} onClick={onFocus}><Maximize2 size={12} />Powiększ widok</button> : null}
      {!preview ? <button type="button" className={`${s.textButton} ${s.discardLink}`} onClick={() => setDiscard(true)} aria-label="Usuń rozpoczęty trening"><Trash2 size={12} /></button> : null}
    </div>
    {notes ? <div className={s.compactNotes}><Field label="Podsumowanie treningu"><textarea className={s.textarea} rows={2} aria-label="Podsumowanie treningu" value={workout.note} onChange={event => onChange({ ...workout, note: event.target.value })} placeholder="Co warto zapamiętać z dzisiejszego treningu?" /></Field><Field label="Na następne spotkanie"><textarea className={s.textarea} rows={2} aria-label="Wskazówka na następny trening" value={workout.nextNote} onChange={event => onChange({ ...workout, nextNote: event.target.value })} placeholder="Wskazówka dla Ciebie lub kolejnego prowadzącego" /></Field></div> : null}
    <div className={s.workoutBottom}><div><div className={s.saved}><Check size={12} />{preview ? "Pierwszy wpis rozpocznie trening" : persistent ? "Zapisano w tej przeglądarce" : "Zapis tylko do zamknięcia strony"}</div><p className={s.keyboardHint}>Enter: następne pole / potwierdź serię · Tab: przejdź dalej</p></div><div className={s.actions}><span className={s.setCounter}>{stats.done}/{stats.total}<small>potwierdzonych serii</small></span><Action primary disabled={!entered || !workout.date} onClick={review}><CheckCheck size={15} />Zapisz trening</Action></div></div>
    {picker ? <ExercisePicker title={picker === "add" ? "Dodaj ćwiczenie" : "Zamień ćwiczenie"} onClose={() => setPicker(null)} onChoose={exercise => { onChange({ ...workout, exercises: picker === "add" ? [...workout.exercises, exercise] : workout.exercises.map(item => item.id === picker ? { ...exercise, section: item.section, note: `Zamiast: ${item.name}.` } : item) }); setPicker(null); }} /> : null}
    {finish ? <Dialog title={workoutStats(finish).done < workoutStats(finish).total ? "Zapisać częściowy trening?" : "Zapisać trening?"} description={`${workoutStats(finish).done} z ${workoutStats(finish).total} serii ma wpisany wynik.`} onClose={() => setFinish(null)} footer={<><Action onClick={() => setFinish(null)}>Wróć do ćwiczeń</Action><Action primary onClick={() => { onFinish({ ...finish, status: workoutStats(finish).done < workoutStats(finish).total ? "partial" : "completed" }); setFinish(null); }}>Zapisz wpisane serie</Action></>}><p className={s.body}>Potwierdzisz wszystkie wpisane wyniki. Puste serie pozostaną oznaczone jako nieuzupełnione, a do treningu będzie można wrócić z historii.</p></Dialog> : null}
    {discard ? <Dialog title="Usunąć rozpoczęty trening?" description="Usuniesz wyłącznie bieżący, przykładowy zapis ćwiczeń." onClose={() => setDiscard(false)} footer={<><Action onClick={() => setDiscard(false)}>Zachowaj trening</Action><Action danger onClick={onDiscard}>Usuń trening</Action></>}><p className={s.body}>Historia i szablony pozostaną w demie.</p></Dialog> : null}
  </>;
}

function ExerciseRow({ exercise: e, index, columns, onChange, onSwap }: {
  exercise: CoachingExercise; index: number; columns: number; onChange: (exercise: CoachingExercise) => void; onSwap: () => void;
}) {
  const [noteOpen, setNoteOpen] = useState(false);
  const [options, setOptions] = useState(false);
  const [quick, setQuick] = useState(false);
  const [error, setError] = useState("");
  const complete = e.sets.every(set => set.done);
  const hasLoad = Boolean(e.loadUnit);
  function patch(changes: Partial<CoachingExercise>) { onChange({ ...e, ...changes }); }
  function patchSet(id: string, changes: Partial<WorkoutSet>) { patch({ quickValue: undefined, quickLoad: undefined, sets: e.sets.map(set => set.id === id ? { ...set, ...changes } : set) }); }
  function nextField(event: KeyboardEvent<HTMLInputElement>, set: WorkoutSet, valueField: boolean) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const tile = event.currentTarget.closest("[data-series]");
    if (valueField && hasLoad) { tile?.querySelector<HTMLInputElement>("input[data-load]")?.focus(); return; }
    if (!canConfirmSet(set)) return;
    patchSet(set.id, { done: true });
    const next = tile?.nextElementSibling?.querySelector<HTMLInputElement>("input");
    if (next) next.focus();
    else event.currentTarget.closest("[data-exercise-row]")?.nextElementSibling?.querySelector<HTMLInputElement>("input")?.focus();
  }
  const previous = e.previous.map(set => set.value).join(" / ");
  return <div data-exercise-row className={`${s.compactExercise} ${e.skipped ? s.skipped : ""}`} aria-label={e.name}>
    <div className={s.exerciseIdentity}><span className={`${s.rowIndex} ${complete && !e.skipped ? s.rowDone : ""}`}>{complete && !e.skipped ? <Check size={13} /> : String(index + 1).padStart(2, "0")}</span><div><h3>{e.name}</h3><p>{e.plannedSets} × {e.target} {unit(e.kind)}{e.loadTarget ? ` · ${e.loadTarget} ${e.loadUnit}` : ""}</p></div></div>
    <button type="button" className={s.previousResult} title="Wstaw poprzednie wyniki do dzisiejszych pól. Potwierdzisz je osobno." disabled={!e.previous.length || e.skipped} onClick={() => patch({ sets: e.sets.map((set, i) => ({ ...set, value: e.previous[i]?.value ?? "", load: e.previous[i]?.load ?? "", done: false })), quickValue: undefined, quickLoad: undefined })} aria-label={`Wstaw poprzednie wyniki: ${e.name}`}><span>{previous || "Pierwszy zapis"}</span><small>{e.previous[0]?.load ? `${e.previous[0].load} ${e.loadUnit}` : unit(e.kind)}{e.previous.length ? <Copy size={10} /> : null}</small></button>
    <div className={s.seriesStrip}>{Array.from({ length: columns }, (_, i) => {
      const set = e.sets[i];
      return set ? <div key={set.id} data-series className={`${s.seriesCell} ${set.done ? s.seriesDone : ""}`}>
        <div className={s.mobileSetLabel}>S{i + 1}<span>{unit(e.kind)}{hasLoad ? ` × ${e.loadUnit}` : ""}</span></div>
        <div className={s.seriesFields}><input aria-label={`${e.name}, seria ${i + 1}, wynik`} className={s.seriesInput} inputMode="decimal" autoComplete="off" value={set.value} disabled={e.skipped} placeholder={e.previous[i]?.value || "—"} onFocus={event => event.currentTarget.select()} onChange={event => patchSet(set.id, { value: event.target.value, done: false })} onKeyDown={event => nextField(event, set, true)} />{hasLoad ? <><span className={s.times}>×</span><input data-load aria-label={`${e.name}, seria ${i + 1}, obciążenie`} className={s.seriesInput} inputMode={e.loadUnit.startsWith("kg") ? "decimal" : "text"} value={set.load} disabled={e.skipped} placeholder={e.previous[i]?.load || e.loadTarget || "—"} onFocus={event => event.currentTarget.select()} onChange={event => patchSet(set.id, { load: event.target.value, done: false })} onKeyDown={event => nextField(event, set, false)} /></> : <span className={s.seriesUnit}>{unit(e.kind)}</span>}<button type="button" aria-label={`${set.done ? "Cofnij potwierdzenie" : "Potwierdź"}: ${e.name}, seria ${i + 1}`} className={`${s.setCheck} ${set.done ? s.setChecked : ""}`} disabled={e.skipped || !canConfirmSet(set)} onClick={() => patchSet(set.id, { done: !set.done })}><Check size={12} /></button></div>
      </div> : <div key={`empty-${i}`} className={s.addSeriesCell}>{i === e.sets.length && !e.skipped && e.sets.length < 12 ? <button type="button" className={s.iconButton} aria-label={`Dodaj serię: ${e.name}`} onClick={() => patch({ sets: [...e.sets, { id: newId("set"), value: "", load: "", done: false }] })}><Plus size={12} /></button> : null}</div>;
    })}</div>
    <div className={s.rowTools}><button type="button" className={`${s.iconButton} ${e.note ? s.hasNote : ""}`} onClick={() => setNoteOpen(!noteOpen)} aria-label={`Uwaga: ${e.name}`} aria-expanded={noteOpen}><MessageSquare size={13} /></button><button type="button" className={s.iconButton} onClick={() => setOptions(!options)} aria-label={`Opcje ćwiczenia: ${e.name}`} aria-expanded={options}><MoreHorizontal size={15} /></button></div>
    {options ? <div className={s.rowExpansion}><button type="button" className={s.textButton} onClick={onSwap}><Repeat2 size={12} />Zamień ćwiczenie</button><button type="button" className={s.textButton} onClick={() => patch({ skipped: !e.skipped })}><SkipForward size={12} />{e.skipped ? "Przywróć ćwiczenie" : "Pomiń ćwiczenie"}</button><button type="button" className={s.textButton} onClick={() => setQuick(!quick)}><ChevronDown size={12} />Szybki zapis</button><button type="button" className={s.textButton} disabled={e.sets.length >= 12} onClick={() => patch({ sets: [...e.sets, { id: newId("set"), value: "", load: "", done: false }] })}><Plus size={12} />Dodaj serię</button><button type="button" className={s.textButton} disabled={e.sets.length <= 1} onClick={() => patch({ sets: e.sets.slice(0, -1) })}>Usuń ostatnią serię</button>{e.instructions ? <p className={s.rowInstructions}>{e.instructions}</p> : null}{e.rest || e.tempo ? <p className={s.rowInstructions}>{e.rest ? `Przerwa: ${e.rest} s` : ""}{e.tempo ? ` · ${e.tempo}` : ""}</p> : null}</div> : null}
    {quick ? <div className={s.rowExpansion}><input aria-label={`Szybki wynik: ${e.name}`} className={s.input} style={{ width: 170 }} value={e.quickValue ?? ""} placeholder="np. 10 / 10 / 8" onChange={event => patch({ quickValue: event.target.value })} /><input aria-label={`Wspólne obciążenie: ${e.name}`} className={s.input} style={{ width: 110 }} value={e.quickLoad ?? ""} placeholder={e.loadUnit || "Obciążenie"} onChange={event => patch({ quickLoad: event.target.value })} /><Action onClick={() => { const result = applyQuickValues(e, e.quickValue ?? "", e.quickLoad ?? ""); if (!result) { setError("Wpisz np. 10 / 10 / 8. Liczby dziesiętne zapisuj przecinkiem."); return; } onChange(result); setError(""); setQuick(false); }}><Check size={12} />Wpisz serie</Action>{error ? <p role="alert" className={s.error}>{error}</p> : null}</div> : null}
    {noteOpen ? <div className={s.rowExpansion}><input className={s.input} aria-label={`Uwaga do ćwiczenia: ${e.name}`} value={e.note} onChange={event => patch({ note: event.target.value })} placeholder="Uwagi do techniki, odczuć, zmiany ćwiczenia…" /></div> : null}
  </div>;
}

export function ExercisePicker({ onChoose, onClose, title = "Dodaj ćwiczenie" }: { onChoose: (exercise: CoachingExercise) => void; onClose: () => void; title?: string }) {
  const [search, setSearch] = useState("");
  const [custom, setCustom] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<CoachingExercise["kind"]>("reps");
  const [section, setSection] = useState("Dodatkowe");
  function choose(exercise: CoachingExercise) { onChoose({ ...structuredClone(exercise), id: newId("exercise") }); }
  const found = exerciseLibrary.filter(exercise => `${exercise.name} ${exercise.section}`.toLocaleLowerCase("pl").includes(search.toLocaleLowerCase("pl")));
  return <Dialog title={title} description="Wybierz z biblioteki lub wpisz własne ćwiczenie." onClose={onClose} footer={custom ? <><Action onClick={() => setCustom(false)}>Biblioteka</Action><Action primary disabled={!name.trim()} onClick={() => choose({ ...structuredClone(exerciseLibrary[0]), name: name.trim(), section, kind, target: kind === "reps" ? "8–10" : "30", loadTarget: "", loadUnit: "", previous: [], instructions: "" })}><Plus size={15} />Dodaj ćwiczenie</Action></> : <Action onClick={() => setCustom(true)}><Plus size={15} />Własne ćwiczenie</Action>}>
    {custom ? <div className={s.stack}><Field label="Nazwa ćwiczenia"><input className={s.input} aria-label="Nazwa własnego ćwiczenia" value={name} onChange={event => setName(event.target.value)} placeholder="Nazwa ćwiczenia" autoFocus /></Field><div className={s.detailGrid}><Field label="Sposób zapisu"><select className={s.select} aria-label="Sposób zapisu własnego ćwiczenia" value={kind} onChange={event => setKind(event.target.value as CoachingExercise["kind"])}><option value="reps">Powtórzenia</option><option value="time">Czas w sekundach</option><option value="distance">Dystans w metrach</option></select></Field><Field label="Część treningu"><input className={s.input} aria-label="Część treningu własnego ćwiczenia" value={section} onChange={event => setSection(event.target.value)} /></Field></div></div> : <div className={s.stack}><div style={{ position: "relative" }}><Search size={16} style={{ position: "absolute", top: 13, left: 12, color: "var(--color-on-surface-muted)" }} /><input className={s.input} style={{ paddingLeft: 38 }} aria-label="Szukaj ćwiczenia" value={search} onChange={event => setSearch(event.target.value)} placeholder="Szukaj ćwiczenia…" autoFocus /></div>{found.map(exercise => <button key={exercise.id} type="button" className={s.libraryItem} onClick={() => choose(exercise)}><div><div className={s.historyName}>{exercise.name}</div><div className={s.historyMeta}>{exercise.section} · {unit(exercise.kind)}</div></div><Plus size={16} /></button>)}{!found.length ? <p className={s.muted}>Dodaj własne ćwiczenie przyciskiem poniżej.</p> : null}</div>}
  </Dialog>;
}
