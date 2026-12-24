// TASKS.csv #5542 — the guided cut-off on a body whose host is all on the detection floor, and a word when its edge is sharp. Made-up holes and grades.
import test from "node:test";
import assert from "node:assert/strict";
import { autoGradeShell } from "../src/lib/auto/autoGradeShell.js";
import { floorBreak, edgeSharpness } from "../src/lib/auto/sharpBreak.js";

// 25 vertical holes on a 50 m grid, 1 m samples; f: the grade at x, y and depth
const drill = (f) => {
  const collars = [], samples = [];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
    const hole_id = `DH-23-${i}${j}`, x = 50 * i, y = 50 * j; collars.push({ hole_id, x, y, z: 100, length: 80 });
    for (let d = 0; d < 80; d++) samples.push({ hole_id, x, y, z: 99.5 - d, from: d, to: d + 1, value: f(x, y, d, (i * 7 + j * 13 + d * 5) % 11) });
  }
  return { collars, samples, unit: "%" };
};
const inBody = (x, d) => d >= 30 + x / 20 && d < 42 + x / 20;
const lens = drill((x, y, d, k) => (inBody(x, d) ? 3 + 0.65 * k + 0.0007 * x + 0.0003 * y + 0.001 * d : 0.005)); // 3 to 9.7 %, no value twice in a host all on the floor
const sheet = drill((x, y, d, k) => (inBody(x, d) ? 0.5 + 0.1 * k : 0.07 + 0.004 * k)); // a host that is measured
const gradual = drill((x, y, d, k) => Math.max(0.0025, 2 * Math.exp(-0.5 * ((d - 40) / 9) ** 2) * (0.9 + 0.02 * k))); // fades out to the floor
const sharpNote = /^Sharp edges/;

test("a host all on the floor: the cut-off is the body's own lower edge, not a split inside the body", () => {
  const r = autoGradeShell(lens);
  assert.ok(r.values.cutoff >= 3 && r.values.cutoff <= 3.7, String(r.values.cutoff));
  assert.equal(r.values.sharp, true);
  assert.ok(r.notes.some((n) => sharpNote.test(n)) && !r.notes.some((n) => /do not split clearly/.test(n)), r.notes.join(" | "));
});

test("a measured host: the cut-off stays where it was, and the sharp edge is said", () => {
  const r = autoGradeShell(sheet);
  assert.ok(r.values.cutoff > 0.12 && r.values.cutoff < 0.5, String(r.values.cutoff));
  assert.ok(r.values.sharp && r.notes.some((n) => sharpNote.test(n)));
});

test("a gradual body keeps its cut-off, floor or not, and nothing is said", () => {
  const r = autoGradeShell(gradual);
  assert.equal(r.values.sharp, false);
  assert.ok(!r.notes.some((n) => sharpNote.test(n)));
  assert.ok(r.values.cutoff > 0.02, String(r.values.cutoff));
});

test("the two readings by themselves", () => {
  assert.equal(floorBreak(Array.from({ length: 40 }, (_, i) => 0.006 + 0.001 * i), { floor: 0.005 }), null, "grades from right above the floor");
  assert.equal(floorBreak(Array.from({ length: 40 }, (_, i) => 3 + i / 10), { floor: 0.005 }), 3.2);
  assert.equal(edgeSharpness(lens.samples, 1).share, 1);
  assert.equal(edgeSharpness(gradual.samples, 0.2).share, 0);
  assert.equal(edgeSharpness(lens.samples.slice(0, 80), 1).sharp, false, "two contacts are too few");
  assert.equal(edgeSharpness(lens.samples.map((s) => (s.value < 1 ? { ...s, value: 5, lt: true } : s)), 1).contacts, 0, "a '<' result above the cut-off is no grade");
});

// the app keeps the '<' of an import: '<0.01' comes as 0.005 with lt, and such results are left out before the repeated lowest value is looked for
const flagged = (D, limitOf = () => 0.01) => ({ ...D, samples: D.samples.map((s, i) => (s.value <= 0.005 ? { ...s, value: limitOf(i) / 2, lt: true } : s)) });
test("a host reported '<' gives the same cut-off as one stored at its half limit, at one limit or several", () => {
  const plain = autoGradeShell(lens).values;
  for (const D of [flagged(lens), flagged(lens, (i) => [0.01, 0.02, 0.05][i % 3])]) {
    const v = autoGradeShell(D).values;
    assert.equal(v.cutoff, plain.cutoff);
    assert.equal(v.sharp, true);
  }
});

test("'<' results at a limit near the body's own grades are no floor under it, and a gradual body reported '<' keeps its cut-off", () => {
  assert.notEqual(autoGradeShell(flagged(lens, () => 2)).values.cutoff, autoGradeShell(lens).values.cutoff);
  const g = autoGradeShell(flagged(gradual)).values;
  assert.equal(g.sharp, false);
  assert.ok(g.cutoff > 0.02, String(g.cutoff));
});

test("the warning: a shell cut from the floor is to be checked, not called too large; elsewhere it is likely too large", () => {
  const said = (D) => autoGradeShell(D).notes.filter((n) => sharpNote.test(n));
  assert.deepEqual(said(lens), ["Sharp edges: check this shell against the holes."]);
  assert.deepEqual(said(flagged(lens)), ["Sharp edges: check this shell against the holes."]);
  assert.deepEqual(said(sheet), ["Sharp edges: this shell is likely too large."]);
  assert.deepEqual(said(gradual), []);
});

test("the reason for the cut-off (#5576): the low end of the body's grades where it was read from the floor, the best split elsewhere", () => {
  const why = (D) => autoGradeShell(D).reasons.find((r) => r.field === "cutoff").text;
  for (const D of [lens, flagged(lens)]) {
    const r = autoGradeShell(D), c = r.values.cutoff, text = why(D);
    assert.equal(text, `Cut-off ${c} %: the low end of the body's grades, above the detection floor (${Math.round(100 * r.values.shareAbove)} % of the sampled length is above it, in ${r.values.holesAbove} holes).`);
  }
  for (const D of [sheet, gradual, flagged(gradual)]) assert.match(why(D), /^Cut-off [\d.]+ %: where these grades split best into a low background and a higher group \(/);
});

// TASKS.csv #5573 — two detection limits, and some host results measured between them: the body's lower edge is still read
test("results measured between two '<' limits are host: the cut-off is still the body's lower edge", () => {
  const limit = (i) => (i % 2 ? 0.005 : 0.05); // two labs: every other sample was run at the higher limit
  const two = { ...lens, samples: lens.samples.map((s, i) => {
    if (s.value > 0.005) return s;
    if (i % 9 === 0) return { ...s, value: 0.006 + 0.001 * (i % 37) }; // about 1 in 9 of the host: measured, between the two limits
    return { ...s, value: limit(i) / 2, lt: true };
  }) };
  const r = autoGradeShell(two);
  assert.equal(r.values.cutoff, autoGradeShell(lens).values.cutoff);
  assert.equal(r.values.sharp, true);
  assert.equal(floorBreak([...Array.from({ length: 30 }, (_, i) => 0.006 + 0.001 * i), ...Array.from({ length: 40 }, (_, i) => 3 + i / 10)], { floor: 0.05 }), 3.2);
});
