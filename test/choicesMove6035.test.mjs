// TASKS.csv #6035 (Codex, 0.2.49 fault 1) — the elevations picked in the Evidence overlay (evidenceOverlay.depths) move with the project: a change of CRS or datum, a copy on the mine grid.
// They stayed at their old numbers: where two systems overlap, a cell 220 m away was "chosen" and nobody was asked. SYNTHETIC data.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { reprojectProject, assertFreshRun } from "../src/lib/projectReproject.js";
import { mineGridFields } from "../src/lib/mineGridCopy.js";
import { localToWorld, tieFromOrigin } from "../src/lib/localGridTie.js";
import { reprojectXY } from "../src/lib/reproject.js";
import { installEpsgRegistry } from "../src/lib/crsDefs.js";
import { emptyFields } from "../src/lib/projectFields.js";
import { chooseDepth, placeDepth, savedChoices } from "../src/lib/evidenceDepth.js";
import { evidenceGrid } from "../src/lib/evidence.js";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";

installEpsgRegistry(JSON.parse(readFileSync(new URL("../src/lib/epsgRegistry.json", import.meta.url), "utf8")));
const X = 563400, Y = 7785300, CELL = 50, BOX = [X - 1000, Y - 1000, X + 1000, Y + 1000];
const P = { x: X, y: Y }, tie = tieFromOrigin({ lx: 1000, ly: 2000, wx: X + 100, wy: Y, rotationDeg: 27, scale: 1, epsg: 28355 });
const pick = (p, card = "Au", z = 120) => ({ x: p.x, y: p.y, card, z });
function project(epsg = 28355, overlay = {}) {
  const p = emptyFields();
  p.project = { ...p.project, name: "SYN", epsg, crsSet: true, mineGrid: { name: "Camp", tie } };
  p.collars = [{ hole_id: "SYN-01", x: X, y: Y, z: 300, azimuth: 0, dip: -90, length: 100 }];
  p.survey = [{ hole_id: "SYN-01", depth: 0, azimuth: 0, dip: -90 }];
  p.plannedHoles = [{ id: "p", name: "SYN-02", x: X, y: Y, z: 300, azimuth: 0, dip: -90, length: 200, target: { ...P, z: 120 }, origin: { kind: "overlay", modelId: "grade:Au", name: "Au grade", number: 1, count: 5, score: 0.9, backed: "2 of 2" } }];
  p.evidenceOverlay = { layers: [{ key: "grade:Au", kind: "grade", ref: "Au", low: 0, high: 1 }], operator: "gamma", depths: [pick(P)], ...overlay };
  return p;
}
const typed = { grid: { area: "box", cell: CELL, box: BOX } };
// two cards 240 m apart at one place, on a grid with a cell centred there or `off` metres from it
const read = (at, depths, { off = [0, 0], cell = CELL } = {}) => {
  const c = { x: at.x + off[0], y: at.y + off[1] }, grid = { nx: 1, ny: 1, x0: c.x, yTop: c.y, dx: cell, dy: cell };
  const cards = [["Au", 120], ["Cu", -120]].map(([id, z]) => ({ id, values: [9], low: 1, high: 9, shape: "increasing", pts: [{ ...c, z, value: 9 }] }));
  const r = placeDepth(c, cards, grid, null, savedChoices(depths)); return r.state === "chosen" ? r.z : r.state;
};
const near = (a, b, tol, what) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) <= tol, `${what}: ${a.x}, ${a.y} and ${b.x}, ${b.y}`);
const ROUTES = {
  "a change of datum (20255 to 28355)": async (o) => reprojectProject(project(20255, o), 20255, 28355).fields,
  "a change of datum, back (28355 to 20255)": async (o) => reprojectProject(project(28355, o), 28355, 20255).fields,
  "the zone beside it (28355 to 28356)": async (o) => reprojectProject(project(28355, o), 28355, 28356).fields,
  "the zone beside it, back (28356 to 28355)": async (o) => { const was = project(), there = { ...was, ...reprojectProject(was, 28355, 28356).fields }, t = there.plannedHoles[0].target; return reprojectProject({ ...there, evidenceOverlay: { ...was.evidenceOverlay, ...o, depths: [pick(t)] } }, 28356, 28355).fields; },
  "a copy on the mine grid, turned 27 degrees": async (o) => (await mineGridFields(project(28355, o), { rlOffset: 500 })).fields,
};
for (const [name, move] of Object.entries(ROUTES)) for (const [area, o] of [["a typed area", typed], ["an automatic area", {}]]) test(`${name}, ${area}: the pick goes with its place`, async () => {
  const f = await move(o), kept = f.evidenceOverlay?.depths, to = f.plannedHoles[0].target;
  assert.equal(kept?.length, 1); near(kept[0], to, 0.001, "the pick and the target planned from it");
  assert.deepEqual([kept[0].card, kept[0].z, f.collars[0].z, to.z], ["Au", 120, 300, 120], "no elevation moves, so the pick's does not");
  assert.equal(read(to, kept), 120, "still chosen where it was picked");
  if (Math.hypot(to.x - X, to.y - Y) > CELL) assert.equal(read(P, kept), "ask", "the place that has the old numbers now is another one: it asks");
  assert.deepEqual([f.evidenceOverlay.layers.length, f.evidenceOverlay.operator], [1, "gamma"]); assert.equal("grid" in f.evidenceOverlay, area === "a typed area");
  assert.equal(f.plannedHoles[0].origin.number, 1);
});

test("overlapping numbers: another pick's place takes the numbers of the first, and each keeps its own", () => {
  const w = reprojectXY(X, Y, 20255, 28355), B = { x: w.x, y: w.y }; // in the old system, a second place at the numbers the first one gets
  const live = project(20255, { depths: [pick(P, "Au"), pick(B, "Cu", -120)] }), kept = reprojectProject(live, 20255, 28355).fields.evidenceOverlay.depths, b2 = reprojectXY(B.x, B.y, 20255, 28355);
  assert.deepEqual([read(B, kept), read(b2, kept), read(P, kept)], [120, -120, "ask"]);
  assert.deepEqual(live.evidenceOverlay.depths[0], pick(P), "the project read from is as it was");
});

test("the cells after a move lie elsewhere: a pick holds in the one cell over its point, never in the next one", () => {
  const f = reprojectProject(project(), 28355, 28356).fields, [k] = f.evidenceOverlay.depths;
  assert.equal(read(k, [k], { off: [24, -24] }), 120);
  for (const off of [[26, 0], [-26, 0], [0, 26], [0, -26], [50, 50]]) assert.equal(read(k, [k], { off }), "ask", off.join());
  // on the grid the overlay itself lays over the moved area, one cell and no more has it
  const g = evidenceGrid({ extent: [k.x - 1210, k.y - 985, k.x + 990, k.y + 1215], cellSize: CELL }); let has = 0;
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) if (Math.abs(g.x0 + i * g.dx - k.x) < g.dx / 2 && Math.abs(g.yTop - j * g.dy - k.y) < g.dy / 2) has++;
  assert.equal(has, 1);
});

test("two picks that come to lie in one larger cell: one card holds, two different cards ask", () => {
  const a = pick(P), b = pick({ x: X + 30, y: Y }, "Cu", -120), c = pick({ x: X + 30, y: Y }, "Au", 118);
  assert.equal(read(P, [a, c], { cell: 100 }), 120);
  assert.equal(read(P, [a, b], { cell: 100 }), "ask"); assert.equal(read(P, [b, a], { cell: 100 }), "ask", "in either order");
  assert.equal(read(P, [a, b]), 120, "apart in cells of 50 m");
  assert.equal(read(P, [pick(P, "Au", 400), a], { cell: 100 }), 120, "the card's elevation here is one of its two picks'");
  assert.deepEqual(chooseDepth([a, b], [{ ...P, z: -120 }], "Cu", { dx: 100, dy: 100 }), [pick(P, "Cu", -120)], "a new pick takes the place of both");
});

test("a pick with no place in the new system is dropped and said; the others move; nothing said when all of them do", () => {
  const far = pick({ x: 5e7, y: 7e6 }), bad = { x: null, y: Y, card: "Au", z: 1 };
  const r = reprojectProject(project(28355, { depths: [far, pick(P), bad] }), 28355, 28356);
  assert.equal(r.fields.evidenceOverlay.depths.length, 1); near(r.fields.evidenceOverlay.depths[0], r.fields.plannedHoles[0].target, 0.001, "the one kept");
  assert.ok(r.report.notes.includes("Evidence overlay elevations to pick again: 2."), r.report.notes.join(" | "));
  const none = reprojectProject(project(28355, { depths: [far] }), 28355, 28356).fields.evidenceOverlay;
  assert.ok(!("depths" in none) && none.layers.length === 1);
  assert.ok(!reprojectProject(project(), 28355, 28356).report.notes.some((n) => /Evidence/.test(n)));
  for (const l of ["es", "pt", "fr", "ar"]) assert.match(JSON.parse(readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8"))["Evidence overlay elevations to pick again: {n}."] || "", /\{n\}/, l);
});

test("the mine-grid copy closes on the way back, and says a dropped pick in its notes", async () => {
  const { fields: f, notes } = await mineGridFields(project(28355, { depths: [pick(P), { ...pick(P), x: NaN }] }));
  const w = localToWorld(tie, f.evidenceOverlay.depths[0].x, f.evidenceOverlay.depths[0].y); near(w, P, 0.001, "back");
  assert.ok(notes.some((n) => /to pick again: 1\./.test(n)), notes.join(" | "));
});

test("no pick and no typed area: nothing is written; a pick made while the pictures move stops the move", () => {
  const live = project(28355, { depths: undefined });
  const run = reprojectProject(live, 28355, 28356).fields; assert.ok(!("evidenceOverlay" in run));
  assert.doesNotThrow(() => assertFreshRun(true, live, { ...live, evidenceOverlay: { ...live.evidenceOverlay, operator: "and" } }, run));
  assert.throws(() => assertFreshRun(true, live, { ...live, evidenceOverlay: { ...live.evidenceOverlay, depths: [pick(P)] } }, run));
});

test("a pick in degrees keeps its place: 0.01 of a degree is a kilometre", () => {
  const [d] = chooseDepth([], [{ x: 147.6012345, y: -20.0198765, z: 119.996 }], "Au", { dx: 0.0005, dy: 0.0005 });
  assert.deepEqual(d, { x: 147.6012345, y: -20.0198765, card: "Au", z: 120 });
  assert.deepEqual(chooseDepth([], [{ x: X + 0.123, y: Y, z: 1 }], "Au", { dx: 50, dy: 50 })[0].x, X + 0.12);
});

const B = await buildStore();
const saves = []; globalThis.desktop.saveFile = async (a) => { saves.push(a.content); return { ok: true, filePath: "C:/work/SYN.geostrix.json" }; };
test("in the store: moved, saved and reopened the pick is with its target; undo cannot bring the old numbers back", async () => {
  const src = project(20255); const v = await mount(B);
  const file = (text, filePath = "C:/work/SYN.geostrix.json") => v.s.openProject({ ok: true, content: text, filePath });
  await file(JSON.stringify({ version: 36, project: src.project, collars: src.collars, survey: src.survey, plannedHoles: src.plannedHoles, evidenceOverlay: src.evidenceOverlay })); await until(() => v.s.plannedHoles.length === 1, "the project"); await wait();
  v.s.updatePlannedHole("p", { azimuth: 45 }); await wait(900);
  await v.s.reprojectProjectTo(28355); await wait();
  const at = () => { near(v.s.evidenceOverlay.depths[0], v.s.plannedHoles[0].target, 0.001, "pick and target"); assert.ok(Math.hypot(v.s.evidenceOverlay.depths[0].x - X, v.s.evidenceOverlay.depths[0].y - Y) > 200); };
  at(); assert.equal(v.s.canUndo, false, "a move ends the undo list"); v.s.undo(); await wait(); at();
  v.s.updatePlannedHole("p", { azimuth: 90 }); await wait(900); v.s.undo(); await wait(); at();
  assert.equal((await v.s.saveProject({ saveAs: true })).ok, true); await wait();
  const text = saves.at(-1); assert.equal(JSON.parse(text).evidenceOverlay.depths.length, 1);
  await file(text, "C:/work/Again.geostrix.json"); await until(() => v.s.workspaceTabs.some((t) => t.filePath === "C:/work/Again.geostrix.json"), "reopened"); await wait(); at();
  assert.equal(v.s.evidenceOverlay.depths[0].z, 120);
});
