export type CoachingRole = "owner" | "trainer";
export type ExerciseKind = "reps" | "time" | "distance";
export type WorkoutSet = { id: string; value: string; load: string; done: boolean };
export type CoachingExercise = {
  id: string; name: string; section: string; kind: ExerciseKind; target: string;
  loadTarget: string; loadUnit: string; previous: { value: string; load: string }[];
  sets: WorkoutSet[]; note: string; instructions: string; rest: string; tempo: string;
  skipped: boolean;
  plannedSets: number;
  quickValue?: string; quickLoad?: string;
};
export type WorkoutTemplate = { id: string; name: string; description: string; exercises: CoachingExercise[] };
export type CoachingVisit = {
  sessionId: number; clientId: number; clientName: string; startAt: string; endAt: string;
  trainer: string; location: string; status: string; mode: string; attendanceStatus?: string | null;
};
export type ClientPlan = { id: string; name: string; goal: string; startsAt: string; endsAt: string; routines: WorkoutTemplate[]; author: string };
export type PlanTemplate = { id: string; name: string; description: string; routines: WorkoutTemplate[] };
export type Workout = {
  id: string; templateId: string; name: string; date: string; trainer: string;
  mode: string; status: "draft" | "prepared" | "completed" | "partial"; exercises: CoachingExercise[];
  note: string; nextNote: string;
  visit?: CoachingVisit; planId?: string;
};
export const measurementFields = [
  { key: "weight", label: "Masa ciała", unit: "kg" },
  { key: "waist", label: "Talia", unit: "cm" },
  { key: "abdomen", label: "Pas", unit: "cm" },
  { key: "chest", label: "Klatka piersiowa", unit: "cm" },
  { key: "hip", label: "Biodra", unit: "cm" },
  { key: "thighL", label: "Udo · lewe", unit: "cm" },
  { key: "thighR", label: "Udo · prawe", unit: "cm" },
  { key: "armL", label: "Ramię · lewe", unit: "cm" },
  { key: "armR", label: "Ramię · prawe", unit: "cm" },
  { key: "calfL", label: "Łydka · lewa", unit: "cm" },
  { key: "calfR", label: "Łydka · prawa", unit: "cm" },
  { key: "forearmL", label: "Przedramię · lewe", unit: "cm" },
  { key: "forearmR", label: "Przedramię · prawe", unit: "cm" },
] as const;
export type MeasurementKey = typeof measurementFields[number]["key"];
export type Measurement = { id: string; date: string; values: Partial<Record<MeasurementKey, string>>; note: string; author: string };
export type Wellbeing = { id: string; date: string; sleep: number; energy: number; recovery: number; stress: number; pain: string; area: string; note: string; author: string };
export type MovementAssessment = { id: string; name: string; left: string; right: string; note: string; date: string };
export type CoachingInfo = {
  goal: string; priorities: string; important: string; injuries: string; limitations: string;
  activity: string; work: string; sleep: string; nutrition: string; hydration: string;
  updatedAt: string; author: string; assessments: MovementAssessment[];
};
export type CoachingData = {
  version: 2; templates: WorkoutTemplate[]; draft: Workout | null; history: Workout[];
  plan: ClientPlan; planHistory: ClientPlan[]; visitWorkouts: Record<string, Workout>;
  measurements: Measurement[]; wellbeing: Wellbeing[]; info: CoachingInfo;
};

export function newId(prefix = "demo") {
  return `${prefix}-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
}
export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function dateBefore(days: number, base = new Date()) {
  const date = new Date(base); date.setDate(date.getDate() - days); return localDate(date);
}
export function formatDate(date: string, short = false) {
  if (!date || Number.isNaN(new Date(`${date}T12:00:00`).getTime())) return "Wybierz datę";
  return new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: short ? "short" : "long", ...(short ? {} : { year: "numeric" }) }).format(new Date(`${date}T12:00:00`));
}
export function numeric(value: string) {
  if (!/^\d+(?:[.,]\d+)?$/.test(value.trim())) return null;
  const result = Number(value.trim().replace(",", "."));
  return Number.isFinite(result) ? result : null;
}
export function unit(kind: ExerciseKind) { return kind === "time" ? "s" : kind === "distance" ? "m" : "powt."; }
export function canConfirmSet(set: WorkoutSet) { return numeric(set.value) !== null; }
export function workoutStats(workout: Workout) {
  const exercises = workout.exercises.filter(exercise => !exercise.skipped);
  const total = exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0);
  const done = exercises.reduce((sum, exercise) => sum + exercise.sets.filter(set => set.done && canConfirmSet(set)).length, 0);
  return { total, done, percent: total ? Math.round(done / total * 100) : 0, exercises: exercises.length };
}

export function startWorkout(template: WorkoutTemplate, date: string, trainer: string, mode = "Z trenerem"): Workout {
  return {
    id: newId("workout"), templateId: template.id, name: template.name, date, trainer, mode,
    status: "draft", note: "", nextNote: "",
    exercises: template.exercises.map(exercise => ({ ...structuredClone(exercise), id: newId("exercise"),
      skipped: false, note: "", quickValue: undefined, quickLoad: undefined, sets: Array.from({ length: exercise.plannedSets }, () => ({ id: newId("set"), value: "", load: "", done: false })),
    })),
  };
}
export function repeatWorkout(previous: Workout, date: string, trainer: string) {
  const template = { id: previous.templateId, name: previous.name, description: "", exercises: previous.exercises.map(exercise => ({
    ...exercise, previous: exercise.sets.filter(set => set.done).map(set => ({ value: set.value, load: set.load })),
  })) };
  return startWorkout(template, date, trainer, previous.mode);
}
export function applyQuickValues(exercise: CoachingExercise, values: string, load: string): CoachingExercise | null {
  const parts = values.split("/").map(part => part.trim());
  if (!parts.length || parts.some(part => numeric(part) === null) || parts.length > 12) return null;
  // One explicitly entered result applies to all planned sets; slash-separated results map one to one.
  const expanded = parts.length === 1 ? exercise.sets.map(() => parts[0]) : Array.from({ length: Math.max(exercise.sets.length, parts.length) }, (_, index) => parts[index] ?? "");
  return { ...exercise, skipped: false, quickValue: undefined, quickLoad: undefined, sets: expanded.map((value, i) => ({
    id: exercise.sets[i]?.id ?? newId("set"), value, load: value === "" ? "" : load.trim(), done: value !== "",
  })) };
}

export function prepareWorkoutForSave(workout: Workout): { ok: true; workout: Workout } | { ok: false; exercise: string } {
  const exercises: CoachingExercise[] = [];
  for (const original of workout.exercises) {
    let exercise = original;
    if (!exercise.skipped && exercise.quickValue?.trim()) {
      const applied = applyQuickValues(exercise, exercise.quickValue, exercise.quickLoad ?? "");
      if (!applied) return { ok: false, exercise: exercise.name };
      exercise = applied;
    }
    if (!exercise.skipped && exercise.sets.some(set => set.value.trim() && numeric(set.value) === null)) return { ok: false, exercise: exercise.name };
    exercises.push({ ...exercise, sets: exercise.sets.map(set => ({ ...set, done: !exercise.skipped && canConfirmSet(set) })) });
  }
  return { ok: true, workout: { ...workout, exercises } };
}

function exercise(id: string, name: string, section: string, target: string, load: string, previous: string[], count = 3, kind: ExerciseKind = "reps", loadUnit = "kg", instructions = "") : CoachingExercise {
  return { id, name, section, kind, target, loadTarget: load, loadUnit,
    previous: previous.map(value => ({ value, load })),
    sets: Array.from({ length: count }, (_, i) => ({ id: `${id}-${i}`, value: "", load: "", done: false })),
    note: "", instructions, rest: "90", tempo: "", skipped: false, plannedSets: count,
  };
}
export const exerciseLibrary: CoachingExercise[] = [
  exercise("goblet", "Przysiad goblet", "Główne", "8–10", "16", ["10", "10", "8"], 3, "reps", "kg", "Spokojne zejście. Utrzymaj stabilną pozycję i komfortowy zakres ruchu."),
  exercise("row", "Wiosłowanie hantlą", "Główne", "10 na stronę", "12,5", ["10", "10", "10"], 3, "reps", "kg / szt.", "Liczba powtórzeń na każdą stronę. Zatrzymaj ruch na moment u góry."),
  exercise("rdl", "RDL z hantlami", "Główne", "8–10", "12,5", ["10", "8", "8"], 3, "reps", "kg / szt."),
  exercise("press", "Wyciskanie hantli na skosie", "Główne", "8–10", "10", ["10", "8", "8"], 3, "reps", "kg / szt."),
  exercise("pull", "Podciąganie z gumą", "Dodatkowe", "5–8", "fioletowa", ["6", "6", "5"], 3, "reps", "guma"),
  exercise("deadbug", "Dead bug", "Core", "10 na stronę", "", ["10", "10", "10"], 3, "reps", ""),
  exercise("plank", "Plank", "Core", "30–45", "", ["40", "35", "35"], 3, "time", ""),
  exercise("bike", "Airbike · interwały", "Kondycja", "30", "", ["30", "30", "30", "30"], 4, "time", "", "30 sekund pracy / 60 sekund spokojnego tempa."),
  exercise("farmer", "Spacer farmera", "Dodatkowe", "20", "16", ["20", "20", "20"], 3, "distance", "kg / szt."),
  exercise("hip", "Hip thrust", "Główne", "8–10", "50", ["10", "10", "8"], 3),
  exercise("step", "Wejście na podest", "Główne", "8 na stronę", "5", ["8", "8", "8"], 3, "reps", "kg / szt."),
];

export function createDemoData(profile = "strength", base = new Date()): CoachingData {
  const pick = (...ids: string[]) => ids.map(id => structuredClone(exerciseLibrary.find(item => item.id === id)!));
  const templates: WorkoutTemplate[] = [
    { id: "a", name: "Trening A · Całe ciało", description: "Siła i kontrola ruchu", exercises: pick("goblet", "row", "press", "plank", "bike") },
    { id: "b", name: "Trening B · Całe ciało", description: "Tył ciała i stabilizacja", exercises: pick("rdl", "pull", "step", "deadbug", "farmer") },
    { id: "home", name: "Krótki trening w domu", description: "Ruch między spotkaniami", exercises: pick("deadbug", "plank") },
  ];
  if (profile === "conditioning") {
    templates[0] = { id: "a", name: "Trening A · Siła i kondycja", description: "Przygotowanie do biegu z przeszkodami", exercises: pick("rdl", "row", "farmer", "bike") };
  }
  if (profile === "mobility") {
    templates[0] = { id: "a", name: "Trening A · Spokojny powrót", description: "Komfort ruchu i regularność", exercises: pick("step", "row", "deadbug", "plank") };
  }
  const history: Workout[] = [3, 7, 10, 14].map((days, index) => {
    const template = templates[index % 2];
    const workout = startWorkout(template, dateBefore(days, base), index === 1 ? "Tomasz Mazur" : "Marta Zielińska", index === 2 ? "W małej grupie" : "Z trenerem");
    workout.id = `history-${index}`; workout.status = "completed";
    workout.exercises = workout.exercises.map(item => ({ ...item, sets: item.sets.map((set, i) => ({
      ...set, value: item.previous[i]?.value ?? "8", load: item.loadTarget, done: true,
    })) }));
    workout.note = ["Dobra kontrola ruchu. Ostatnia seria przysiadu z mniejszym zapasem.", "Spokojne tempo, bez zmian w planie.", "Pełny trening. Wiosłowanie wykonane pewniej niż ostatnio.", "Pierwszy tydzień nowego bloku. Ustalenie obciążeń."][index];
    workout.nextNote = index === 0 ? "W przysiadzie zostań przy 16 kg. Najpierw wyrównaj wszystkie serie do 10 powtórzeń." : "";
    return workout;
  });
  const measurements: Measurement[] = [0, 1, 2, 3].map((index) => ({
    id: `measure-${index}`, date: dateBefore(index * 14 + 2, base), author: "Marta Zielińska", note: index === 0 ? "Pomiar kontrolny przed kolejnym blokiem." : "",
    values: { weight: ["64,2", "64,5", "65,1", "65,4"][index], waist: ["72", "72,5", "73", "73,5"][index], abdomen: "81", chest: "88", hip: "96", thighL: "54", thighR: "54,5", armL: "27", armR: "27,5", calfL: "35", calfR: "35", forearmL: "23", forearmR: "23" },
  }));
  return {
    version: 2, templates, draft: null, history, measurements,
    plan: { id: "plan-initial", name: "Siła i regularność · blok 1", goal: "Dwa treningi w tygodniu. Stopniowo zwiększamy obciążenia.", startsAt: dateBefore(14, base), endsAt: dateBefore(-28, base), routines: structuredClone(templates.slice(0, 2)), author: "Marta Zielińska · przykład" },
    planHistory: [], visitWorkouts: {},
    wellbeing: [0, 1, 2].map(index => ({ id: `wellbeing-${index}`, date: dateBefore(index * 7 + 1, base), sleep: [4, 3, 4][index], energy: [4, 3, 3][index], recovery: 4, stress: [2, 4, 2][index], pain: "0", area: "", note: index === 0 ? "Więcej snu w tym tygodniu. Gotowość do kolejnego treningu." : "", author: "Marta Zielińska" })),
    info: {
      goal: profile === "conditioning" ? "Przygotowanie do biegu z przeszkodami" : profile === "mobility" ? "Powrót do regularnego ruchu" : "Więcej siły i pewności w ruchu",
      priorities: "2 treningi w tygodniu. Budowanie regularności i stopniowy wzrost obciążeń.",
      important: "Zapytaj o samopoczucie przed treningiem. W przysiadzie pilnuj spokojnego zejścia i komfortowego zakresu.",
      injuries: "Dawne skręcenie prawej kostki. Obecnie bez zgłaszanych dolegliwości.",
      limitations: "Obserwuj komfort kolan przy zwiększaniu zakresu ruchu.",
      activity: "Spacery 3–4 razy w tygodniu, okazjonalnie rower.", work: "Praca głównie siedząca, około 8 godzin dziennie.",
      sleep: "Zwykle 7 godzin. W tygodniach z większą ilością pracy sen krótszy.", nutrition: "Regularne posiłki, bez ustalonego jadłospisu.", hydration: "Około 2 l wody dziennie.",
      author: "Marta Zielińska", updatedAt: dateBefore(14, base),
      assessments: [
        { id: "assessment-1", name: "Przysiad bez obciążenia", left: "Stabilnie", right: "Stabilnie", note: "Spokojny ruch, kontrola stóp.", date: dateBefore(14, base) },
        { id: "assessment-2", name: "Ruchomość stawu skokowego", left: "9 cm", right: "8 cm", note: "Test kolano do ściany.", date: dateBefore(14, base) },
        { id: "assessment-3", name: "Uniesienie ramion", left: "Swobodnie", right: "Swobodnie", note: "Bez zgłaszanego dyskomfortu.", date: dateBefore(14, base) },
      ],
    },
  };
}

export function visitKey(visit: Pick<CoachingVisit, "sessionId" | "clientId">) { return `${visit.sessionId}:${visit.clientId}`; }
export function visitLabel(visit: CoachingVisit) {
  const start = new Date(visit.startAt), end = new Date(visit.endAt);
  const time = (date: Date) => date.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });
  return `${formatDate(localDate(start), true)} · ${time(start)}–${time(end)}`;
}
export function visitReadOnly(visit: CoachingVisit) {
  return /cancel|anul|no.?show|nieobec|absent|excused/i.test(`${visit.status} ${visit.attendanceStatus ?? ""}`);
}
export function defaultVisit(visits: CoachingVisit[], now = new Date()) {
  const available = visits.filter(visit => !visitReadOnly(visit)).sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
  return available.find(visit => Date.parse(visit.endAt) >= now.getTime()) ?? available.at(-1) ?? visits[0];
}
export function allWorkouts(data: CoachingData) {
  return [...Object.values(data.visitWorkouts), ...data.history, ...(data.draft ? [data.draft] : [])].sort((a, b) => Date.parse(b.visit?.startAt ?? `${b.date}T00:00:00`) - Date.parse(a.visit?.startAt ?? `${a.date}T00:00:00`));
}
export function suggestedRoutine(data: CoachingData, visit: CoachingVisit) {
  const completed = Object.values(data.visitWorkouts).filter(item => item.visit && Date.parse(item.visit.startAt) < Date.parse(visit.startAt) && (item.status === "completed" || item.status === "partial"));
  return data.plan.routines[completed.length % data.plan.routines.length] ?? data.plan.routines[0];
}
export function workoutForVisit(data: CoachingData, visit: CoachingVisit, template?: WorkoutTemplate): Workout {
  const saved = data.visitWorkouts[visitKey(visit)];
  if (saved) return { ...saved, visit, date: localDate(new Date(visit.startAt)), trainer: visit.trainer, mode: visit.mode };
  const routine = template ?? suggestedRoutine(data, visit) ?? { id: "custom", name: "Trening indywidualny", description: "", exercises: [] };
  const workout = startWorkout(routine, localDate(new Date(visit.startAt)), visit.trainer, visit.mode);
  const history = allWorkouts(data).filter(item => Date.parse(item.visit?.startAt ?? `${item.date}T00:00:00`) < Date.parse(visit.startAt));
  const key = visitKey(visit);
  return { ...workout, id: `visit-${key}`, visit, planId: data.plan.id, exercises: workout.exercises.map((exercise, index) => {
    const previous = history.flatMap(item => item.exercises).find(item => !item.skipped && item.name === exercise.name && item.kind === exercise.kind && item.loadUnit === exercise.loadUnit && item.sets.some(set => set.done));
    return { ...exercise, id: `${key}-e-${index}`, previous: previous?.sets.filter(set => set.done).map(set => ({ value: set.value, load: set.load })) ?? [], sets: exercise.sets.map((set, i) => ({ ...set, id: `${key}-e-${index}-s-${i}` })) };
  }) };
}
export function saveVisitWorkout(data: CoachingData, visit: CoachingVisit, workout: Workout): CoachingData {
  if (workout.visit && visitKey(workout.visit) !== visitKey(visit)) throw new Error("Workout belongs to another visit or client");
  return { ...data, visitWorkouts: { ...data.visitWorkouts, [visitKey(visit)]: { ...structuredClone(workout), visit: structuredClone(visit), date: localDate(new Date(visit.startAt)), trainer: visit.trainer, mode: visit.mode } } };
}
export function clonePlan(plan: Pick<ClientPlan, "name" | "goal" | "routines">, author: string): ClientPlan {
  return { id: newId("plan"), name: plan.name, goal: plan.goal, startsAt: localDate(), endsAt: "", author,
    routines: plan.routines.map(routine => ({ ...structuredClone(routine), id: newId("routine"), exercises: routine.exercises.map(exercise => ({ ...structuredClone(exercise), id: newId("exercise"), previous: [], note: "", skipped: false, sets: Array.from({ length: exercise.plannedSets }, () => ({ id: newId("set"), value: "", load: "", done: false })) })) })) };
}

export function parseDemoData(raw: string | null): CoachingData | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as CoachingData;
    const validDate = (date: string) => typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(new Date(`${date}T12:00:00`).getTime());
    const validExercise = (item: CoachingExercise) => item && [item.id, item.name, item.section, item.target, item.loadTarget, item.loadUnit, item.note, item.instructions, item.rest, item.tempo].every(field => typeof field === "string") && Number.isInteger(item.plannedSets) && item.plannedSets >= 1 && item.plannedSets <= 12 && ["reps", "time", "distance"].includes(item.kind) && Array.isArray(item.previous) && item.previous.every(set => set && typeof set.value === "string" && typeof set.load === "string") && Array.isArray(item.sets) && item.sets.length > 0 && item.sets.length <= 12 && item.sets.every(set => set && typeof set.id === "string" && typeof set.value === "string" && typeof set.load === "string" && typeof set.done === "boolean");
    const validTemplate = (item: WorkoutTemplate) => item && [item.id, item.name, item.description].every(field => typeof field === "string") && Array.isArray(item.exercises) && item.exercises.every(validExercise);
    const validPlan = (plan: ClientPlan) => plan && [plan.id, plan.name, plan.goal, plan.author].every(field => typeof field === "string") && validDate(plan.startsAt) && (plan.endsAt === "" || validDate(plan.endsAt)) && Array.isArray(plan.routines) && plan.routines.length > 0 && plan.routines.every(validTemplate);
    const validWorkout = (workout: Workout) => workout && [workout.id, workout.templateId, workout.name, workout.note, workout.nextNote, workout.trainer, workout.mode].every(field => typeof field === "string") && validDate(workout.date) && ["draft", "prepared", "partial", "completed"].includes(workout.status) && Array.isArray(workout.exercises) && workout.exercises.every(validExercise);
    if (![1, 2].includes(value.version) || !Array.isArray(value.templates) || !value.templates.every(item => item && typeof item.name === "string" && Array.isArray(item.exercises) && item.exercises.every(validExercise)) || !Array.isArray(value.history) || !value.history.every(workout => validWorkout(workout) && validDate(workout.date)) || (value.draft !== null && !validWorkout(value.draft)) || !Array.isArray(value.measurements) || !value.measurements.every(item => item && validDate(item.date) && item.values && typeof item.values === "object" && Object.values(item.values).every(entry => typeof entry === "string")) || !Array.isArray(value.wellbeing) || !value.wellbeing.every(item => item && validDate(item.date)) || !value.info || typeof value.info.goal !== "string" || !validDate(value.info.updatedAt) || !Array.isArray(value.info.assessments) || !value.info.assessments.every(item => item && typeof item.name === "string" && validDate(item.date))) return null;
    if (!value.plan) value.plan = { id: "plan-migrated", name: "Plan klienta", goal: value.info.goal, startsAt: localDate(), endsAt: "", author: "Trener · demo", routines: structuredClone(value.templates) };
    if (!validPlan(value.plan) || !value.templates.every(validTemplate)) return null;
    value.planHistory ??= [];
    value.visitWorkouts ??= {};
    if (!Array.isArray(value.planHistory) || !value.planHistory.every(validPlan) || typeof value.visitWorkouts !== "object" || !value.visitWorkouts || Array.isArray(value.visitWorkouts) || !Object.entries(value.visitWorkouts).every(([key, workout]) => validWorkout(workout) && workout.visit && key === visitKey(workout.visit) && Number.isInteger(workout.visit.clientId) && Number.isInteger(workout.visit.sessionId) && [workout.visit.clientName, workout.visit.trainer, workout.visit.location, workout.visit.status, workout.visit.mode].every(field => typeof field === "string") && Number.isFinite(Date.parse(workout.visit.startAt)) && Number.isFinite(Date.parse(workout.visit.endAt)))) return null;
    return { ...value, version: 2 };
  } catch { return null; }
}
