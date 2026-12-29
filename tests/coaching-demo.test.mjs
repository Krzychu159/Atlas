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
