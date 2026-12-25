// TASKS.csv #5705 — the framed plan map as approved: notes in the box, results along the traces, an inset for crowded drilling, section lines,
// a collar and trace key, and names that never touch. Made-up holes and assays only.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { planSheet } from "../src/lib/layoutSheets.js";
import { sheetFrameRects } from "../src/lib/sheetFrame.js";

const here = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-plan5705-"));
const out = path.join(dir, "dpe.bundle.mjs");
writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src", "components", "DrillPlanElement.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "js", ".jsx": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
const M = await import(pathToFileURL(out).href);
const React = (await import("react")).default;
const { renderToStaticMarkup } = await import("react-dom/server");
test.after(() => rmSync(dir, { recursive: true, force: true }));

const presets = [500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000];
const A4 = { size: "a4", orientation: "landscape" };
// two ids far apart and a knot of twelve holes too tight to name
const spread = [{ hole_id: "DH-001", x: 500000, y: 6000900 }, { hole_id: "DH-002", x: 500900, y: 6000000 }];
const knot = Array.from({ length: 40 }, (_, i) => ({ hole_id: `KNOT-${100 + i}`, x: 500100 + (i % 8) * 3, y: 6000100 + Math.floor(i / 8) * 3 }));
const collars = [...spread, ...knot].map((c) => ({ z: 100, length: 60, azimuth: 90, dip: -60, ...c }));
const sheet = (over = {}) => planSheet({ format: A4, credit: "Made-up data.", collars, presets, stamp: 7, framed: 2, ...over }).elements;
const svg = (el, more = {}) => renderToStaticMarkup(React.createElement(M.default, { el, collars, gridCaption: "UTM 9N", ...more }));

// holes all over the map, each knot too tight to name
const full = [];
for (let gx = 0; gx <= 8; gx++) for (let gy = 0; gy <= 8; gy++) for (let k = 0; k < 30; k++) full.push({ hole_id: `F-${gx}-${gy}-${k}`, x: 500000 + gx * 110 + (k % 3) * 2, y: 6000000 + gy * 90 + Math.floor(k / 3) * 1, z: 100, length: 40, azimuth: 90, dip: -60 });

test("#5705 (1) a framed plan's notes are not on the map: they are the box's, with the count in full", () => {
  const el = sheet({ collars: full }).find((e) => e.type === "drillplan"), drawn = svg(el, { collars: full });
  for (const words of ["hole(s) without a label", "Grid ", "Traces "]) assert.ok(!drawn.includes(words), `"${words}" is drawn over the map`);
  const d = M.planDrawingOf(el, full), notes = M.planNotes(el, d);
  const missing = d.labels.missed.length;
  assert.ok(missing > 10, `the knots leave names out (${missing})`);
  assert.match(notes, /^Grid \d[\d,]* m$/m);
  assert.match(notes, /Traces straight from each collar/);
  assert.ok(notes.includes(`${missing} hole(s) without a label: `), notes);
  // a page saved before has no `framed`: its notes stay on its map
  const { framed, ...old } = el;
  const before = svg(old, { collars: full });
  for (const words of ["hole(s) without a label", "Grid ", "Traces "]) assert.ok(before.includes(words), `the older plan lost "${words}"`);
});

test("#5705 (1) the box has a text for the notes, above the facts and below the key, and the page fills it", () => {
  for (const orientation of ["landscape", "portrait"]) {
    const format = { size: "a4", orientation }, els = sheet({ format, legendItems: [["Au (g/t)", "#000"], ["1", "#999"], ["2", "#900"]] });
    const notes = els.find((e) => e.id === "sheetnotes_7"), facts = els.find((e) => e.id === "sheetfacts_7"), key = els.find((e) => e.id === "legend_7"), north = els.find((e) => e.id === "north"), { box } = sheetFrameRects(format);
    assert.equal(notes.text, "{plannotes}");
    assert.ok(notes.x >= box.x && notes.x + notes.w <= box.x + box.w && notes.y >= box.y && notes.y + 50 <= box.y + box.h, `${orientation}: the notes stand in the box`);
    if (orientation === "landscape") { assert.ok(key.y + key.h <= notes.y, "the key runs into the notes"); assert.ok(notes.y + 8 * 14 <= facts.y, "eight lines of notes stay above the facts"); }
    else assert.ok(notes.x + notes.w <= key.x && notes.x >= north.x + 54, "a strip holds the notes beside the arrow");
  }
  const el = sheet({ collars: full }).find((e) => e.type === "drillplan");
  assert.match(M.planNotesFor({ els: [el], collars: full }), /without a label/);
  assert.equal(M.planNotesFor({ els: [], collars }), "");
});

// two inclined holes with made-up gold: one with a high interval, one all low
const two = [{ hole_id: "G1", x: 500000, y: 6000000, z: 100, length: 100, azimuth: 90, dip: -45 }, { hole_id: "G2", x: 500000, y: 6000300, z: 100, length: 100, azimuth: 90, dip: -45 }];
const rows = [["G1", 0, 10, 0.1], ["G1", 10, 20, 0.2], ["G1", 20, 30, 8], ["G1", 30, 40, 1], ["G2", 0, 50, 0.05]].map(([hole_id, from, to, Au]) => ({ hole_id, from, to, values: { Au } }));
const assayElements = [{ symbol: "Au", unit: "g/t" }];
const ui = { assayVisible: true, assayDisplayElements: ["Au"], assayStyle: { Au: { breaks: [{ max: 0.5, color: "#112233" }, { max: 5, color: "#445566" }, { max: 8, color: "#aa0000" }] } } };

test("#5705 (2) the results lie along the traces in the 3D View's classes, and the key lists them", () => {
  const results = M.planResultsChoice(ui);
  assert.deepEqual(results, { sym: "Au", breaks: ui.assayStyle.Au.breaks });
  const el = planSheet({ format: A4, collars: two, presets, stamp: 7, framed: 2, results }).elements.find((e) => e.type === "drillplan");
  assert.deepEqual(el.results, results);
  const d = M.planDrawingOf(el, two, rows, assayElements);
  assert.deepEqual(d.results.map((r) => r.colour), ["#112233", "#445566", "#aa0000"], "low classes first, so the high ones lie on top");
  assert.equal((d.results[0].d.match(/M/g) || []).length, 2, "two low intervals that touch are one mark, per hole");
  const drawn = svg(el, { collars: two, assays: rows, assayElements });
  for (const colour of ["#112233", "#445566", "#aa0000"]) assert.ok(drawn.includes(`stroke="${colour}"`), `no mark in ${colour}`);
  const items = M.planSheetItems(el, d, rows, assayElements);
  assert.equal(items[0][0], "Au (g/t)");
  assert.deepEqual(items.slice(1).map((i) => i[1]), ["#112233", "#445566", "#aa0000"]);
});

test("#5705 (2) no element chosen, none shown, no classes or no assays: plain traces and no key lines", () => {
  for (const state of [null, {}, { ...ui, assayVisible: false }, { ...ui, assayDisplayElements: [] }, { ...ui, assayStyle: {} }]) assert.equal(M.planResultsChoice(state), null, JSON.stringify(state));
  const el = planSheet({ format: A4, collars: two, presets, stamp: 7, framed: 2, results: M.planResultsChoice(ui) }).elements.find((e) => e.type === "drillplan");
  const d = M.planDrawingOf(el, two);
  assert.deepEqual(d.results, []);
  assert.deepEqual(M.planSheetItems(el, d, null, assayElements), []);
  // a cut-off under which the 3D View hides values hides them here too
  const cut = { ...el, results: { ...el.results, minCutoff: 0.5 } };
  assert.deepEqual(M.planDrawingOf(cut, two, rows, assayElements).results.map((r) => r.colour), ["#445566", "#aa0000"]);
});

// every point of a drawing's holes (collar and along the trace), in map px
const holePoints = (d) => d.holes.flatMap((h) => { const line = h.path || [[h.ax, h.ay], [h.bx, h.by]]; return line.flatMap(([x, y], i) => (i ? Array.from({ length: 21 }, (_, k) => [line[i - 1][0] + ((x - line[i - 1][0]) * k) / 20, line[i - 1][1] + ((y - line[i - 1][1]) * k) / 20]) : [[x, y]])); });

test("#5705 (3) a knot too tight to name gets an inset at a round larger scale, in free room, and each name is printed once", () => {
  const el = sheet().find((e) => e.type === "drillplan"), d = M.planDrawingOf(el, collars), { framed, ...old } = el;
  const before = M.drillPlanDrawing(old, collars).labels.missed.length;
  assert.ok(d.insets.length >= 1 && d.insets.length <= 2, `${d.insets.length} insets`);
  for (const inset of d.insets) {
    const { rect } = inset;
    assert.ok(rect.x >= 0 && rect.y >= 0 && rect.x + rect.w <= d.w && rect.y + rect.h <= d.h, "the inset leaves the map");
    assert.ok([500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000].includes(inset.scale) && inset.scale <= el.scale / 2, `scale ${inset.scale}`);
    for (const [x, y] of holePoints(d)) assert.ok(!(x > rect.x && x < rect.x + rect.w && y > rect.y && y < rect.y + rect.h), `the inset lies over a hole at ${x.toFixed(0)}, ${y.toFixed(0)}`);
  }
  assert.ok(d.labels.missed.length <= before / 2, `${before} missing before, ${d.labels.missed.length} with the inset`);
  const names = [...d.labels.placed.map((l) => l.id), ...d.insets.flatMap((i) => i.labels.map((l) => l.id))];
  assert.equal(new Set(names).size, names.length, "a name is printed twice");
  assert.equal(names.length + d.labels.missed.length, collars.length, "names and the missing count do not add up");
  const drawn = svg(el);
  assert.ok(drawn.includes("data-plan-inset") && drawn.includes("data-plan-window"), "the inset and its outline are drawn");
  assert.ok(drawn.includes(`1 : ${d.insets[0].scale.toLocaleString("en-US")}<`), "the inset says its scale");
  if (d.labels.missed.length) assert.ok(M.planNotes(el, d).includes(`${d.labels.missed.length} hole(s) without a label`));
});

test("#5705 (3) no inset without free room, or for a name or two", () => {
  const el = sheet({ collars: full }).find((e) => e.type === "drillplan"), d = M.planDrawingOf(el, full);
  assert.ok(d.labels.missed.length > 100, `${d.labels.missed.length} missing`);
  assert.deepEqual(d.insets, []);
  const few = sheet({ collars: two }).find((e) => e.type === "drillplan");
  assert.deepEqual(M.planDrawingOf(few, two).insets, []);
});

test("#5705 the traces worked out for the button serve the page: no method and a null method are the same", async () => {
  const { planTraces } = await import("../src/lib/drillPlan.js");
  const survey = two.flatMap((c) => [0, 50, 100].map((depth) => ({ hole_id: c.hole_id, depth, azimuth: 90, dip: -45 })));
  assert.equal(planTraces(two, survey, undefined), planTraces(two, survey, null));
});

const { planSectionSource, letterBox } = await import("../src/lib/planSections.js");
const overlap = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const nameBox = (l, fontPx) => { const w = l.id.length * fontPx * 0.56, x0 = l.anchor === "start" ? l.x : l.anchor === "end" ? l.x - w : l.x - w / 2; return { x0, y0: l.y - fontPx * 0.8, x1: x0 + w, y1: l.y }; };
const lines = () => planSectionSource(
  [{ id: "s1", name: "Section 90°", ax: 499950, ay: 6000115, bx: 500950, by: 6000115 }, { id: "s2", name: "C-C'", ax: 500500, ay: 5999900, bx: 500500, by: 6001000 }],
  [{ id: "b1", name: "Bent 1", vertices: [{ x: 500000, y: 6000800 }, { x: 500400, y: 6000700 }, { x: 500900, y: 6000750 }], ax: 500000, ay: 6000800, bx: 500900, by: 6000750 }]);

test("#5705 (4) the project's sections are drawn with their letters, inside the frame and clear of the names", () => {
  const el = sheet().find((e) => e.type === "drillplan"), sections = lines();
  const d = M.planDrawingOf(el, collars, null, null, null, null, null, null, sections);
  assert.deepEqual(d.sectionLines.map((s) => s.letter), ["A", "C", "B"], "a section already called C-C' keeps its letter");
  const boxes = [];
  for (const s of d.sectionLines) {
    assert.deepEqual(s.letters.map((l) => l.text), [s.letter, `${s.letter}′`]);
    for (const l of s.letters) { const b = letterBox(l); assert.ok(b.x0 >= 0 && b.y0 >= 0 && b.x1 <= d.w && b.y1 <= d.h, `${l.text} outside the frame`); boxes.push(b); }
  }
  for (const name of d.labels.placed) assert.ok(!boxes.some((b) => overlap(nameBox(name, d.fontPx), b)), `${name.id} runs into a section letter`);
  for (const ins of d.insets) {
    for (const b of boxes) assert.ok(!overlap(b, { x0: ins.rect.x, y0: ins.rect.y, x1: ins.rect.x + ins.rect.w, y1: ins.rect.y + ins.rect.h }), "an inset covers a letter");
    for (const s of ins.sections) for (const l of s.letters) assert.ok(l.x >= 0 && l.x <= ins.rect.w && l.y >= 0 && l.y <= ins.rect.h, `${l.text} outside its inset`);
  }
  const drawn = svg(el, { sectionSource: sections });
  assert.ok((drawn.match(/data-plan-section="/g) || []).length >= 3);
  for (const letter of ["A", "A′", "B", "B′", "C", "C′"]) assert.ok(drawn.includes(`>${letter}</text>`), `no ${letter}`);
  assert.deepEqual(M.planSheetItems(el, d).map((i) => i[0]), ["Section"]);
  // none without sections, and none on a plan saved before
  assert.deepEqual(M.planDrawingOf(el, collars).sectionLines, []);
  const { framed, ...old } = el;
  assert.ok(!svg(old, { sectionSource: sections }).includes("data-plan-section"));
});

test("#5705 (4) a fence of many sections shows eight of them at most, those drawn by hand first", () => {
  const fence = Array.from({ length: 300 }, (_, i) => ({ id: `f${i}`, groupId: "g", name: `Fence ${i + 1}`, ax: 500000, ay: 6000000 + i * 3, bx: 500900, by: 6000000 + i * 3 }));
  const el = sheet().find((e) => e.type === "drillplan");
  const d = M.planDrawingOf(el, collars, null, null, null, null, null, null, planSectionSource([...fence, { id: "h", name: "Mine", ax: 500500, ay: 5999900, bx: 500500, by: 6001000 }], []));
  assert.equal(d.sectionLines.length, 8);
  assert.equal(d.sectionLines[0].pts[0][0], d.sectionLines[0].pts[1][0], "the one drawn by hand (north-south) comes first");
});

const inBox = (e, box, h = e.h || 0) => e.x >= box.x && e.x + e.w <= box.x + box.w && e.y >= box.y && e.y + h <= box.y + box.h;

test("#5705 (5) the key shows a dot for the collar and a line for the hole, in the colour they are drawn", () => {
  const key = sheet().find((e) => e.type === "legend").items;
  assert.deepEqual(key.map((i) => [i[0], i[1]]), [["Collar", "#1a2028"], ["Drill hole", "#1a2028"]]);
  assert.match(key[0][2].svg, /<circle [^>]*fill="#1a2028"/);
  assert.match(key[1][2].svg, /<line [^>]*stroke="#1a2028"/);
});

test("#5705 (5) a logo the user has set stands in the box; without one there is no place kept for it", () => {
  for (const orientation of ["landscape", "portrait"]) {
    const format = { size: "a4", orientation }, plain = sheet({ format }), withLogo = sheet({ format, logo: "data:image/png;base64,AAAA" });
    assert.ok(!plain.some((e) => e.type === "logo"));
    const logo = withLogo.find((e) => e.type === "logo"), { box } = sheetFrameRects(format), title = withLogo.find((e) => e.id === "title"), key = withLogo.find((e) => e.type === "legend");
    assert.equal(logo.src, "data:image/png;base64,AAAA");
    assert.ok(logo.fit && logo.h > 0 && inBox(logo, box), `${orientation}: the logo stands in the box`);
    for (const other of [title, key]) assert.ok(logo.x + logo.w <= other.x || other.x + other.w <= logo.x || logo.y + logo.h <= other.y || other.y + (other.h || 50) <= logo.y, `${orientation}: the logo lies on ${other.id}`);
    assert.ok(key.y + key.h <= box.y + box.h, "the key stays in the box");
  }
});

const { nameWidth, placeLabels } = await import("../src/lib/drillPlan.js");

test("#5705 (6) the width kept for a name is the font's: never short of the measured Exo 2 widths", () => {
  for (const [name, em] of [["NNA5318", 4.13], ["NNA5285", 4.27], ["19STRC014D", 5.58], ["BX23-001", 4.4], ["F-1-1-10", 3.58], ["MM22-WW", 5.21]]) assert.ok(nameWidth(name, 10) >= em * 10 * 0.99 && nameWidth(name, 10) <= em * 10 * 1.06, `${name}: ${nameWidth(name, 10).toFixed(1)} px, the font sets ${(em * 10).toFixed(1)}`); // never short; a little over is safe
});

test("#5705 (6) on a framed plan two names keep a space between them", () => {
  // rows of collars spaced so that one name ends where the next begins
  const fontPx = 9.3, step = nameWidth("NNA5318", fontPx) + 10.5;
  const points = [];
  for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) points.push({ id: `NNA53${row}${i}`, x: 20 + i * step, y: 40 + row * 30 });
  const avoid = points.map((p) => ({ x0: p.x - 4, y0: p.y - 4, x1: p.x + 4, y1: p.y + 4 }));
  const { placed } = placeLabels(points, { fontPx, w: 800, h: 160, avoid, leaders: true, widthOf: nameWidth, space: 4 });
  assert.ok(placed.length >= 15, `${placed.length} placed`);
  const boxes = placed.map((l) => { const w = nameWidth(l.id, fontPx), x0 = l.anchor === "start" ? l.x : l.anchor === "end" ? l.x - w : l.x - w / 2; return { id: l.id, x0, x1: x0 + w, y0: l.y - fontPx * 0.8, y1: l.y }; });
  for (const a of boxes) for (const b of boxes) if (a !== b) assert.ok(!(a.y0 < b.y1 && a.y1 > b.y0 && a.x0 < b.x1 + 3.9 && a.x1 > b.x0 - 3.9), `${a.id} and ${b.id} run together`);
  // and on the sheet itself
  const el = sheet({ collars: full }).find((e) => e.type === "drillplan"), d = M.planDrawingOf(el, full);
  for (const names of [d.labels.placed, ...d.insets.map((i) => i.labels)]) {
    const bs = names.map((l) => { const w = nameWidth(l.id, d.fontPx), x0 = l.anchor === "start" ? l.x : l.anchor === "end" ? l.x - w : l.x - w / 2; return { id: l.id, x0, x1: x0 + w, y0: l.y - d.fontPx * 0.8, y1: l.y }; });
    for (const a of bs) for (const b of bs) if (a !== b) assert.ok(!(a.y0 < b.y1 && a.y1 > b.y0 && a.x0 < b.x1 + 2.9 && a.x1 > b.x0 - 2.9), `${a.id} and ${b.id} run together on the sheet`);
  }
});
