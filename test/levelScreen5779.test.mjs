// TASKS.csv #5779 — Level surveys with the shared parts, as Matt approved: chips, the plot in the lists' unit with its key beside it, three tiles. Mounted: its three steps and
// everything it said stay, and what it writes is the library's. Made-up samples.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { loadWindow, openWindow, closeWindows, wait } from "./helpers/toolWindow.mjs";
import { fitLevelling, writeLevelled } from "../src/lib/levelling.js";

const { default: LevellingPanel } = await loadWindow("LevellingPanel.jsx");
test.afterEach(closeWindows);

const elements = [{ symbol: "Au", unit: "ppm" }, { symbol: "Cu", unit: "ppm" }];
// n sites 200 m apart, each sampled by both surveys 5 m apart; "new" reads about twice "old"
const pairs = (n, far = 5) => Array.from({ length: n }, (_, i) => { const v = 0.01 * (1 + ((i * 7) % 13)), at = { medium: "SOIL", y: 6000000 }; return [
  { ...at, sample_id: `n${i}`, x: 500000 + i * 200, attrs: { lab: "new" }, values: { Au: v * 2 * (i % 9 === 4 ? 6 : 1), Cu: 50 + i } },
  { ...at, sample_id: `o${i}`, x: 500000 + i * 200 + far, attrs: { lab: "old" }, values: { Au: v, Cu: 20 + i } }]; }).flat();
const open = async (surfaceSamples) => { const w = await openWindow(React.createElement(LevellingPanel, { onClose() {} }), { surfaceSamples, surfaceElements: elements, project: {}, assayElements: [] }); return w; };
const pick = async (w) => { await w.set("Element", "Au"); await w.set("Told apart by", "lab"); await w.set("Reference", "new"); };
const next = (w) => w.click("Next");
const fine = (s) => fitLevelling(s, { symbol: "Au", medium: "SOIL", column: "lab", reference: "new", survey: "old", radiusM: 25 });

test("one survey under the column says so and stops; two go on", async () => {
  const w = await open(pairs(20)); assert.match(w.text(), /One survey under this column: choose another, such as year or lab\./); assert.equal(w.one("button", "Next").props.disabled, true);
  await pick(w); assert.equal(w.one("button", "Next").props.disabled, false); assert.match(w.text(), /new \(20\)/);
});

test("Ties: the chips are the library's figures; the axes say g/t for gold; the key names each line and counts the ties that weigh less", async () => {
  const s = pairs(20), f = fine(s), w = await open(s); await pick(w); await next(w);
  assert.match(w.text(), /Shared sites 20Median × 2Most between × 2 and × \d+/); assert.equal(f.ties.n, 20); assert.equal(+f.ties.factor.toPrecision(3), 2);
  assert.match(w.text(), /old \(g\/t\)/); assert.match(w.text(), /new \(g\/t\)/); assert.doesNotMatch(w.text(), /\(ppm\)/);
  for (const r of [/1:1 \(no difference\)/, /Median ratio/, /Huber line/, /○ \d+ tie\(s\) weigh less in the line/, /do not trust the level there\./, /log ref = \S+ \+ \S+ × log value; \d+ of 20 down-weighted/]) assert.match(w.text(), r);
  const q = w.named("input", /^Quantile matching/)[0]; assert.equal(q.props.disabled, true); assert.match(w.text(), /\(needs 30 samples in each: 20 and 20 here\)/);
});

test("too few ties: said, with what is needed, and Next waits; a larger distance finds them and the fold says it changed", async () => {
  const w = await open(pairs(20, 40)); await pick(w); await next(w); assert.match(w.text(), /0 shared sites; \d+ needed\. A larger distance finds more\./); assert.equal(w.one("button", "Next").props.disabled, true);
  await w.set("Same site (m)", 60, "input"); await w.act(() => wait(60)); assert.match(w.text(), /Shared sites 20/); assert.match(w.text(), /1 changed: Same site \(m\)/); assert.equal(w.one("button", "Next").props.disabled, false);
});

for (const [name, method, label] of [["the median", "ties", null], ["the Huber line", "huber", /^Fit a line/], ["quantile matching", "quantile", /^Quantile matching/]]) test(`Result with ${name}: three tiles in g/t, the way it was levelled, the red note only when not tied, and Write puts the library's column in`, async () => {
  const s = pairs(40), w = await open(s); await pick(w); await next(w); if (label) await w.tick(label); await next(w);
  assert.match(w.text(), /Median Au/); assert.match(w.words(w.has("data-level-tiles")[0]), /^Reference: new\S+ g\/tMaximum \S+old before\S+ g\/tMaximum \S+old after\S+ g\/tMaximum \S+$/);
  assert.match(w.text(), method === "ties" ? /Level × 2Shared sites 40/ : method === "huber" ? /Fit a line \(Huber\)Shared sites 40/ : /Quantile matching/);
  assert.equal(/Estimated, not tied/.test(w.text()), method === "quantile");
  await w.click("Write Au_lev"); assert.match(w.text(), /"Au_lev" written: 40 levelled and 40 reference samples in SOIL\./);
  const r = writeLevelled(s, elements, fine(s), method, { symbol: "Au", medium: "SOIL", column: "lab", reference: "new", survey: "old", radiusM: 25 });
  assert.deepEqual(w.store().surfaceSamples, r.samples); assert.deepEqual(w.store().surfaceElements, r.elements);
});
