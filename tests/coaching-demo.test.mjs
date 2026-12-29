import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const exports = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync("app/components/clients/coaching/demo-data.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports, Intl, Date, structuredClone, crypto });
const { createDemoData, startWorkout, repeatWorkout, applyQuickValues, workoutStats, canConfirmSet, parseDemoData, prepareWorkoutForSave } = exports;
const { visitKey, defaultVisit, visitReadOnly, workoutForVisit, saveVisitWorkout, clonePlan, suggestedRoutine } = exports;
const data = () => createDemoData("strength", new Date(2026, 11, 29));

test("starting and repeating a workout preserves targets but requires fresh actual results", () => {
  const sample = data();
  const workout = startWorkout(sample.templates[0], "2026-12-29", "Trener");
  assert.equal(workoutStats(workout).done, 0);
  assert.ok(workout.exercises.every(exercise => exercise.sets.every(set => set.value === "" && set.load === "" && !set.done)));
  const repeat = repeatWorkout(sample.history[0], "2026-12-29", "Owner");
  assert.equal(workoutStats(repeat).done, 0);
  assert.ok(repeat.exercises[0].previous.length > 0);
  repeat.exercises[0].target = "20";
  assert.notEqual(sample.history[0].exercises[0].target, "20");
  sample.templates[0].exercises[0].loadTarget = "999";
  assert.notEqual(workout.exercises[0].loadTarget, "999");
});

test("quick entry supports common and per-set results, decimal comma and zero", () => {
  const exercise = data().templates[0].exercises[0];
  const common = applyQuickValues(exercise, "8", "12,5");
  assert.equal(common.sets.length, 3);
  assert.ok(common.sets.every(set => set.done && set.value === "8" && set.load === "12,5"));
  const detailed = applyQuickValues(exercise, "8 / 6,5 / 0", "16");
  assert.equal(detailed.sets.map(set => set.value).join("|"), "8|6,5|0");
  assert.equal(canConfirmSet(detailed.sets[2]), true);
  for (const invalid of ["", "8/", "8//6", "8-6", "8/abc", "-1", "Infinity"]) {
    assert.equal(applyQuickValues(exercise, invalid, "16"), null, invalid);
  }
  const fewer = applyQuickValues(exercise, "6/10", "");
  assert.equal(fewer.sets.map(set => set.value).join("|"), "6|10|", "slash-separated results remain results, never dates");
  assert.equal(fewer.sets[2].done, false, "a missing planned set must remain unconfirmed");
  assert.equal(fewer.plannedSets, 3, "actual results must not rewrite the planned number of sets");
});

test("confirmation counts omit skipped exercises and empty unconfirmed fields", () => {
  const workout = startWorkout(data().templates[0], "2026-12-29", "Trener");
  const total = workoutStats(workout).total;
  workout.exercises[0] = applyQuickValues(workout.exercises[0], "8", "16");
  assert.equal(workoutStats(workout).done, 3);
  workout.exercises[0].skipped = true;
  assert.equal(workoutStats(workout).done, 0);
  assert.equal(workoutStats(workout).total, total - 3);
  workout.exercises[1].sets[0].done = true;
  assert.equal(workoutStats(workout).done, 0);
});

test("persisted draft round-trips and malformed local content falls back safely", () => {
  const sample = data();
  sample.draft = startWorkout(sample.templates[0], "2026-12-29", "Trener");
  sample.draft.exercises[0].quickValue = "10 / ";
  const restored = parseDemoData(JSON.stringify(sample));
  assert.equal(restored.draft.exercises[0].quickValue, "10 / ");
  assert.equal(workoutStats(restored.draft).done, 0);
  for (const invalid of [null, "null", "{}", "not json", '{"version":2}', JSON.stringify({ ...sample, templates: null }), JSON.stringify({ ...sample, history: [{ date: "2026-12-29" }] })]) assert.equal(parseDemoData(invalid), null);
});

test("different example clients receive independent plans, results and measurements", () => {
  const strength = data();
  const conditioning = createDemoData("conditioning", new Date(2026, 11, 29));
  conditioning.info.goal = "Zmieniony cel";
  conditioning.measurements[0].values.weight = "90";
  assert.notEqual(strength.info.goal, conditioning.info.goal);
  assert.notEqual(strength.measurements[0].values.weight, "90");
  assert.notEqual(strength.templates[0].name, conditioning.templates[0].name);
});

test("one save confirms entered results, preserves empty sets and rejects invalid input", () => {
  const workout = startWorkout(data().templates[0], "2026-12-29", "Trener");
  workout.exercises[0].sets[0].value = "10";
  workout.exercises[0].sets[0].load = "16";
  workout.exercises[0].sets[1].value = "0";
  const prepared = prepareWorkoutForSave(workout);
  assert.equal(prepared.ok, true);
  assert.equal(workoutStats(prepared.workout).done, 2);
  assert.equal(prepared.workout.exercises[0].sets[2].done, false);
  assert.equal(workout.exercises[0].sets[0].done, false, "review never mutates the running draft");
  workout.exercises[1].sets[0].value = "abc";
  assert.equal(prepareWorkoutForSave(workout).ok, false);
  workout.exercises[1].skipped = true;
  assert.equal(prepareWorkoutForSave(workout).ok, true, "skipped exercises do not block saving");
});

const visit = (sessionId = 100, clientId = 132, startAt = "2026-12-29T10:00:00+01:00") => ({ sessionId, clientId, clientName: `Klient ${clientId}`, startAt, endAt: startAt.replace("10:00", "11:00"), trainer: "Prowadzący", location: "Studio", status: "Planned", attendanceStatus: "Pending", mode: "W małej grupie" });

test("a record belongs to a visit and participant, including two visits on one day", () => {
  const first = visit();
  let sample = data();
  const workout = workoutForVisit(sample, first);
  workout.exercises[0].sets[0] = { ...workout.exercises[0].sets[0], value: "9", load: "14", done: true };
  sample = saveVisitWorkout(sample, first, workout);
  assert.equal(workoutForVisit(sample, first).exercises[0].sets[0].value, "9");
  assert.equal(workoutForVisit(sample, visit(100, 131)).exercises[0].sets[0].value, "", "participants never share results");
  assert.equal(workoutForVisit(sample, visit(101, 132, "2026-12-29T18:00:00+01:00")).exercises[0].sets[0].value, "", "a second visit on the same day is separate");
  assert.throws(() => saveVisitWorkout(sample, visit(101), workout), /another visit or client/);
  assert.throws(() => saveVisitWorkout(sample, visit(100, 131), workout), /another visit or client/);
});

test("moving a visit or changing its trainer retains its results and original exercise targets", () => {
  const original = visit();
  const workout = workoutForVisit(data(), original);
  workout.exercises[0].sets[0].value = "9";
  const sample = saveVisitWorkout(data(), original, workout);
  const moved = { ...original, startAt: "2027-01-03T18:00:00+01:00", endAt: "2027-01-03T19:00:00+01:00", trainer: "Inny trener" };
  const restored = workoutForVisit(sample, moved);
  assert.equal(visitKey(moved), visitKey(original));
  assert.equal(restored.date, "2027-01-03");
  assert.equal(restored.trainer, "Inny trener");
  assert.equal(restored.exercises[0].sets[0].value, "9");
  assert.equal(restored.templateId, workout.templateId);
});

test("preparation and client-plan edits never turn targets into results or rewrite prepared visits", () => {
  const first = visit();
  const second = visit(101, 132, "2026-12-30T10:00:00+01:00");
  let sample = data();
  const prepared = { ...workoutForVisit(sample, first), status: "prepared" };
  sample = saveVisitWorkout(sample, first, prepared);
  assert.equal(workoutStats(prepared).done, 0);
  assert.ok(prepared.exercises.every(exercise => exercise.sets.every(set => set.value === "" && !set.done)));
  sample.plan.routines[0].exercises[0].loadTarget = "99";
  sample.plan.routines[0].exercises[0].name = "Nowe ćwiczenie";
  const snapshot = workoutForVisit(sample, first);
  assert.equal(snapshot.exercises[0].loadTarget, "16");
  assert.equal(snapshot.exercises[0].name, "Przysiad goblet");
  assert.equal(workoutForVisit(sample, second).exercises[0].loadTarget, "99");
  assert.equal(suggestedRoutine(sample, second).id, sample.plan.routines[0].id, "prepared visits do not advance the completed A/B sequence");
});

test("plans copied from a shared template are independent and contain no previous client results", () => {
  const original = data().plan;
  original.routines[0].exercises[0].sets[0].value = "10";
  const copied = clonePlan(original, "Trener");
  const other = clonePlan(original, "Owner");
  copied.routines[0].exercises[0].loadTarget = "70";
  assert.notEqual(copied.id, original.id);
  assert.notEqual(copied.routines[0].id, other.routines[0].id);
  assert.equal(other.routines[0].exercises[0].loadTarget, "16");
  assert.equal(original.routines[0].exercises[0].loadTarget, "16");
  assert.ok(copied.routines[0].exercises[0].sets.every(set => !set.done && !set.value && !set.load));
  assert.equal(copied.routines[0].exercises[0].previous.length, 0);
});

test("default selection prefers an ongoing or next visit, with cancelled and absent entries read-only", () => {
  const past = visit(1, 132, "2026-12-28T10:00:00+01:00");
  const today = visit(2);
  const future = visit(3, 132, "2026-12-30T10:00:00+01:00");
  assert.equal(defaultVisit([past, future, today], new Date("2026-12-29T10:30:00+01:00")).sessionId, 2);
  assert.equal(defaultVisit([past, future, today], new Date("2026-12-29T17:00:00+01:00")).sessionId, 3);
  assert.equal(defaultVisit([past, today], new Date("2027-01-01")).sessionId, 2);
  for (const attendanceStatus of ["Absent", "NoShow", "Excused", "Cancelled"]) assert.equal(visitReadOnly({ ...today, attendanceStatus }), true);
  assert.equal(defaultVisit([{ ...today, status: "Cancelled" }, future], new Date("2026-12-29")).sessionId, 3);
  assert.equal(defaultVisit([]), undefined);
});

test("older local examples migrate without discarding their draft, history or edited templates", () => {
  const legacy = data();
  delete legacy.plan; delete legacy.planHistory; delete legacy.visitWorkouts;
  legacy.version = 1;
  legacy.templates[0].name = "Własny trening";
  legacy.draft = startWorkout(legacy.templates[0], "2026-12-29", "Trener");
  legacy.draft.exercises[0].sets[0].value = "7";
  const restored = parseDemoData(JSON.stringify(legacy));
  assert.equal(restored.version, 2);
  assert.equal(restored.plan.routines[0].name, "Własny trening");
  assert.equal(restored.draft.exercises[0].sets[0].value, "7");
  assert.equal(restored.history.length, legacy.history.length);
  const bound = saveVisitWorkout(restored, visit(), workoutForVisit(restored, visit()));
  assert.equal(parseDemoData(JSON.stringify(bound)).visitWorkouts[visitKey(visit())].visit.clientId, 132);
  bound.visitWorkouts["wrong:key"] = bound.visitWorkouts[visitKey(visit())];
  assert.equal(parseDemoData(JSON.stringify(bound)), null, "damaged bindings are not loaded into another visit");
});
