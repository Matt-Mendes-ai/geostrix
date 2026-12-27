// TASKS.csv #5869 — the 3D DC / IP pane says what is missing: lineIn3d gives the reason, and the pane showed none when fewer than two lines were ready.
// Made-up lines; which lines are accepted is not changed.
import fs from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";
import { lineIn3d } from "../src/lib/dcip3d.js";

const READINGS = [[0, 25, 50, 75], [25, 50, 75, 100], [50, 75, 100, 125]];
const entry = (name, y, line = {}) => ({ name, readings: READINGS, rho: [100, 110, 120], line: { x0: "1000", y0: String(y), x1: "1200", y1: String(y), ground: "750", scale: "", stations: null, ...line }, savedAt: "2026-12-27T00:00:00Z" });
const NO_GROUND = { ground: "" }, SLOPE = { positions: "slope" }, SAME = { x1: "1000", y1: "5300" };
const B = await buildStore(`export { default as Pane } from "./src/components/Dcip3dPanel.jsx";`);

async function pane(lines) {
  const v = await mount(B); globalThis.document ??= { activeElement: null, body: {} };
  for (const l of lines) v.s.saveDcipLine(l);
  await until(() => v.s.dcipLines.length === lines.length, "the lines"); v.put(() => React.createElement(B.Pane)); await wait();
  const text = (n) => (typeof n === "string" ? n : (n?.children || []).map(text).join(""));
  return { v, words: () => text(v.root).replace(/\s+/g, " "), blocked: () => v.root.findAll((n) => n.props?.["data-not-ready"] === "").length > 0, chips: () => v.root.findAll((n) => n.type === "button" && /cp-chip--warn/.test(n.props.className || "")) };
}

test("every reason lineIn3d gives has its own sentence, with the lines it is of", async () => {
  const cases = [[NO_GROUND, "No ground elevation. Add terrain, station elevations or a flat ground."], [SLOPE, "Slope distances. Add station elevations, or terrain under the whole line."], [{ x0: "" }, "Not placed. Give it a GPS / station file or two different points, under Place."]];
  for (const [line, says] of cases) {
    const lines = [entry("L1", 5100, line), entry("L2", 5200, line)];
    assert.ok(lines.every((e) => !lineIn3d(e, null).ok));
    const p = await pane(lines), w = p.words();
    assert.ok(p.blocked() && w.includes("0 of 2 lines ready; two needed.") && w.includes("L1, L2") && w.includes(says), w);
  }
});

test("two lines with different reasons: each with its own; a line that starts where it ends is not placed", async () => {
  const w = (await pane([entry("L1", 5100, NO_GROUND), entry("L2", 5300, SAME), entry("L3", 5400)])).words();
  assert.match(w, /1 of 3 lines ready; two needed\./);
  assert.match(w, /L1\s*No ground elevation. Add terrain/); assert.match(w, /L2\s*Not placed. Give it/); assert.doesNotMatch(w, /L3/);
});

test("two of three ready: the run is offered, the third is named with a short word, its sentence one click away", async () => {
  const p = await pane([entry("L1", 5100), entry("L2", 5200), entry("L3", 5300, NO_GROUND)]);
  assert.equal(p.blocked(), false);
  assert.equal(p.v.root.findAll((n) => n.type === "input" && n.props.type === "checkbox").length, 2);
  const [chip] = p.chips(), full = "No ground elevation. Add terrain, station elevations or a flat ground.";
  assert.deepEqual([chip.props.title, p.words().includes(full)], [full, false]);
  assert.match(p.words(), /No ground elevation\s*L3/);
  chip.props.onClick(); await wait(); assert.ok(p.words().includes(full));
});

test("fewer than two saved lines: it says so, and what the one it has lacks; many names are cut short, all of them in the tooltip", async () => {
  assert.match((await pane([])).words(), /Needs two saved lines/);
  const w = (await pane([entry("L1", 5100, NO_GROUND)])).words();
  assert.match(w, /Needs two saved lines/); assert.match(w, /L1\s*No ground elevation. Add/);
  const many = await pane(Array.from({ length: 9 }, (_, i) => entry(`Line ${i + 1}`, 5100 + i * 100, NO_GROUND)));
  assert.match(many.words(), /Line 6 \+ 3 more/); assert.ok(many.v.root.findAll((n) => /Line 7, Line 8, Line 9$/.test(n.props?.title || "")).length > 0);
});

test("in the other languages none of it stays in English", async () => {
  for (const c of ["es", "pt", "fr", "ar"]) {
    const dict = JSON.parse(fs.readFileSync(new URL(`../src/locales/${c}.json`, import.meta.url), "utf8"));
    for (const k of ["Add terrain, station elevations or a flat ground.", "Give it a GPS / station file or two different points, under Place.", "Add station elevations, or terrain under the whole line.", "{n} of {m} lines ready; two needed.", "No ground elevation", "Not placed", "Slope distances"]) assert.ok(dict[k] && dict[k] !== k, `${c}: ${k}`);
  }
});
